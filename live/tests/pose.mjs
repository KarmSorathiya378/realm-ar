import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {network,detect} from '../public/pose.mjs'
import {filterPose,canTag,createTracker} from '../public/tracker.js'
const file=name=>read(new URL('../public/'+name,import.meta.url))
const weights=file('posenet.bin')
const run=network(JSON.parse(file('posenet.json')),weights.buffer.slice(weights.byteOffset,weights.byteOffset+weights.length))
assert.equal(detect(run(new Uint8Array(257*161*4),257,161)).status,'search')
const j=Array.from({length:17},()=>[])
const put=(k,x,y,s=.93)=>j[k].push({x,y,s})
put(5,.44,.35)
assert.equal(detect(j).status,'search')
put(6,.56,.36)
put(11,.46,.65)
put(12,.54,.66)
const a=detect(j)
assert.equal(a.status,'single')
assert.equal(a.x,.5)
assert.equal(a.hands,null)
put(9,.47,.405)
put(10,.53,.415)
assert.equal(detect(j).hands.x,.5)
j[9][0].s=.3
assert.equal(detect(j).hands,null)
j[9][0].s=.96;j[9][0].x=.32
assert.equal(detect(j).hands,null)
const track=filterPose()
assert.equal(track({...a},10).status,'confirm')
const moving=track({...a,x:.55},180)
assert.equal(moving.status,'single')
assert.ok(moving.x>.5&&moving.x<.55)
assert.equal(track({status:'search'},220).status,'search')
assert.equal(track({...a},320).status,'single')
put(6,.85,.35,.8)
// A duplicate shoulder no longer causes a recurring lockout.
for(let i=0;i<5;i++)assert.equal(track(detect(j),400+i*80).status,'single')
assert.equal(track({status:'multiple'},800).status,'confirm')
assert.equal(track({status:'multiple'},900).status,'multiple')
assert.equal(track({status:'multiple'},1000).status,'multiple')
assert.equal(track({...a},1200).status,'confirm')
assert.equal(track({...a},1300).status,'single')
assert.equal(track({status:'search'},1410).status,'search')
assert.equal(track({...a},1750).status,'confirm')
assert.equal(track({...a},2600).status,'confirm')
assert.equal(track({...a,x:.87},2700).status,'confirm')
console.log('Pose model, acquisition, motion, loss, ambiguity and recovery OK')

import {silhouette} from '../public/visible.js'
import {onTorso} from '../public/pose.mjs'
const full=file('pose75.bin')
const high=network(JSON.parse(file('pose75.json')),full.buffer.slice(full.byteOffset,full.byteOffset+full.length))
for(const [w,h] of [[257,161],[193,113]]){
 assert.equal(detect(high(new Uint8Array(w*h*4),w,h)).status,'search')
}
const joints=(...items)=>{
 const result=Array.from({length:17},()=>[])
 for(const [k,x,y,s=.91] of items)result[k].push({x,y,s})
 return result
}
const cropped=detect(joints([0,.5,.4],[1,.52,.39],[2,.48,.39],[6,.43,.48]))
assert.equal(cropped.partial,true)
assert.ok(onTorso(cropped,.5,.4))
assert.ok(!onTorso(cropped,.5,.70))
const side=detect(joints([5,.5,.4],[7,.57,.54],[9,.62,.61]))
assert.ok(side.partial&&onTorso(side,.57,.54))
assert.ok(!onTorso(side,.62,.4))
assert.equal(detect(joints([9,.48,.5])).status,'search')
const shirt=detect(joints([5,.4,.43],[6,.47,.43],[11,.41,.62],[12,.46,.62],[5,.56,.89,.64]))
assert.equal(shirt.status,'single')
const pair=detect(joints([5,.25,.3],[6,.36,.32],[11,.27,.57],[12,.35,.58],[5,.62,.37],[6,.71,.39],[11,.64,.61],[12,.69,.61]))
assert.equal(pair.status,'multiple')
const mask=new Float32Array(100*60)
for(let i=15;i<32;i++)mask.fill(.99,i*100+30,i*100+40)
mask[20*100+35]=0
const visible=silhouette(mask,100,60)
assert.equal(visible.partial,true)
assert.equal(onTorso(visible,.31,.35),true)
assert.equal(onTorso(visible,.351,.34),false)
assert.equal(onTorso(visible,.41,.42),false)
const close=silhouette(mask,100,60,2/3)
assert.ok(close.x>visible.x&&close.width<visible.width)
assert.ok(onTorso(close,.5+(.31-.5)*2/3,.5+(.35-.5)*2/3))
assert.ok(!onTorso(close,.31,.35))
assert.ok(!onTorso(close,.08,.38))
const phase=filterPose()
assert.equal(phase(visible,100).status,'confirm')
assert.equal(phase(visible,210).status,'confirm')
assert.equal(phase(visible,320).status,'single')
assert.equal(phase({status:'search'},450).status,'search')
for(let i=15;i<32;i++)mask.fill(.99,i*100+70,i*100+80)
assert.equal(silhouette(mask,100,60).status,'multiple')
assert.equal(silhouette(mask.fill(0),100,60).status,'search')
// One body split into two pieces by an occlusion. The gap is not hittable.
for(let y=7;y<=45;y++)if(y!==23&&y!==24)mask.fill(.99,y*100+41,y*100+59)
const split=silhouette(mask,100,60)
assert.equal(split.status,'single')
assert.equal(onTorso(split,.5,.38),true)
assert.equal(onTorso(split,.5,.4),false)
assert.equal(onTorso(split,.5,.44),true)

assert.equal(silhouette(mask.fill(1),100,60).status,'search')
console.log('Partial pose, visible pixels, isolated noise, ambiguous frames and loss OK')

assert.ok(!canTag({status:'multiple',expires:200},100))
assert.ok(!canTag({...a,expires:120},121))
assert.ok(!canTag(undefined,0))
assert.ok(canTag({...a,expires:120},119))

// Simulate a hung worker, a late event from it and subsequent errors.
const workers=[]
globalThis.Worker=class {
 constructor(url){this.url=url;workers.push(this)}
 terminate(){this.dead=true}
 postMessage({seq}){this.seq=seq}
 emit(data){this.onmessage({data})}
}
let now=1000
const original=globalThis.performance
globalThis.performance={now:()=>now}
const video={videoWidth:800,videoHeight:400,currentTime:1,readyState:4,srcObject:{getVideoTracks:()=>[{readyState:'live'}]}}
const ctx={drawImage(){},getImageData(){return {data:new Uint8ClampedArray(4)}}}
globalThis.document={createElement:()=>({getContext:()=>ctx}),hidden:false}
const tracker=createTracker()
try{
 const first=workers[0]
 first.emit({ready:true});await tracker.loaded
 const sample=()=>tracker.sample(video,800,400)
 sample()
 now+=3501
 assert.equal(sample().status,'restarting')
 assert.ok(first.dead)
 const replacement=workers[1]
 assert.match(replacement.url,/compact/)
 replacement.emit({ready:true});sample()
 first.emit({error:true})
 assert.equal(workers.length,2)
 replacement.emit({seq:replacement.seq,pose:{...a},compact:true})
 assert.equal(sample().status,'confirm')
 video.currentTime++;now+=100;sample()
 replacement.emit({seq:replacement.seq,pose:{...a},compact:true})
 assert.ok(canTag(sample(),now))
 now+=600;assert.ok(!canTag(sample(),now))
 replacement.onerror()
 workers[2].onerror()
 assert.equal(sample().status,'failed')
 tracker.retry()
 assert.equal(workers.length,4)
}finally{
 tracker.stop();globalThis.performance=original
 delete globalThis.document;delete globalThis.Worker
}
console.log('Stale observations, stalled worker, automatic and manual recovery OK')
