import {crop} from './scene.js'
import {onBadge,stationAge} from './badge.js'

// A shared physical point is optional. Devices agree on the printed
// location without sending their frames or inferring a GPS position.
export function supplyStation(){
 const canvas=document.createElement('canvas')
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 let worker,busy=false,failed=false,seq=0,started=-Infinity,last=-1
 let found=null,streak=0,since=0
 function reset(){
  seq++;busy=false;found=null;streak=since=0;last=-1
 }
 function stop(){reset();worker?.terminate();worker=null;canvas.width=0}
 function fail(){stop();failed=true}
 function read(video,w,h,t){
  if(failed)return null
  if(!worker){
   try{
    worker=new Worker('/badge-worker.js')
    worker.onerror=fail
    worker.onmessage=({data})=>{
     if(data.error)return fail()
     if(data.ready||data.seq!==seq)return
     busy=false
     const p=data.pose
     if(!p?.station){found=null;streak=since=0;return}
     const stable=found&&started-found.time<=stationAge&&Math.hypot(p.x-found.x,p.y-found.y)<.15
     streak=stable?streak+1:1
     const centered=onBadge(p.corners,.5,.5)
     since=centered&&stable&&since?since:centered?started:0
     found={...p,time:started}
    }
   }catch{fail();return null}
  }
  if(busy&&t-started>3500){fail();return null}
  if(!busy&&t-started>90&&video.currentTime!==last){
   try{
    const W=576,H=Math.round(W*h/w)
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    ctx.drawImage(video,...crop(video,w,h),0,0,W,H)
    const rgba=ctx.getImageData(0,0,W,H).data
    last=video.currentTime;busy=true;started=t
    worker.postMessage({seq:++seq,station:true,rgba,w:W,h:H},[rgba.buffer])
   }catch{fail();return null}
  }
  if(!found||streak<2||t-found.time>stationAge)return null
  return {x:(found.x-.5)*w/h,y:found.y-.5,hold:since?Math.min(1,(found.time-since)/380):0}
 }
 function age(t){
  const n=found?Math.ceil(t-found.time):Infinity
  return streak>=2&&n>=0&&n<=stationAge?n:null
 }
 return {read,reset,stop,age,get failed(){return failed}}
}
