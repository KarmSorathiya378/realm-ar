import {network,detect} from './pose.mjs'

import {FilesetResolver,ImageSegmenter} from '@mediapipe/tasks-vision'
import {silhouette} from './visible.js'
import {loadMatcher} from './match.js'

// Load the optional segmentation pass in the background. The pose path
// remains available on browsers without worker WebGL, or on slow networks.
let segmenter
async function prepareMask(){
 if(typeof OffscreenCanvas==='undefined')return
 const files=await FilesetResolver.forVisionTasks(location.origin)
 segmenter=await ImageSegmenter.createFromOptions(files,{
  baseOptions:{modelAssetPath:'/segment.tflite',delegate:'CPU'},
  outputCategoryMask:false,outputConfidenceMasks:true
 })
}
// A small exposed area can disappear when the landscape model resizes
// the full frame. Try a closer view around the reticle only after the
// full scene passes the ambiguity check and returns no supported region.
let zoom
function centerCrop(frame){
 const {width:w,height:h}=frame
 if(zoom?.w!==w||zoom?.h!==h){
  const canvas=()=>new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true})
  zoom={w,h,source:canvas(),dest:canvas()}
 }
 const {source,dest}=zoom
 source.putImageData(frame,0,0)
 dest.drawImage(source.canvas,w/6,h/6,w*2/3,h*2/3,0,0,w,h)
 return dest.getImageData(0,0,w,h)
}
function segment(frame,scale){
 const result=segmenter.segment(frame)
 try{
  const mask=result.confidenceMasks[0]
  return silhouette(mask.getAsFloat32Array(),mask.width,mask.height,scale)
 }finally{result.close()}
}
function visible(pose,rgba,w,h){
 if(!segmenter||pose.status==='multiple'||pose.status==='single'&&!pose.partial)return pose
 try{
  const frame=new ImageData(rgba,w,h)
  let body=segment(frame,1)
  const small=body.status==='single'&&body.bottom-body.y<.13&&
   Math.abs(body.x-.5)<.19&&Math.abs(body.y-.5)<.24
  if(pose.status==='search'&&(body.status==='search'||small)){
   const closer=segment(centerCrop(frame),2/3)
   if(closer.status!=='search')body=closer
  }
  if(body.status==='single'&&pose.partial&&Math.abs(body.x-pose.x)>.10+(body.width+pose.width)*.59){
   // A disconnected region and an uncertain pose can be different
   // parts of the same person. Don't claim a second player or a hit.
   return {status:'search'}
  }
  if(body.status!=='search')return body
 }catch{segmenter=null}
 return pose
}
// Isolate the body model's GPU initialization from the face worker.
// A delayed mask may only serve the camera frame that requested it.
function foreground(rgba,w,h){
 if(!segmenter)return null
 const result=segmenter.segment(new ImageData(rgba,w,h))
 try{
  const mask=result.confidenceMasks[0]
  if(mask.width===w&&mask.height===h)return mask.getAsFloat32Array().slice()
 }finally{result.close()}
 return null
}
async function startMask(){
 await prepareMask()
 if(!segmenter)throw Error('Segmentation unavailable')
 // Pay the first kernel compilation cost before accepting any live frame.
 foreground(new Uint8ClampedArray(256*144*4),256,144)
 self.onmessage=({data:{pixels,w,h}})=>{
  try{
   const mask=foreground(pixels,w,h)
   postMessage({mask},mask?[mask.buffer]:[])
  }catch{postMessage({error:true})}
 }
 postMessage({ready:true})
}
function bodyWorker(){
 let child,active=false,attempt=0,timer,pending
 function reset(){
  active=false;clearTimeout(timer)
  child?.terminate();child=null
  pending?.(null);pending=null
  if(attempt<3)setTimeout(start,1200*attempt)
 }
 function start(){
  attempt++
  try{child=new Worker('/pose-worker.js?mask=1')}catch{return reset()}
  const current=child
  timer=setTimeout(reset,30000)
  child.onerror=child.onmessageerror=e=>{e.preventDefault?.();if(child===current)reset()}
  child.onmessage=({data})=>{
   if(child!==current)return
   if(data.error)return reset()
   clearTimeout(timer)
   if(data.ready){active=true;return}
   pending?.(data.mask);pending=null
  }
 }
 if(typeof Worker==='function'&&typeof OffscreenCanvas!=='undefined')start()
 return (pixels,w,h)=>{
  if(!active||pending)return null
  return new Promise(resolve=>{
   pending=resolve
   timer=setTimeout(reset,3500)
   child.postMessage({pixels,w,h},[pixels.buffer])
  })
 }
}
async function startMatching(){
 const match=await loadMatcher()
 let segment
 self.onmessage=async({data})=>{
  try{
   // Setup needs only a face. Defer the large optional model and graphics
   // context until countdown so it cannot starve linking on slower phones.
   if(data.reference&&!segment)segment=bodyWorker()
   const pose=await match(data,segment)
   postMessage({seq:data.seq,pose,compact:data.compact},pose.mask?[pose.mask.buffer]:[])
  }catch{postMessage({error:true})}
 }
 postMessage({ready:true})
}

async function load(name){
 const [graph,weights]=await Promise.all([fetch('/'+name+'.json'),fetch('/'+name+'.bin')])
 if(!graph.ok||!weights.ok)throw Error('Camera model unavailable')
 return network(await graph.json(),await weights.arrayBuffer())
}

async function init(){
 let predict,compact=false,slow=0,switching=false
 // Keep the original small model for low-memory devices and interrupted
 // downloads. Neither network needs WebGL or a remote inference service.
 const recovery=new URL(self.location.href).searchParams.has('compact')
 if(new URL(self.location.href).searchParams.has('mask'))return startMask()
 if(new URL(self.location.href).searchParams.has('match'))return startMatching()
 if(recovery){predict=await load('posenet');compact=true}
 else{
  try{predict=await load('pose75')}
  catch{predict=await load('posenet');compact=true}
 }
 self.onmessage=({data})=>{
  const {seq}=data
  try{
   const start=performance.now()
   const {rgba,w,h}=data
   const pose=visible(detect(predict(rgba,w,h)),rgba,w,h)
   const elapsed=performance.now()-start
   slow=elapsed>210?slow+1:0
   postMessage({seq,pose,compact},pose.mask?[pose.mask.buffer]:[])
   if(!compact&&!switching&&slow>=3){
    switching=true
    load('posenet').then(next=>{predict=next;compact=true}).catch(()=>{})
   }
  }catch{postMessage({error:true})}
 }
 postMessage({ready:true})
 if(!recovery)prepareMask().catch(()=>{})
}
init().catch(()=>postMessage({error:true}))
