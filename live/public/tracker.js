import {crop} from './scene.js'

export function canTag(observation,now){
 return observation?.status==='single'&&Number.isFinite(observation.expires)&&observation.expires>=now
}

export function filterPose(){
 let previous=null,seen=0,stamp=0,confirmed=false,gap=false,lastMultiple=-Infinity
 return (p,t)=>{
  if(p.status==='multiple'){
   // Immediately disallow hits, but only warn after independent frames.
   const repeated=t-lastMultiple<740
   lastMultiple=t
   previous=null;seen=0;confirmed=false
   return {status:repeated?'multiple':'confirm'}
  }
  lastMultiple=-Infinity
  if(p.status!=='single'){
   // Keep only the matching history for a brief dropout, never a target.
   gap=true
   if(!confirmed||t-stamp>320){previous=null;seen=0;confirmed=false}
   return {status:p.status}
  }
  const stable=previous&&t-stamp<(gap?320:740)&&Math.abs(p.x-previous.x)<.21&&Math.abs(p.y-previous.y)<.23
  gap=false
  seen=stable?seen+1:1
  const required=p.partial?3:2
  if(stable&&!p.partial&&!previous.partial){
   for(const k of ['x','y','width','bottom','hipX','hipWidth']){
    if(Number.isFinite(p[k]+previous[k]))p[k]=p[k]*.74+previous[k]*.26
   }
  }
  confirmed=seen>=required
  previous=p;stamp=t
  return confirmed?p:{status:'confirm'}
 }
}

// Use one inference at a time, with no queue of stale camera frames.
// On worker failure, discard all observations and start a lighter worker.
export function createTracker(){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
 let status={status:'search'},running=false,started=0,seq=0,previousFrame=-1,version=0
 let process=filterPose(),job=0,ready=false,stopped=false,accept,reject
 let worker,timer,retries=0,slow=0,reduced=false
 const loaded=new Promise((ok,no)=>{accept=ok;reject=no})
 function clear(){
  version++;process=filterPose();previousFrame=-1
  if(ready)status={status:'search'}
 }
 function dispose(){
  clearTimeout(timer)
  worker?.terminate()
  worker=null;running=ready=false
 }
 function fail(){
  if(stopped)return
  dispose()
  if(retries<2){
   retries++
   start()
  }else{
   status={status:'failed'}
   reject(Error('Tracking unavailable'))
  }
 }
 function start(){
  clear()
  status={status:retries?'restarting':'search'}
  reduced=retries>=2
  slow=0
  let active
  try{active=worker=new Worker('/pose-worker.js'+(retries?'?compact=1':''))}
  catch{return fail()}
  timer=setTimeout(fail,12000)
  active.onerror=active.onmessageerror=()=>{if(worker===active)fail()}
  active.onmessage=({data})=>{
   if(active!==worker)return
   if(data.error)return fail()
   if(data.ready){clearTimeout(timer);ready=true;accept();return}
   if(data.seq!==seq)return
   running=false
   if(job!==version)return
   const delay=performance.now()-started
   slow=delay>260?slow+1:0
   if(data.compact&&slow>=3)reduced=true
   if(slow>=6&&delay>650&&retries===0)return fail()
   status=process(delay>650?{status:'slow'}:data.pose,started)
   status.expires=started+Math.min(730,Math.max(290,delay*2.2+80))
  }
 }
 function sample(video,w,h){
  const t=performance.now()
  if(!ready)return status
  const track=video.srcObject?.getVideoTracks()[0]
  if(document.hidden||video.paused||video.readyState<2||!video.videoWidth||track?.readyState!=='live'||track.muted){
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
  if(status.expires<t)status={status:'search'}
  return status
 }
 start()
 return {sample,clear,loaded,
  retry(){if(!stopped&&status.status==='failed'){retries=1;start()}},
  stop(){stopped=true;dispose();status={status:'stopped'};canvas.width=0;reject(Error('Stopped'))}
 }
}
