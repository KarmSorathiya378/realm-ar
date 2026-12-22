import {components} from './visible.js'
import {reacquireWindow,detailWindow,mergeViews,detectionScale} from './search.js'
import {followPlayer} from './continuity.js'
import {choose,identify,visiblePlayer} from './player.js'

// Classic worker: TensorFlow, WASM and weights are all served by this origin.
export async function loadMatcher(){
 // Each pinned net ships as one shard. Overlap the downloads with JS and
 // WASM initialization instead of waiting for three serial request waves.
 const models=['tiny_face_detector_model','face_landmark_68_tiny_model','face_recognition_model']
 const fetchAsset=async(path,format)=>{
  const response=await fetch('/'+path)
  if(!response.ok)throw Error('Model download failed')
  return response[format]()
 }
 const weights=Promise.all(models.map(name=>Promise.all([
  fetchAsset(name+'-weights_manifest.json','json'),fetchAsset(name+'.bin','arrayBuffer')
 ])))
 weights.catch(()=>{})
 importScripts('/face-api.js')
 const face=self.faceapi,{tf}=face
 class Empty{}
 face.env.setEnv({Image:Empty,Canvas:self.OffscreenCanvas||Empty,Video:Empty,
  ImageData:self.ImageData||Empty,fetch:self.fetch.bind(self)})
 tf.setWasmPaths(location.origin+'/')
 tf.setThreadsCount(1)
 if(!await tf.setBackend('wasm'))throw Error('WASM unavailable')
 await tf.ready()
 const nets=[face.nets.tinyFaceDetector,face.nets.faceLandmark68TinyNet,face.nets.faceRecognitionNet]
 const files=await weights
 for(const [index,net] of nets.entries()){
  const [manifest,bytes]=files[index]
  if(manifest.length!==1||manifest[0].paths.length!==1||manifest[0].paths[0]!==models[index]+'.bin')throw Error('Invalid model files')
  net.loadFromWeightMap(tf.io.decodeWeights(bytes,manifest[0].weights))
  files[index]=null
 }

 async function find(input,offset,w,h,size,limit=6,motionOnly=false,top=0){
  const options=new face.TinyFaceDetectorOptions({inputSize:size,scoreThreshold:.39})
  const detections=await face.detectAllFaces(input,options)
  if(!detections.length)return []
  // Bound work in a crowd. Do not extract any descriptors in this case.
  if(limit===1){
   const near=detections.filter(d=>Math.abs((offset+d.box.x+d.box.width/2)/w-.5)<.14)
   if(!near.length)return []
   if(near.length>1)return null
   detections.splice(0,detections.length,...near)
  }
  if(detections.length>limit)return null
  // Spend descriptor work on the two faces closest to the sight. Other
  // detections still block ambiguous and shared body regions.
  detections.sort((a,b)=>Math.abs(a.box.x+a.box.width/2+offset-w/2)-Math.abs(b.box.x+b.box.width/2+offset-w/2))
  const others=detections.splice(2)
  const landmarksTask=new face.DetectAllFaceLandmarksTask(Promise.resolve(detections.map(detection=>({detection}))),input,true)
  const aligned=await (motionOnly?landmarksTask:landmarksTask.withFaceDescriptors())
  const out=[]
  for(const item of aligned){
   const {detection,landmarks,descriptor}=item
   const mean=p=>({x:p.reduce((s,q)=>s+q.x,0)/p.length,y:p.reduce((s,q)=>s+q.y,0)/p.length})
   const a=mean(landmarks.getLeftEye()),b=mean(landmarks.getRightEye()),mouth=mean(landmarks.getMouth())
   const eye=Math.hypot(a.x-b.x,a.y-b.y)
   const mid=(a.y+b.y)/2
   const box=detection.box
   if(eye<6||mouth.y-mid<eye*.34||eye<box.width*.19||eye>box.width*.8)continue
   const pixels=Math.min(box.width,eye*2.65)
   out.push({roll:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,x:(offset+(a.x+b.x+mouth.x)/3)/w,y:(top+mid*.61+mouth.y*.39)/h,
    w:pixels/w,h:Math.min(box.height*1.08,eye*3)/h,pixels,score:detection.score,vector:descriptor,motionOnly})
  }
  if(out.length!==detections.length)return detections.length===1?[]:null
  for(const {box} of others)out.push({x:(offset+box.x+box.width/2)/w,y:(top+box.y+box.height/2)/h,w:box.width/w,h:box.height/h})
  return out
 }
 // Turn the setup crop back toward upright when the detector loses
 // a tilted face. Transform landmarks back before checking the direction.
 function straighten(rgba,w,h,width,left,angle){
  const data=new Uint8Array(width*h*3),c=Math.cos(angle),s=Math.sin(angle)
  for(let y=0;y<h;y++)for(let x=0;x<width;x++){
   const u=x+left-w/2,v=y-h/2,ix=Math.round(w/2+c*u-s*v),iy=Math.round(h/2+s*u+c*v)
   if(ix<0||iy<0||ix>=w||iy>=h)continue
   const i=(iy*w+ix)*4,j=(y*width+x)*3
   data[j]=rgba[i];data[j+1]=rgba[i+1];data[j+2]=rgba[i+2]
  }
  return tf.tensor3d(data,[h,width,3],'int32')
 }
 const W=256,H=144,follow=followPlayer(W,H)
 // Re-run segmentation on a wider view of the verified subject when
 // the landscape pass returns no usable body. Project its visible pixels
 // back to the same frame. Never extend the body into an unobserved area.
 async function recoverBody(f,foreground,rgba,w,h){
  const scale=Math.min(.84,Math.max(.5,f.h*3.5))
  const left=Math.max(0,Math.min(1-scale,f.x-scale*.5))
  const top=Math.max(0,Math.min(1-scale,f.y-scale*.28))
  const data=new Uint8ClampedArray(W*H*4)
  const src=new Uint32Array(rgba.buffer),dst=new Uint32Array(data.buffer)
  for(let v=0;v<H;v++){
   const row=Math.floor((top+(v+.5)*scale/H)*h)*w
   for(let u=0;u<W;u++)dst[v*W+u]=src[row+Math.floor((left+(u+.5)*scale/W)*w)]
  }
  const work=foreground(data,W,H)
  const close=work&&await Promise.race([work,new Promise(ok=>setTimeout(()=>ok(null),45))])
  if(!close)return null
  const result=new Float32Array(W*H)
  for(let y=0;y<H;y++){
   const j=Math.floor((y+.5-top*H)/scale)
   if(j<0||j>=H)continue
   for(let x=0;x<W;x++){
    const i=Math.floor((x+.5-left*W)/scale)
    if(i>=0&&i<W)result[y*W+x]=close[j*W+i]
   }
  }
  return result
 }
 let detailPass=0,recent,lastVersion,scalePass=0,misses=0
 return async({rgba,w,h,reference,compact,tilt=0,stage,time,version},foreground)=>{
  let detail,body
  // Segment the very same frame in parallel. Neither an occupied worker
  // nor the first shader compilation should stall the face comparison.
  let image
  if(!reference)follow.reset()
  if(reference){
   image=new Uint8Array(W*H)
   const small=new Uint8ClampedArray(W*H*4)
   const dest=new Uint32Array(small.buffer),source=new Uint32Array(rgba.buffer)
   for(let v=0;v<H;v++)for(let u=0;u<W;u++)dest[v*W+u]=source[Math.floor((v+.5)*h/H)*w+Math.floor((u+.5)*w/W)]
   // A box filter keeps the same corner recognizable when the camera
   // moves by a fraction of a mask pixel between detections.
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const cy=Math.max(1,Math.min(h-2,Math.floor((y+.5)*h/H)))
    const cx=Math.max(1,Math.min(w-2,Math.floor((x+.5)*w/W)))
    const at=(cy*w+cx)*4
    let sum=0
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
     const p=at+4*(j*w+i)
     sum+=rgba[p]+rgba[p+1]*2+rgba[p+2]
    }
    image[y*W+x]=sum/36
   }
   body=foreground(small,W,H)
  }
  const input=tf.tidy(()=>tf.tensor3d(new Uint8Array(rgba.buffer),[h,w,4],'int32').slice([0,0,0],[h,w,3]))
  try{
   if(lastVersion!==version){detailPass=0;recent=null;lastVersion=version;scalePass=misses=0}
   const motionOnly=!reference&&stage==='tilt'
   // Two nearby proposals can be the same face at different scales.
   // Always reject that frame. On the next frame, try a different
   // detector scale and repeat all identity and ambiguity checks.
   const size=detectionScale(compact,scalePass)
   let faces=await find(input,0,w,h,size,reference?6:1,motionOnly)
   if(!reference){
    if(faces&&(!faces.length||choose(faces,null).status==='closer')){
     const width=Math.min(w,h),left=Math.floor((w-width)/2)
     const roll=motionOnly?tilt*17:0,angle=roll*Math.PI/180
     detail=roll?straighten(rgba,w,h,width,left,angle):input.slice([0,left,0],[h,width,3])
     const retry=await find(detail,left,w,h,256,1,motionOnly)
     if(roll&&retry)for(const f of retry){
      const u=(f.x-.5)*w,v=(f.y-.5)*h
      f.x=.5+(Math.cos(angle)*u-Math.sin(angle)*v)/w
      f.y=.5+(Math.sin(angle)*u+Math.cos(angle)*v)/h
      f.roll+=roll
     }
     if(!faces.length||!retry||retry.length)faces=retry
    }
    return faces?choose(faces,null):{status:'multiple'}
   }
   if(!faces){scalePass++;follow.reset();return {status:'multiple'}}
   const waitForMask=ms=>Promise.race([body,new Promise(ok=>setTimeout(()=>ok(null),ms))])
   let mask=body&&await waitForMask(35)
   let parts=mask?components(mask,W,H,true):[]
   let result=identify(faces,reference)
   const focus=detailWindow(parts,W,H,w,h,detailPass)||
    (!faces.length?reacquireWindow(recent,time,w,h,detailPass):null)
   // A nearer spectator or a linked player at the edge must not suppress
   // a second search for a smaller person near the sight.
   const offAxis=focus&&result.face&&Math.abs(result.face.x-.5)>Math.abs(focus.x-.5)+.09
   if(result.status!=='multiple'&&(result.status!=='single'||offAxis)){
    const size=focus?.size??Math.min(w,Math.round(h*(detailPass%2?1:.52)))
    const left=focus?.left??Math.floor((w-size)/2)
    const top=focus?.top??Math.floor((h-size)/2)
    detail=input.slice([top,left,0],[size,size,3])
    const retry=await find(detail,left,w,h,compact?256:288,6,false,top)
    faces=mergeViews(faces,retry)
    if(!faces){scalePass++;follow.reset();return {status:'multiple'}}
    result=identify(faces,reference)
    if(result.status!=='single')detailPass++
   }
   // The second search may have given this frame's delayed mask
   // time to finish. Never substitute a previous frame's mask.
   if(!mask&&body&&detail){
    mask=await waitForMask(18)
    if(mask)parts=components(mask,W,H,true)
   }
   if(result.face){
    const {x,y,h:height}=result.face
    recent={x,y,height,at:time}
    // Keep the detail scale that actually resolved this face. Resetting
    // it on success made small targets alternate between found and lost.
    misses=0
   }
   else if(result.status==='multiple'||++misses>=2){
    // A uniform miss on an empty scene can stay at the cheapest scale.
    if(focus||faces.length||result.status==='multiple')scalePass++
    else scalePass=0
    misses=0
   }
   if(result.face&&faces.length===1&&mask&&!parts.length){
    const recovered=await recoverBody(result.face,foreground,rgba,w,h)
    if(recovered){mask=recovered;parts=components(mask,W,H,true)}
   }
   const partial=follow.observe({target:result.id,face:result.face,faces:faces.length,mask,image,time,version,parts})
   if(result.status!=='single'){
    if(partial.matched)return partial
    if(result.status==='multiple')return result
    if(faces.length&&faces.every(f=>f.pixels<23))return {status:'closer'}
    // Foreground is a search hint only. No seat, body mask or hit area.
    return !faces.length&&focus?{status:'unverified'}:result
   }
   // Only geometry leaves the worker. Keep every unambiguous match so
   // recoil and camera motion can put the shot away from screen center.
   const players=result.options.map(({id,face})=>{
    const player=visiblePlayer(face,faces,mask,W,H,parts)
    player.target=id
    if(!mask||!parts.length)player.faceOnly=true
    return player
   }).filter(p=>p.matched)
   return players.length?{...players[0],others:players.slice(1)}:{status:'search'}
  }finally{input.dispose();detail?.dispose()}
 }
}
