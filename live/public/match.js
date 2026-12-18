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
 let detailPass=0,zoomNext=true,detailMatch=false
 return async({rgba,w,h,reference,compact,tilt=0,stage,time,version},foreground)=>{
  const input=tf.tidy(()=>tf.tensor3d(new Uint8Array(rgba.buffer),[h,w,4],'int32').slice([0,0,0],[h,w,3]))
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
  try{
   const motionOnly=!reference&&stage==='tilt'
   let faces=await find(input,0,w,h,320,reference?6:1,motionOnly)
   const small=faces?.length===1&&(reference?faces[0].pixels<23:choose(faces,null).status==='closer')
   if(faces&&(small||!faces.length)&&(!reference||!compact||detailMatch||++detailPass%2===1)){
    // Search a smaller square on the next miss to catch distant
    // faces near the reticle. Keep at most two detection passes.
    const zoom=reference&&zoomNext
    const width=Math.min(w,zoom?Math.round(h*.5):h),left=Math.floor((w-width)/2)
    const top=zoom?Math.floor((h-width)/2):0
    // An upright face must be sampled the same way during setup and play.
    const roll=motionOnly?tilt*17:0,angle=roll*Math.PI/180
    detail=roll?straighten(rgba,w,h,width,left,angle):input.slice([top,left,0],[zoom?width:h,width,3])
    const retry=await find(detail,left,w,h,zoom?288:256,reference?6:1,motionOnly,top)
    if(reference&&retry)zoomNext=retry.length&&retry[0].pixels>=23?!!zoom:!zoom
    if(roll&&retry)for(const f of retry){
     const u=(f.x-.5)*w,v=(f.y-.5)*h
     f.x=.5+(Math.cos(angle)*u-Math.sin(angle)*v)/w
     f.y=.5+(Math.sin(angle)*u+Math.cos(angle)*v)/h
     f.roll+=roll
    }
    // Keep a second person seen outside the crop in the ambiguity and
    // body checks. Only replace the small face if the centers coincide.
    if(reference&&small&&retry?.length){
     const f=faces[0]
     if(!retry.some(g=>Math.abs(f.x-g.x)<.45*(f.w+g.w)&&Math.abs(f.y-g.y)<.45*(f.h+g.h)))retry.push(f)
    }
    if(!small||!retry||retry.length)faces=retry
   }
   if(!detail&&faces?.length)zoomNext=true
   detailMatch=false
   if(!faces){follow.reset();return {status:'multiple'}}
   const result=reference?identify(faces,reference):choose(faces,null)
   if(!reference)return result
   detailMatch=result.status==='single'&&!!detail
   const mask=body&&await Promise.race([body,new Promise(ok=>setTimeout(()=>ok(null),25))])
   const partial=follow.observe({target:result.id,face:result.face,faces:faces.length,mask,image,time,version})
   if(result.status!=='single')return partial.matched?partial:result
   const player=visiblePlayer(result.face,faces,mask,W,H)
   player.target=result.id
   if(!mask)player.faceOnly=true
   return player
  }finally{input.dispose();detail?.dispose()}
 }
}
