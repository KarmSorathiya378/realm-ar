import {FilesetResolver,GestureRecognizer,ImageSegmenter} from '@mediapipe/tasks-vision'
import {handScene,observeHand} from './hands.js'

const scene=handScene()
let segmenter
function foreground({rgba,w,h}){
 if(!segmenter)return
 const mw=320,mh=Math.round(mw*h/w)
 const pixels=new Uint8ClampedArray(mw*mh*4),image=new Uint8Array(mw*mh)
 for(let y=0;y<mh;y++)for(let x=0;x<mw;x++){
  const k=(Math.floor((y+.5)*h/mh)*w+Math.floor((x+.5)*w/mw))*4
  const i=(y*mw+x)*4
  pixels[i]=rgba[k];pixels[i+1]=rgba[k+1];pixels[i+2]=rgba[k+2];pixels[i+3]=255
  image[y*mw+x]=(rgba[k]+2*rgba[k+1]+rgba[k+2])>>2
 }
 try{
  const result=segmenter.segment(new ImageData(pixels,mw,mh))
  try{return {mask:result.confidenceMasks[0].getAsFloat32Array().slice(),image,mw,mh}}
  finally{result.close()}
 }catch{segmenter=null}
}

function recognize(model,frame){
 const {rgba,w,h,compact}=frame
 function detect(image,left,top){
  const g=model.recognize(image)
  return g.landmarks.map((a,i)=>observeHand(frame,
   a.map(p=>({x:left+p.x*image.width,y:top+p.y*image.height})),
   g.gestures[i]?.[0],g.handedness[i]?.[0]?.categoryName)).filter(Boolean)
 }
 let views=detect(new ImageData(rgba,w,h),0,0)
 if(!views.length&&!compact){
  // Small hands near the crosshair can disappear when the full landscape
  // image is downsampled by the detector. Retry at twice the scale.
  const cw=Math.floor(w/2),ch=Math.floor(h/2),left=Math.floor(w/4),top=Math.floor(h/4)
  const crop=new Uint8ClampedArray(cw*ch*4)
  for(let y=0;y<ch;y++){
   const k=((top+y)*w+left)*4
   crop.set(rgba.subarray(k,k+cw*4),y*cw*4)
  }
  views=detect(new ImageData(crop,cw,ch),left,top)
 }
 return scene(frame,views,foreground)
}

async function start(){
 const files=await FilesetResolver.forVisionTasks(location.origin)
 const model=await GestureRecognizer.createFromOptions(files,{
  baseOptions:{modelAssetPath:'/gesture_recognizer.task',delegate:'CPU'},runningMode:'IMAGE',
  numHands:4,minHandDetectionConfidence:.42,minHandPresenceConfidence:.48
 })
 try{
  segmenter=await ImageSegmenter.createFromOptions(files,{
   baseOptions:{modelAssetPath:'/segment.tflite',delegate:'CPU'},
   outputCategoryMask:false,outputConfidenceMasks:true
  })
 }catch{segmenter=null}
 self.onmessage=({data})=>{
  try{
   const pose=recognize(model,data)
   self.postMessage({seq:data.seq,pose},pose.mask?[pose.mask.buffer]:[])
  }catch{self.postMessage({error:true})}
 }
 self.postMessage({ready:true})
}
start().catch(()=>self.postMessage({error:true}))
