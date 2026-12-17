import {choose,visiblePlayer} from './player.js'

// Classic worker: TensorFlow, WASM and weights are all served by this origin.
export async function loadMatcher(){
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
 await Promise.all(nets.map(net=>net.loadFromUri(location.origin+'/')))

 async function find(input,offset,w,h,size,limit=2){
  const options=new face.TinyFaceDetectorOptions({inputSize:size,scoreThreshold:.39})
  const detections=await face.detectAllFaces(input,options)
  if(!detections.length)return []
  // Bound work in a crowd. Do not extract any descriptors in this case.
  if(detections.length>limit)return null
  const aligned=await new face.DetectAllFaceLandmarksTask(Promise.resolve(detections.map(detection=>({detection}))),input,true).withFaceDescriptors()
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
   out.push({x:(offset+(a.x+b.x+mouth.x)/3)/w,y:(mid*.61+mouth.y*.39)/h,
    w:pixels/w,h:Math.min(box.height*1.08,eye*3)/h,pixels,score:detection.score,vector:descriptor})
  }
  return out.length===detections.length?out:detections.length===1?[]:null
 }
 return async({rgba,w,h,reference,compact},foreground)=>{
  const input=tf.tidy(()=>tf.tensor3d(new Uint8Array(rgba.buffer),[h,w,4],'int32').slice([0,0,0],[h,w,3]))
  let detail,body
  // Segment the very same frame in parallel. Neither an occupied worker
  // nor the first shader compilation should stall the face comparison.
  const W=256,H=144
  if(reference){
   const small=new Uint8ClampedArray(W*H*4)
   const dest=new Uint32Array(small.buffer),source=new Uint32Array(rgba.buffer)
   for(let v=0;v<H;v++)for(let u=0;u<W;u++)dest[v*W+u]=source[Math.floor((v+.5)*h/H)*w+Math.floor((u+.5)*w/W)]
   body=foreground(small,W,H)
  }
  try{
   let faces=await find(input,0,w,h,compact?256:320,reference?2:1)
   if(faces&&faces.length===0&&reference){
    const width=Math.min(w,h),left=Math.floor((w-width)/2)
    detail=input.slice([0,left,0],[h,width,3])
    faces=await find(detail,left,w,h,256)
   }
   if(!faces)return {status:'multiple'}
   const result=choose(faces,reference)
   if(result.status!=='single')return result
   const mask=body&&await Promise.race([body,new Promise(ok=>setTimeout(()=>ok(null),25))])
   const player=visiblePlayer(result.face,faces,mask,W,H)
   if(!mask)player.faceOnly=true
   return player
  }finally{input.dispose();detail?.dispose()}
 }
}
