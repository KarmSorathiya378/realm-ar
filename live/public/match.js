import {choose,identify,visiblePlayer} from './player.js'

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

 async function find(input,offset,w,h,size,limit=6){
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
   out.push({roll:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,x:(offset+(a.x+b.x+mouth.x)/3)/w,y:(mid*.61+mouth.y*.39)/h,
    w:pixels/w,h:Math.min(box.height*1.08,eye*3)/h,pixels,score:detection.score,vector:descriptor})
  }
  if(out.length!==detections.length)return detections.length===1?[]:null
  for(const {box} of others)out.push({x:(offset+box.x+box.width/2)/w,y:(box.y+box.height/2)/h,w:box.width/w,h:box.height/h})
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
 let detailPass=0
 return async({rgba,w,h,reference,compact,tilt=0},foreground)=>{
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
   let faces=await find(input,0,w,h,320,reference?6:1)
   if(faces&&faces.length===0&&(tilt||reference&&(!compact||++detailPass%2===1))){
    const width=Math.min(w,h),left=Math.floor((w-width)/2)
    const roll=tilt*17,angle=roll*Math.PI/180
    detail=tilt?straighten(rgba,w,h,width,left,angle):input.slice([0,left,0],[h,width,3])
    faces=await find(detail,left,w,h,256,reference?6:1)
    if(tilt&&faces)for(const f of faces){
     const u=(f.x-.5)*w,v=(f.y-.5)*h
     f.x=.5+(Math.cos(angle)*u-Math.sin(angle)*v)/w
     f.y=.5+(Math.sin(angle)*u+Math.cos(angle)*v)/h
     f.roll+=roll
    }
   }
   if(!faces)return {status:'multiple'}
   const result=reference?identify(faces,reference):choose(faces,null)
   if(result.status!=='single')return result
   const mask=body&&await Promise.race([body,new Promise(ok=>setTimeout(()=>ok(null),25))])
   const player=visiblePlayer(result.face,faces,mask,W,H)
   player.target=result.id
   if(!mask)player.faceOnly=true
   return player
  }finally{input.dispose();detail?.dispose()}
 }
}
