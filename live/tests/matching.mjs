import assert from 'node:assert/strict'
import './continuity.mjs'
import './hands.mjs'
import './search.mjs'
import {acquire,choose,identify,duplicate,visiblePlayer,stillVisible,maxAge} from '../public/player.js'
import {onPart} from '../public/visible.js'
import {createTracker} from '../public/tracker.js'

function face(d=0,x=.5){
 const vector=new Float32Array(128)
 vector[10]=.2;vector[5]=d
 return {x,y:.33,w:.12,h:.24,vector,pixels:66,score:.9}
}
const f=face(),ref=f.vector,other=face(.78,.81)
const result=(faces,reference=ref)=>choose(faces,reference).status
assert.equal(result([],null),'search')
assert.equal(result([f,other],null),'multiple')
assert.equal(result([other],null),'center')
assert.equal(result([face(0,.64)],null),'center')
assert.equal(result([{...f,pixels:29}],null),'closer')
assert.equal(result([f],null),'candidate')
assert.equal(result([face(.08)]),'single')
assert.equal(result([face(.7)]),'different')
assert.equal(result([face(NaN)]),'different')
assert.equal(result([{...f,pixels:17}]),'different')
assert.equal(result([f,face(.18,.85)]),'multiple')
assert.equal(result([face(.45),face(.50,.85)]),'multiple')
assert.equal(result([f,face(.76,.51)]),'multiple')
assert.equal(choose([other,f],ref).face,f)
const scan=acquire()
for(const [t,who] of [[0,f],[200,f],[300,null],[400,f],[600,f],[800,face(.78)],[970,f],[1800,f],[2000,f],[2200,f]]){
 assert.equal(scan(who,t).reference,undefined)
}
assert.equal(scan(f,2400).reference,ref)

// A bystander standing still or leaning in the wrong direction never links.
for(const dir of [-1,1]){
 const next=acquire(dir)
 let t=0
 const observe=(roll,who=f)=>next({...who,roll},t+=180)
 for(let i=0;i<9;i++)assert.equal(observe(0).reference,undefined)
 for(let i=0;i<4;i++)assert.equal(observe(-dir*18).reference,undefined)
 observe(dir*18);observe(dir*20)
 assert.equal(observe(0,face(.82)).reference,undefined)
 for(let i=0;i<5;i++)observe(0)
 observe(dir*19);observe(dir*20);observe(0)
 assert.equal(observe(0).reference,ref)
}
// Fast links still require the same reference before and after the
// motion. Landmark-only frames can never stand in for identity checks.
for(const dir of [-1,1]){
 const roll={...f,vector:undefined,motionOnly:true,roll:dir*18}
 const neutral={...roll,roll:0}
 for(const last of [f,face(.74),neutral,null]){
  const next=acquire(dir)
  assert.equal(next(neutral,0).status,'search')
  assert.equal(next(f,100).status,'confirm')
  assert.equal(next(f,155).status,'confirm')
  assert.equal(next(f,240).status,'tilt')
  assert.equal(next(roll,310).status,'tilt')
  assert.equal(next(roll,390).status,'return')
  assert.equal(next(last,490).reference,last===f?ref:undefined)
 }
 const shifted=acquire(dir)
 shifted(f,0);shifted(f,140)
 shifted({...roll,x:.68},210);shifted(roll,290)
 assert.equal(shifted(f,370).reference,undefined)
 const neverMoved=acquire(dir)
 for(let k=0;k<50;k++)assert.equal(neverMoved(k<3?f:neutral,k*80).reference,undefined)
}
const roster={Nova:ref,Echo:other.vector}
assert.equal(identify([f,other],roster).id,'Nova')
assert.equal(identify([{...f,x:.18},{...other,x:.5}],roster).id,'Echo')
assert.equal(identify([face(.39)],roster).status,'multiple')
assert.equal(identify([face(2)],roster).status,'different')
assert.equal(duplicate(face(.7).vector,roster),true)
console.log('Directed movement, static face rejection, duplicate links and multi-player assignment OK')

// Identical body masks and colors must never suffice to associate a player.
const w=150,h=80,mask=new Float32Array(w*h)
function rect(x,y,right,bottom,value=1){
 for(let v=y;v<bottom;v++)mask.fill(value,v*w+x,v*w+right)
}
rect(66,17,84,34);rect(58,34,94,74);rect(70,56,80,59,0)
rect(112,17,130,34);rect(104,34,140,74)
const detect=faces=>{
 const a=choose(faces,ref)
 return a.face?visiblePlayer(a.face,faces,mask,w,h):a
}
const a=detect([f,other])
assert.ok(onPart(a,.5,.33)&&onPart(a,.5,.60))
assert.ok(!onPart(a,.5,.71)&&!onPart(a,.81,.58))
assert.equal(detect([face(.74)]).matched,undefined)
rect(94,34,104,61)
const shared=detect([f,other])
assert.ok(!onPart(shared,.5,.6)&&onPart(shared,.5,.33))
rect(0,34,w,h,0)
for(const data of [mask,null]){
 const head=visiblePlayer(f,[f],data,w,h)
 assert.ok(onPart(head,.5,.33))
 assert.ok(!onPart(head,.5,.51)&&!onPart(head,.6,.33))
}
console.log('Automatic acquisition, ambiguous and different faces, shared bodies, wall holes and head-only peeks OK')

const pixels=(offset=0)=>Uint8ClampedArray.from({length:11*11*4},(_,i)=>60+Math.floor(i/4)%81+offset)
const flat=new Uint8ClampedArray(11*11*4).fill(100)
assert.ok(!stillVisible(pixels(),flat,true))
assert.ok(!stillVisible(pixels(),pixels(25),true,true))
assert.ok(stillVisible(pixels(),pixels(3),true,true))
const center=pixels();center.fill(240,240,243)
assert.ok(!stillVisible(pixels(),center))
const workers=[]
globalThis.Worker=class{
 constructor(url){this.url=url;workers.push(this)}
 postMessage(job){this.job=job}
 emit(pose){this.onmessage({data:pose?{seq:this.job.seq,pose}:{ready:true}})}
 terminate(){}
}
let now=1000,live=pixels(),src
const original=globalThis.performance
globalThis.performance={now:()=>now}
const video={videoWidth:800,videoHeight:400,currentTime:0,readyState:4,srcObject:{getVideoTracks:()=>[{readyState:'live'}]}}
const ctx={drawImage(input){src=input},getImageData(){return {data:src===video?live:pixels()}}}
globalThis.document={createElement:()=>({getContext:()=>ctx}),hidden:false}
const tracker=createTracker(true)
try{
 const args=[video,800,400],shoot=()=>tracker.hit(...args,.5,.33)
 const frame=pose=>{
  video.currentTime++;now+=180
  tracker.sample(...args)
  workers.at(-1).emit(pose)
 }
 assert.match(workers[0].url,/match=1/)
 workers[0].emit()
 await tracker.loaded
 tracker.sample(...args)
 assert.equal(workers[0].job,undefined)
 tracker.enroll()
 for(let i=0;i<3;i++)frame(choose([f],null))
 assert.equal(tracker.paired,false)
 frame(choose([f],null))
 assert.ok(tracker.paired)
 assert.equal(shoot(),null)
 const match=()=>visiblePlayer(f,[f],mask,w,h)
 frame(match())
 assert.equal(shoot(),0)
 live=flat
 assert.equal(shoot(),null)
 live=pixels()
 frame({status:'different'})
 assert.equal(shoot(),null)
 // Six moderately slow observations and one isolated stall should not
 // turn off segmentation by restarting the worker.
 for(const delay of [210,220,230,240,250,260,700]){
  video.currentTime++;now+=100;tracker.sample(...args)
  now+=delay;workers[0].emit(match())
 }
 assert.equal(workers.length,1)
 assert.equal(shoot(),null)
 frame(match())
 now+=310
 assert.equal(shoot(),310)
 live=pixels(25)
 assert.equal(shoot(),null)
 live=pixels()
 workers[0].onerror()
 assert.equal(shoot(),null)
 workers[1].emit()
 frame(match())
 assert.equal(workers[1].job.reference.Friend,ref)
 assert.equal(shoot(),0)
 now+=maxAge+1
 assert.equal(shoot(),null)
 frame(match())
 document.hidden=true
 assert.equal(shoot(),null)
 document.hidden=false
 video.currentTime++;now+=185
 tracker.sample(...args)
 tracker.restart()
 workers[1].emit(match())
 assert.ok(tracker.paired)
 assert.equal(shoot(),null)
 workers[2].emit()
 frame(match())
 assert.equal(workers[2].job.reference.Friend,ref)
 assert.equal(shoot(),0)
 now+=1900
 assert.equal(tracker.sample(...args).status,'paused')
 assert.equal(shoot(),null)
 frame(match())
 assert.equal(shoot(),0)
 video.currentTime++;now+=181
 tracker.sample(...args)
 tracker.forget()
 workers[2].emit(match())
 assert.ok(!tracker.paired&&ref.every(v=>v===0))
 assert.equal(shoot(),null)
}finally{
 tracker.stop();globalThis.performance=original
 delete globalThis.document;delete globalThis.Worker
}
console.log('Live patches, stable frames, worker recovery, expiry, backgrounding and in-flight reference reset OK')
