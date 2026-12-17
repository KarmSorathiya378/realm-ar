import assert from 'node:assert/strict'
import {readShirt,registration,checkPatch,matchShirt,closeScale,closeHeight} from '../public/shirt.js'
import {onTorso} from '../public/pose.mjs'
import {createTracker} from '../public/tracker.js'

const w=101,h=81,red=[173,45,69],blue=[32,70,181],wall=[169,168,163]
const camera=new Uint8ClampedArray(w*h*4),mask=new Float32Array(w*h)
function fill(left,top,right,base,rgb,person=true){
 for(let y=top;y<base;y++)for(let x=left;x<right;x++){
  const i=y*w+x
  camera.set([...rgb,255],4*i)
  mask[i]=person ? .99 : 0
 }
}
const clear=()=>fill(0,0,w,h,wall,false)
const shirt=(color=red)=>fill(37,21,64,62,color)
const torso={status:'single',x:.5,y:.26,bottom:.76,width:.24,hipWidth:.24,hipX:.5}
const unknown={status:'search'}
const crowd={status:'multiple'}
clear();shirt()
const ref=readShirt(torso,camera,w,h)
assert.ok(ref)
assert.equal(readShirt(crowd,camera,w,h),null)
assert.equal(readShirt({...torso,partial:true},camera,w,h),null)
const sample=registration()
assert.equal(sample(ref,100),null)
assert.equal(sample(ref,200),null)
assert.deepEqual(sample(ref,300),ref)
assert.equal(sample(ref,920),null)
shirt(blue)
const other=readShirt(torso,camera,w,h)
assert.equal(sample(other,1020),null)
assert.equal(sample(ref,1120),null)
assert.equal(sample(ref,1190),null)
const match=(p=unknown,scale=1)=>matchShirt(p,camera,w,h,ref,mask,scale)
assert.notEqual(match(torso).status,'single')
assert.notEqual(matchShirt(torso,camera,w,h,ref).status,'single')
shirt([152,40,60])
assert.ok(onTorso(match(torso),.5,.5))
assert.ok(onTorso(matchShirt(torso,camera,w,h,ref),.5,.5))
// The room member and a passerby can be present at the same time.
fill(4,18,28,57,blue)
assert.ok(onTorso(match(crowd),.5,.5))
assert.ok(!onTorso(match(crowd),.16,.5))
fill(4,18,28,57,red)
assert.equal(match(crowd).status,'multiple')
assert.equal(match().status,'multiple')
clear();fill(45,35,53,47,red,false)
assert.equal(match().status,'search') // the shirt color on a wall is insufficient
for(const side of [-1,1]){
 clear()
 const x=side<0?31:65
 fill(x,26,x+6,53,red)
 fill(x+2,38,x+5,41,wall,false)
 const a=matchShirt(unknown,camera,w,h,ref,mask,closeScale,closeHeight)
 const map=v=>.5+(v-.5)*closeScale
 const my=v=>.5+(v-.5)*closeHeight
 assert.ok(a.matched)
 assert.ok(onTorso(a,map((x+2)/w),my(31/h)))
 assert.ok(!onTorso(a,map((x+3)/w),my(39/h)))
 assert.ok(!onTorso(a,map((x-2)/w),my(31/h)))
 assert.ok(!onTorso(a,(x+2)/w,31/h))
}
const patch=color=>new Uint8ClampedArray(Array(49).fill([...color,255]).flat())
assert.ok(checkPatch(patch(red),ref))
assert.ok(!checkPatch(patch(blue),ref))
const blocked=patch(red)
blocked.set(wall,24*4)
assert.ok(!checkPatch(blocked,ref))
console.log('Stable shirt, color mismatch, crowd, two-sided peeks, holes and current pixels OK')

// Exercise the actual sampling, confirmation, shot and restart paths.
const workers=[]
globalThis.Worker=class{
 constructor(){workers.push(this)}
 postMessage(job){this.job=job}
 emit(pose){this.onmessage({data:pose?{seq:this.job.seq,pose}:{ready:true}})}
 terminate(){}
}
let now=1000,live=red
const original=globalThis.performance
globalThis.performance={now:()=>now}
const video={videoWidth:800,videoHeight:400,currentTime:0,readyState:4,srcObject:{getVideoTracks:()=>[{readyState:'live'}]}}
const ctx={drawImage(){},getImageData(x,y,w){return {data:w===7?patch(live):camera.slice()}}}
globalThis.document={createElement:()=>({getContext:()=>ctx}),hidden:false}
const tracker=createTracker()
try{
 const args=[video,800,400],shoot=()=>tracker.hit(...args,.5,.5)
 const frame=pose=>{
  video.currentTime++;now+=100
  tracker.sample(...args)
  workers.at(-1).emit(pose)
 }
 workers[0].emit()
 await tracker.loaded
 tracker.enroll()
 for(let n=0;n<2;n++)frame({...torso,swatch:ref})
 assert.equal(tracker.lock(...args),false)
 frame({...torso,swatch:ref})
 assert.equal(shoot(),null)
 assert.equal(tracker.lock(...args),true)
 clear();shirt()
 frame(match());frame(match())
 assert.equal(shoot(),0)
 live=blue
 assert.equal(shoot(),null)
 live=red
 frame({status:'different'})
 assert.equal(shoot(),null)
 frame(match());frame(match())
 assert.equal(shoot(),0)
 workers[0].onerror()
 assert.equal(shoot(),null)
 workers[1].emit()
 frame(match());frame(match())
 assert.deepEqual(workers[1].job.color,ref)
 assert.equal(shoot(),0)
 now+=276
 assert.equal(shoot(),null)
 tracker.forget()
 assert.equal(tracker.paired,false)
 frame(match());frame(match())
 assert.equal(shoot(),null)
}finally{
 tracker.stop();globalThis.performance=original
 delete globalThis.document;delete globalThis.Worker
}
console.log('Pairing, fresh shot check, worker recovery, expiry and new round isolation OK')
