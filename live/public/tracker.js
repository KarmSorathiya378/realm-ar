import {handFreshAge,handMaxAge} from './rules.js'
import {crop} from './scene.js'
import {acquire,duplicate,freshAge,maxAge,stillVisible,faceShift} from './player.js'
import {onTorso} from './pose.mjs'
import {badgeMaxAge,onBadge} from './badge.js'
import {impactWindow} from './flight.js'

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
  const required=p.partial&&!p.matched?3:2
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

// Query the actual ray, including recoil. An ally or a second opponent
// sharing the pixel makes it unusable, even if the first candidate matches.
export function playersAt(pose,x,y){
 if(pose?.status!=='single'||!pose.matched||!(x>0&&x<1&&y>0&&y<1))return []
 return [pose,...(pose.others||[])].filter(p=>p.matched&&p.status==='single'&&
  (p.corners?onBadge(p.corners,x,y):p.mask&&onTorso(p,x,y)))
}
export function playerAt(pose,x,y){
 const hits=playersAt(pose,x,y)
 return hits.length===1?hits[0]:null
}
const frameNumber=video=>video.getVideoPlaybackQuality?.().totalVideoFrames||video.currentTime

// Use one inference at a time. Only a shot can reserve the next frame.
// On worker failure, discard all observations and start a lighter worker.
export function createTracker(matching=false,badges=false,hands=false){
 const limit=hands?handMaxAge:badges?badgeMaxAge:maxAge
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
 let status={status:'search'},running=false,started=0,seq=0,previousFrame=-1,version=0
 let process=filterPose(),job=0,ready=false,stopped=false,accept,reject
 let worker,timer,retries=0,slow=0,stalls=0,reduced=false
 let enroll=false,reference=null,collect=acquire(),target='',direction=0
 let book=Object.create(null),badgeSince=-Infinity
 const surface=()=>document.createElement('canvas')
 let saved=surface(),queued=surface()
 let deferred=null,checks=[],sourceFrame,locks=new Map()
 const patch=surface(),windowCanvas=surface()
 windowCanvas.width=windowCanvas.height=41
 const pixels=windowCanvas.getContext('2d',{willReadFrequently:true})
 patch.width=patch.height=11
 const lens=patch.getContext('2d',{willReadFrequently:true})
 const loaded=new Promise((ok,no)=>{accept=ok;reject=no})
 function clear(){
  deferred=null;checks=[];locks.clear()
  version++;process=filterPose();collect=acquire(direction);previousFrame=-1;badgeSince=-Infinity
  if(matching){saved.width=queued.width=canvas.width=patch.width=windowCanvas.width=0;patch.width=11;windowCanvas.width=41}
  if(ready)status={status:'search'}
 }
 function dispose(){
  clearTimeout(timer)
  worker?.terminate()
  worker=null;running=ready=false
 }
 function fail(){
  if(stopped)return
  clear()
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
  reduced=retries>=2||!!(retries&&reference)
  slow=stalls=0
  let active
  const workerPath=hands?'/hand-worker.js':badges?'/badge-worker.js':'/pose-worker.js?'+(matching?'match=1&':'')+(retries?'compact=1':'')
  try{active=worker=new Worker(workerPath)}
  catch{return fail()}
  timer=setTimeout(fail,matching?26000:12000)
  active.onerror=active.onmessageerror=()=>{if(worker===active)fail()}
  active.onmessage=({data})=>{
   if(active!==worker)return
   if(data.error)return fail()
   if(data.ready){clearTimeout(timer);ready=true;accept();return}
   if(data.seq!==seq)return
   running=false
   if(job!==version)return
   const delay=performance.now()-started
   slow=delay>(matching?200:260)?slow+1:0
   if(!enroll&&slow>=3&&(data.compact||matching))reduced=true
   // One slow frame (for example during a resize or when loading WASM)
   // must not disable body tracking for the remainder of the round.
   stalls=delay>650?stalls+1:0
   if(stalls>=4&&retries===0)return fail()
   if(matching){
    if(enroll){
     if(badges){
      const seen=delay<=badgeMaxAge&&data.pose.target===target
      if(seen&&started-badgeSince<=300){
       book[target]=true
       enroll=false;clear()
       status={status:'paired'}
      }else{
       badgeSince=seen?started:-Infinity
       status=seen?{status:'confirm',progress:.5}:{status:delay>badgeMaxAge?'slow':data.pose.status}
      }
      return
     }
     const candidate=delay<=2100?data.pose:{status:'slow'}
     if(candidate.face&&!candidate.face.motionOnly&&duplicate(candidate.face.vector,book)){
      collect=acquire(direction);status={status:'duplicate',progress:0};return
     }
     const state=collect(candidate.face,started)
     if(state.reference){
      book[target]=state.reference
      reference=book;enroll=false;direction=0;clear()
      status={status:'paired'}
     }else status=candidate.face?state:{status:candidate.status,progress:0}
     status.expires=performance.now()+1800
     return
    }
    // A confirmed comparison already has independent evidence from setup.
    // Never reuse a prior mask when the next comparison fails.
    status=reference&&delay<=limit?data.pose:{status:'slow'}
    if(status.matched)[saved,queued]=[queued,saved]
   }else status=process(delay>650?{status:'slow'}:data.pose,started)
   status.captured=started
   if(matching){
    const current=new Map()
    if(status.matched&&status.status==='single'){
     for(const p of [status,...(status.others||[])]){
      p.captured=started
      p.expires=started+Math.min(limit,p.validFor??limit)
      current.set(p.target,locks.get(p.target)??seq)
     }
    }
    locks=current
    const requests=checks
    checks=[]
    for(const {x,y,launch,confirm} of requests){
     const p=playerAt(status,x,y)
     if(p&&p.target===launch.target&&p.expires>=performance.now()&&
        locks.get(p.target)===launch.lock)confirm(Math.ceil(performance.now()-started))
    }
    if(deferred){
     const next=deferred
     deferred=null
     if(performance.now()-next.time<limit){
      try{submit(next)}catch{return fail()}
     }
    }
   }
   // Leave diagnostic messages visible for slow scans, while the
   // timestamp on any playable observation remains the camera timestamp.
   if(status.status==='slow'){status.expires=performance.now()+1200;return}
   status.expires=status.captured+(matching?Math.min(limit,status.validFor??limit):Math.min(730,Math.max(290,delay*2.2+80)))
  }
 }
 function submit({image,time,frame,media,requests}){
  const w=image.width,h=image.height,rgba=image.data
  if(queued.width!==w||queued.height!==h){queued.width=w;queued.height=h}
  queued.getContext('2d',{willReadFrequently:true}).putImageData(image,0,0)
  checks=requests;sourceFrame=frame
  job=version;started=time;previousFrame=media;running=true
  worker.postMessage({rgba,w,h,version,time,seq:++seq,compact:reduced,reference,stage:'play'},[rgba.buffer])
 }
 // Freeze the local camera crop at the deadline, not when inference or
 // the network catches up. Never let a later frame replace this sample.
 function impact(video,w,h,x,y,due,launch,confirm){
  const time=performance.now(),frame=frameNumber(video)
  if(!reference||!ready||document.hidden||video.paused||video.readyState<2||
     !launch?.target||!launch.lock||locks.get(launch.target)!==launch.lock||!(frame>launch.frame)||
     !(time>=due&&time-due<=impactWindow)||!canvas.width)return
  const request={x,y,launch,confirm}
  if(sourceFrame===frame){
   if(Math.abs(started-due)>impactWindow)return
   if(running)checks.push(request)
   else{
    const p=playerAt(status,x,y)
    if(p?.target===launch.target&&canTag(p,time))confirm(Math.ceil(time-started))
   }
   return
  }
  if(deferred){
   if(deferred.frame===frame&&Math.abs(deferred.time-due)<=impactWindow)deferred.requests.push(request)
   return
  }
  try{
   ctx.drawImage(video,...crop(video,w,h),0,0,canvas.width,canvas.height)
   const image=ctx.getImageData(0,0,canvas.width,canvas.height)
   const next={image,time,frame,media:video.currentTime,requests:[request]}
   if(running)deferred=next
   else submit(next)
  }catch{fail()}
 }
 function sample(video,w,h){
  const t=performance.now()
  if(!ready)return status
  const track=video.srcObject?.getVideoTracks()[0]
  if(document.hidden||video.paused||video.readyState<2||!video.videoWidth||track?.readyState!=='live'||track.muted){
   clear();return {status:'paused'}
  }
  if(running&&t-started>3500){fail();return status}
  if(previousFrame!==-1&&video.currentTime===previousFrame&&t-started>1800){
   status={status:'paused'};return status
  }
  if(matching&&!reference&&!enroll)return {status:'search'}
  if(!running&&t-started>=(matching?50:76)&&video.currentTime!==previousFrame){
   const compact=reduced&&!enroll
   // Retain more source pixels for distant faces. The detector still
   // downsamples to its fixed inference size, while the landmark and
   // descriptor crops use the original detail. Badges keep their own scale.
   const W=hands?640:matching?(badges||enroll?576:Math.min(compact?960:1152,Math.max(576,video.videoWidth))):(reduced?193:257)
   const H=matching?Math.max(160,Math.round(W*h/w)):(reduced?113:161)
   if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
   try{
    ctx.drawImage(video,...crop(video,w,h),0,0,W,H)
    const rgba=ctx.getImageData(0,0,W,H).data
    if(reference){
     if(queued.width!==W||queued.height!==H){queued.width=W;queued.height=H}
     queued.getContext('2d',{willReadFrequently:true}).drawImage(canvas,0,0)
    }
    job=version;started=t;previousFrame=video.currentTime;running=true;sourceFrame=frameNumber(video)
    worker.postMessage({rgba,w:W,h:H,version,time:t,seq:++seq,compact,reference,badgeTarget:badges&&enroll?target:null,stage:enroll?status.status:'play',tilt:enroll?direction:0},[rgba.buffer])
   }catch{fail()}
  }
  if(status.expires<t&&!status.others?.some(p=>canTag(p,t)))status={status:'search'}
  if(!status.matched)return status
  if(status.others?.length){
   for(const p of status.others){
    if(!badges&&!p.follow&&(!hands||!p.body)&&p.frame!==video.currentTime){
     p.frame=video.currentTime;p.move=translation(video,w,h,p.anchor||p.head)
    }
   }
  }
  const f=status.anchor||status.head
  if(!f)return {status:'search'}
  if(!badges&&!status.follow&&(!hands||!status.body)&&status.frame!==video.currentTime){
   status.frame=video.currentTime
   status.move=translation(video,w,h,f)
  }
  const dx=status.move?.x||0,dy=status.move?.y||0
  if(hands&&t-status.captured>handFreshAge){
   // Recoil can put any hand under the sight. Expire each failed patch
   // independently, retaining its mask only to veto overlapping shots.
   for(const p of [status,...(status.others||[])]){
    if(!canTag(p,t))continue
    const a=p.anchor||p.head,mx=p.move?.x||0,my=p.move?.y||0
    if(!a||!compare(video,w,h,a.x,a.y,a.w*.84,a.h*.84,true,true,mx,my)||
       !compare(video,w,h,a.x,a.y,a.w*1.4,a.h*1.4,true,true,mx,my)){
     p.expires=-Infinity
     locks.delete(p.target)
    }
   }
  }else if(!hands&&t-status.captured>freshAge&&(!status.checked||t-status.checked>=60)){
   status.checked=t
   if(!compare(video,w,h,f.x,f.y,f.w*.84,f.h*.84,true,true,dx,dy)){
    status={status:'search'};return status
   }
  }
  if(!dx&&!dy)return status
  return {...status,x:status.x+dx,hipX:status.hipX+dx,y:status.y+dy,bottom:status.bottom+dy}
 }
 function translation(video,w,h,f){
  const width=f.w*1.52,height=f.h*1.52
  if(f.x-width/2<0||f.x+width/2>1||f.y-height/2<0||f.y+height/2>1)return
  try{
   function read(src,l,t,cw,ch){
    pixels.drawImage(src,l+(f.x-width/2)*cw,t+(f.y-height/2)*ch,width*cw,height*ch,0,0,41,41)
    return pixels.getImageData(0,0,41,41).data
   }
   const before=read(saved,0,0,saved.width,saved.height)
   const after=read(video,...crop(video,w,h))
   const d=faceShift(before,after)
   if(d)return {x:d.x*width/41,y:d.y*height/41}
  }catch{}
 }
 function compare(video,w,h,x,y,dx,dy,face,strict,mx=0,my=0){
  try{
   const read=(src,l,t,cw,ch,shiftX=0,shiftY=0)=>{
    lens.drawImage(src,l+(x+shiftX-dx/2)*cw,t+(y+shiftY-dy/2)*ch,cw*dx,ch*dy,0,0,11,11)
    return lens.getImageData(0,0,11,11).data
   }
   const previous=read(saved,0,0,saved.width,saved.height)
   const current=badges?read(canvas,0,0,canvas.width,canvas.height):read(video,...crop(video,w,h),mx,my)
   return stillVisible(previous,current,face,strict)
  }catch{return false}
 }
 function tag(video,w,h,x,y){
  const a=playerAt(sample(video,w,h),x,y)
  if(!a||!reference||!(a.head||a.anchor)||!canTag(a,performance.now()))return null
  // Use the same resampling for the original and live badge pixels.
  // A high-contrast grid can otherwise alias differently in the two crops.
  if(badges){
   try{ctx.drawImage(video,...crop(video,w,h),0,0,canvas.width,canvas.height)}
   catch{return null}
  }
  const dx=a.move?.x||0,dy=a.move?.y||0
  const f=a.anchor||a.head,strict=hands||!!a.follow||badges||performance.now()-a.captured>freshAge
  if(!compare(video,w,h,f.x,f.y,f.w*.84,f.h*.84,true,strict,dx,dy))return null
  if(!compare(video,w,h,x-dx,y-dy,.034*h/w,.034,false,strict,dx,dy))return null
  const age=Math.ceil(performance.now()-a.captured)
  return age>=0&&age<=limit?{age,target:a.target,headHeight:!badges&&!a.follow?a.head?.h:undefined,
   frame:frameNumber(video),lock:locks.get(a.target)}:null
 }
 function restart(){
  if(stopped)return
  // Keep this round's local references. Terminate pending work so that
  // late frames from the previous worker cannot reinstate a target.
  dispose();retries=1;start()
 }
 function forget(){
  if(!hands&&!badges)for(const v of Object.values(book))v.fill(0)
  book=Object.create(null);reference=null;enroll=false;direction=0;clear()
 }
 start()
 return {sample,clear,loaded,tag,impact,forget,restart,
  hit(...args){return tag(...args)?.age??null},
  enroll(id='Friend',tilt=0){
   if(!badges&&(!tilt||id==='Friend'))forget()
   target=id;direction=tilt;reference=null;enroll=true;clear()
  },
  wait(){enroll=false;direction=0;reference=null;clear()},
  play(ids=[]){
   if(hands)book=Object.fromEntries(ids.map(id=>[id,true]))
   enroll=false;direction=0;reference=Object.keys(book).length?book:null;clear()
  },
  linked(id){return !!book[id]},
  get paired(){return !!reference},
  retry(){if(!stopped&&status.status==='failed'){retries=1;start()}},
  stop(){stopped=true;forget();dispose();status={status:'stopped'};canvas.width=0;reject(Error('Stopped'))}
 }
}
