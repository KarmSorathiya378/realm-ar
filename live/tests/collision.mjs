import assert from 'node:assert/strict'
import {createTracker,playerAt} from '../public/tracker.js'
import {flightTime,flights,trajectory,impactWindow} from '../public/flight.js'
import {weapons} from '../public/weapons.js'
import {roomCode,lobbyHint,handProtocol,handFreshAge,handMaxAge,handSigns} from '../public/rules.js'
import {handScene,observeHand} from '../public/hands.js'
import {applyAction,setup,validateAction,viewFor} from '../src/logic.js'

assert.equal(roomCode('  abC-23z '),'ABC23Z')
for(const bad of ['','ABC123','ABCDE0','ABC23Z7',null])assert.equal(roomCode(bad),null)
let room=setup([]),time=1000
function act(key,op,extra={},ok=true){
 const a={op,t:time,seq:time,round:room.start,roster:room.roster,...extra}
 assert.equal(validateAction(room,key,a).ok,ok,JSON.stringify(a))
 if(ok)room=applyAction(room,key,a)
}
act('a','create',{tracking:'hands',weapon:'r7'})
act('b','join',{resume:true},false)
act('b','join')
act('c','join')
act('b','join',{resume:true})
assert.equal(room.players.length,3)
const lobby=()=>viewFor(room,'b')
assert.match(lobbyHint(lobby(),false,true),/Reconnecting/)
assert.match(lobbyHint(lobby(),true,true),/Confirming/)
for(const id of ['a','b'])act(id,'ready',{matching:handProtocol})
assert.match(lobbyHint(lobby(),true,true),/Lynx/)
act('a','start',{},false)
act('c','ready',{matching:handProtocol})
act('a','start')
time=room.start
const fire=()=>act('a','fire',{target:'Lynx',band:1,age:20})
const impact=(shot,age=40,ok=true)=>act('a','impact',{shot,target:'Lynx',age},ok)
fire()
const first=time
time+=100;act('c','shield')
time+=80;impact(first)
assert.equal(room.players[2].hp,330,'shield started after arrival')
time=first+2300;fire()
time+=180;impact(first+2300)
assert.equal(room.players[2].hp,330,'shield expired after arrival')
assert.equal(room.players[0].blocked,first+2300)
console.log('Invite, readiness, seat resume and both edges of delayed shield confirmation OK')

// Fake only the camera/worker boundary. Exercise the actual tracker,
// timer, visible masks and server reducer with a controllable clock.
const saved=globalThis.performance
let worker,clock=1000,frame=1
globalThis.performance={now:()=>clock}
globalThis.Worker=class {
 constructor(){worker=this}
 postMessage(data){this.job=data}
 emit(pose){this.onmessage({data:pose?{seq:this.job.seq,pose}:{ready:true}})}
 terminate(){}
}
const video={videoWidth:800,videoHeight:400,readyState:4,get currentTime(){return frame/30},
 getVideoPlaybackQuality:()=>({totalVideoFrames:frame}),srcObject:{getVideoTracks:()=>[{readyState:'live'}]}}
let coveredX
const context={drawImage(src,left,top,width){
 // Obscure only the wider patch around one hand. Both the inner sample
 // and the sight still look alike, and the other hand stays visible.
 this.blank=src===video&&Math.abs(left+width/2-coveredX*800)<1&&width>40
},putImageData(){},getImageData(x,y,width,height){
 if(this.blank&&width===11)return {data:new Uint8ClampedArray(484)}
 return {width,height,data:Uint8ClampedArray.from({length:484},(_,i)=>i%128)}
}}
globalThis.document={hidden:false,createElement:()=>({getContext:()=>context})}
function person(target,u){
 const mask=new Uint8Array(100*50)
 for(let y=19;y<31;y++)mask.fill(1,y*100+u-1,y*100+u+1)
 return {target,status:'single',matched:true,partial:true,mask,w:100,h:50,scale:1,
  anchor:{x:u/100,y:.5,w:.04,h:.1}}
}
const group=(u=52)=>({...person('Echo',49),others:[person('Lynx',u)]})
assert.equal(playerAt(group(),.52,.5).target,'Lynx')
assert.equal(playerAt(group(49),.49,.5),null)
assert.equal(playerAt({...group(),status:'multiple'},.52,.5),null)
const badge={status:'single',matched:true,corners:[{x:.4,y:.5},{x:.5,y:.4},{x:.6,y:.5},{x:.5,y:.6}]}
assert.equal(playerAt({...badge,others:[badge]},.5,.5),null)
assert.equal(playerAt(badge,.42,.42),null)
const ray={x:.04,y:0},delay=flightTime(weapons.r7,1)
const path=t=>trajectory({x:.2,y:0},ray,t,delay)
assert.ok(Math.abs(path(delay/2).x-.12)<1e-6)
assert.ok(path(delay).y>0&&path(delay).y===4*path(delay/2).y)
const args=[video,800,400]
const tracker=createTracker(true,false,true)
let confirms=0
const shots=flights(s=>{
 const point=trajectory({x:0,y:0},s,delay,delay)
 tracker.impact(...args,.5+point.x/2,.5+point.y,s.due,s.data,age=>{
  confirms++
  if(confirms===1){time+=delay+age;impact(s.data.shot,age)}
 })
},()=>clock,()=>0,()=>{})
function launch(){
 clock+=600;frame++
 tracker.sample(...args);worker.emit(group())
 const tag=tracker.tag(...args,.52,.5)
 assert.equal(tag.target,'Lynx')
 return shots.launch(ray,delay,{...tag,shot:time})
}
function arrive(shot,late=0){
 clock=shot.due+late;frame++;shots.flush()
}
try{
 worker.emit();await tracker.loaded;tracker.play(['Echo','Lynx'])
 time+=1000;fire()
 const one=launch()
 shots.move(.02,0)
 clock+=delay-1;shots.flush()
 assert.equal(confirms,0)
 arrive(one)
 clock+=95
 assert.equal(confirms,0)
 worker.emit(group(51))
 assert.deepEqual(room.players.map(p=>p.hp),[350,350,310])
 impact(one.data.shot,95,false)
 for(const result of [group(56),person('Echo',52),{status:'conflict'},{status:'search'},
  {...person('Echo',52),others:[person('Lynx',52)]}]){
  arrive(launch());worker.emit(result)
  assert.equal(confirms,1,'movement, switched seat, overlap or cover')
 }
 const frozen=launch(),seq=worker.job.seq
 clock=frozen.due;shots.flush()
 assert.equal(worker.job.seq,seq)
 const late=launch();arrive(late,impactWindow+1)
 assert.ok(worker.job.time<late.due)
 arrive(launch());clock+=handMaxAge+1;worker.emit(group())
 arrive(launch());tracker.clear();worker.emit(group())
 assert.equal(confirms,1,'late worker or cancelled shot')
 for(const lost of [true,false]){
  const shot=launch()
  clock+=51;frame++;tracker.sample(...args)
  arrive(shot);clock+=60;frame++
  worker.emit(lost?{status:'conflict'}:group())
  assert.equal(worker.job.time,shot.due,'preserve arrival frame during inference')
  worker.emit(group())
  assert.equal(confirms,lost?1:2,'lost identity cannot be restored for this shot')
 }

 for(const [hidden,clear,id] of [[.52,.49,'Echo'],[.49,.52,'Lynx']]){
  launch()
  clock+=handFreshAge+1;coveredX=hidden
  assert.equal(tracker.tag(...args,hidden,.5),null,'stale palm lost its surrounding patch')
  assert.equal(tracker.tag(...args,clear,.5)?.target,id)
  coveredX=undefined
  shots.clear()
 }

 // Feed synthetic landmarks through the worker's real hand association and
 // mask code. Echo is centered. Shoot Lynx off center, then switch to Echo.
 const scene=handScene()
 tracker.play(room.players[0].links)
 function detect(stage,reverse=false){
  const {w,h}=worker.job
  const image={...worker.job,rgba:new Uint8ClampedArray(w*h*4).fill(135),compact:true}
  const views=['Echo','Lynx'].map((id,i)=>{
   const x=w/2+i*72,y=h/2
   const points=[{x,y:y+24}]
   for(const offset of [-24,-16,0,12,20]){
    for(let k=0;k<4;k++)points.push({x:x+offset,y:y-16-k*9})
   }
   return observeHand(image,points,{categoryName:handSigns(id)[stage],score:.9},'Right')
  })
  worker.emit(scene(image,reverse?views.reverse():views))
 }
 for(const stage of [0,0,0,1,1,1]){
  clock+=100;frame++;tracker.sample(...args);detect(stage)
 }
 const expected=room.players.map(p=>p.hp)
 for(const [seat,x] of [[2,.5+72/640],[1,.5]]){
  const launch=tracker.tag(...args,x,.5)
  assert.equal(launch?.target,room.players[seat].id)
  time+=1000
  const shot=time
  act('a','fire',{target:launch.target,age:launch.age,band:1})
  clock+=delay;frame++;time+=delay
  act('a','impact',{target:room.players[3-seat].id,shot,age:0},false)
  tracker.impact(...args,x,.5,clock,launch,age=>act('a','impact',{target:launch.target,shot,age}))
  detect(null,seat===2)
  expected[seat]-=weapons.r7.damage
  for(const key of ['a','b','c']){
   const snapshot=viewFor(room,key)
   assert.equal(snapshot.players[0].impact.target,launch.target)
   assert.deepEqual(snapshot.players.map(p=>p.hp),expected)
  }
 }
}finally{
 tracker.stop();globalThis.performance=saved
 delete globalThis.document;delete globalThis.Worker
}
console.log('Projected collision, three seats, motion, ambiguity, cover, stale frames and delayed inference OK')
