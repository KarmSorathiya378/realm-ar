import {crop} from './scene.js'
// Process only the portion of the rear camera visible through object-fit: cover.
// Transfer each sample once, with no waiting queue. Drop results after a resize.
export function filterPose(){
 let previous=null,seen=0,stamp=0,blockedUntil=0
 return (p,t)=>{
  if(p.status==='multiple')blockedUntil=t+650
  if(p.status!=='single'||t<blockedUntil){
   seen=0;previous=null
   return {status:t<blockedUntil?'multiple':p.status}
  }
  const stable=previous&&t-stamp<740&&Math.abs(p.x-previous.x)<.21&&Math.abs(p.y-previous.y)<.23
  seen=stable?seen+1:1
  if(stable&&!p.partial&&!previous.partial)for(const k of ['x','y','width','bottom','hipX','hipWidth'])if(Number.isFinite(p[k]+previous[k]))p[k]=p[k]*.74+previous[k]*.26
  previous=p;stamp=t
  return seen>=(p.partial?3:2)?p:{status:'confirm'}
 }
}
export function createTracker(){
 const worker=new Worker('/pose-worker.js')
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
 let status={status:'search'},running=false,started=0,seq=0,previousFrame=-1,version=0
 let process=filterPose(),job=0,ready=false,broken=false,accept,reject
 let slow=0,reduced=false
 const loaded=new Promise((ok,no)=>{accept=ok;reject=no})
 const timer=setTimeout(fail,22000)
 function fail(){
  clearTimeout(timer);broken=true;running=false;status={status:'failed'}
  reject(Error('Tracking unavailable'));worker.terminate()
 }
 worker.onerror=fail
 worker.onmessage=({data})=>{
  if(data.error)return fail()
  if(data.ready){clearTimeout(timer);ready=true;accept();return}
  running=false
  if(data.seq!==seq||job!==version)return
  const delay=performance.now()-started
  slow=delay>260?slow+1:0
  if(data.compact&&slow>=3)reduced=true
  status=process(delay>650?{status:'slow'}:data.pose,started)
  status.expires=started+Math.min(730,Math.max(290,delay*2.2+80))
 }
 function clear(){
  version++;status={status:'search'};process=filterPose();previousFrame=-1
 }
 function sample(video,w,h){
  const t=performance.now()
  if(broken||!ready)return {status:broken?'failed':'search'}
  if(document.hidden||video.paused||video.readyState<2||!video.videoWidth||video.srcObject?.getVideoTracks()[0]?.readyState!=='live'||video.srcObject.getVideoTracks()[0].muted){
   clear();return {status:'paused'}
  }
  if(running&&t-started>3500){fail();return status}
  if(!running&&t-started>=76&&video.currentTime!==previousFrame){
   const W=reduced?193:257,H=reduced?113:161
   if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
   try{
    ctx.drawImage(video,...crop(video,w,h),0,0,W,H)
    const rgba=ctx.getImageData(0,0,W,H).data
    job=version;started=t;previousFrame=video.currentTime;running=true
    worker.postMessage({rgba,w:W,h:H,seq:++seq},[rgba.buffer])
   }catch{fail()}
  }
  // Never score a stale frame. Keep the filter's confirmation history
  // while the next inference is running so slow frames can still confirm.
  if(status.expires<t)status={status:'search'}
  return status
 }
 return {sample,clear,loaded,stop(){clearTimeout(timer);worker.terminate();canvas.width=0;reject(Error('Stopped'))}}
}
