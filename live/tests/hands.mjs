import assert from 'node:assert/strict'
import {handTracks,handMask,handScene,observeHand} from '../public/hands.js'
import {handSigns,handCue,handMaxAge,seats,handProtocol,protocol} from '../public/rules.js'
import {onPart} from '../public/visible.js'
import {playerAt} from '../public/tracker.js'
import {applyAction,setup,validateAction} from '../src/logic.js'

const sample=Array.from({length:49},(_,i)=>120+(i*21%50))
const view=(sign,x=160,extra={})=>({x,y:85,span:44,rgb:[116,98,45],patch:sample,side:'Right',sign,...extra})
const frame=(...signs)=>signs.map((s,i)=>view(s,90+140*i))
function camera(ids=seats){
 const track=handTracks()
 let clock=0
 const step=(views,ms=100,version=1)=>track(views,clock+=ms,version,ids)
 step.hold=(...signs)=>{
  step(frame(...signs));step(frame(...signs))
  return step(frame(...signs))
 }
 step.pair=(...ids)=>{
  const both=ids.map(handSigns)
  step.hold(...both.map(q=>q[0]))
  return step.hold(...both.map(q=>q[1]))
 }
 return step
}
assert.equal(new Set(seats.map(handCue)).size,6)
for(const id of seats){
 const c=camera()
 assert.equal(c.pair(id).linked[0].target,id)
 assert.equal(c([view(null,98)]).linked[0].target,id)
 assert.equal(c([]).linked.length,0)
 assert.equal(c([view(null,103)],600).linked[0].target,id)
 assert.equal(c([view(null,103)],100,2).linked.length,0)
}
const [first,second]=handSigns('Nova')
const arm=camera()
assert.equal(arm.hold(second).linked.length,0)
assert.equal(arm.hold(second).linked.length,0)
const unknown=camera(['Lynx'])
assert.equal(unknown.pair('Nova').linked.length,0)
const brief=camera()
brief(frame(first));assert.equal(brief.hold(second).linked.length,0)
const twice=camera()
assert.equal(twice.pair('Nova','Nova').status,'conflict')
assert.equal(twice(frame(null,null)).linked.length,0)
const crossing=camera()
assert.deepEqual(crossing.pair('Echo','Lynx').linked.map(t=>t.target),['Echo','Lynx'])
assert.equal(crossing([view(null,105),view(null,119)]).status,'conflict')
assert.equal(crossing([view(null,105)]).linked.length,0)
for(const [p,ms] of [
 [view(null,90),1450],[view(null,90,{patch:[...sample].reverse()}),300],
 [view(null,90,{side:'Left'}),170],[view(null,270),100],[view(null,90,{rgb:[88,76,155]}),125]
]){
 const c=camera()
 c.pair('Nova');c([])
 assert.equal(c([p],ms).linked.length,0)
}
const w=320,h=180,rgba=new Uint8ClampedArray(w*h*4).fill(135)
const points=[{x:160,y:103}]
for(const [x,y] of [[134,82],[145,64],[173,64],[179,73],[184,82]]){
 for(let k=0;k<4;k++)points.push({x,y:y-10*k})
}
const input={w,h,rgba}
const observation=observeHand(input,points,{categoryName:first,score:.83},'Right')
assert.equal(observation.sign,first)
assert.equal(observeHand(input,points,{categoryName:first,score:.25}).sign,null)
assert.ok(!observeHand(input,points.slice(1)))
const pose=handMask(input,observation,'Echo')
assert.ok(onPart(pose,160/w,85/h))
assert.ok(onPart(pose,145/w,44/h))
assert.ok(!onPart(pose,161/w,44/h)) // Gap between two fingers
assert.ok(!onPart(pose,.2,.5))
const body=new Float32Array(w*h)
for(let y=27;y<177;y++)body.fill(1,y*w+142,y*w+187)
const attached=handMask(input,observation,'Echo',body)
assert.ok(attached.body&&onPart(attached,.5,162/h))
assert.ok(!onPart(attached,161/w,44/h))
for(let y=80;y<165;y++)body.fill(1,y*w+33,y*w+70)
const detached=handMask(input,observation,'Echo',body)
assert.ok(!detached.body&&!onPart(detached,.5,162/h)&&!onPart(detached,50/w,110/h))

let r=setup([]),t=1
function act(key,op,extra={},ok=true){
 const a={t:t+=145,op,roster:r.roster,round:r.start,seq:t,band:1,...extra}
 assert.equal(validateAction(r,key,a).ok,ok,op)
 if(ok)r=applyAction(r,key,a)
}
act('a','create',{tracking:'hands',teams:true})
act('b','join');act('c','join')
act('a','ready',{matching:protocol},false)
act('a','ready',{matching:handProtocol})
act('a','start',{},false)
for(const p of ['b','c'])act(p,'ready',{matching:handProtocol})
act('a','link',{},false)
act('b','start',{},false)
act('a','start',{roster:-1},false)
act('a','start')
assert.ok(!r.linking&&r.players.every(p=>p.links.length===2&&p.paired))
t=r.start
act('a','fire',{target:'Lynx',age:90},false)
act('a','fire',{target:'Echo',age:handMaxAge+1},false)
act('a','fire',{target:'Echo',age:100})
const shot=t
act('a','impact',{target:'Echo',age:handMaxAge+1,shot},false)
act('a','impact',{target:'Echo',age:80,shot})
assert.equal(r.players[1].hp,330)
// Three linked hands keep their seats when detection order changes or a hand drops out.
const trio=camera()
assert.deepEqual(trio.pair('Echo','Lynx','Nova').linked.map(t=>t.target),['Echo','Lynx','Nova'])
assert.deepEqual(trio([view(null,370),view(null,90),view(null,230)]).linked.map(t=>t.target),['Nova','Echo','Lynx'])
assert.deepEqual(trio([view(null,90),view(null,370)]).linked.map(t=>t.target),['Echo','Nova'])
assert.deepEqual(trio([view(null,230),view(null,370),view(null,90)]).linked.map(t=>t.target),['Lynx','Nova','Echo'])
// Each approaching hand must still be within reach of its OWN prior track.
const overlap=trio([view(null,137),view(null,183),view(null,370)])
assert.equal(overlap.status,'conflict')
assert.deepEqual(overlap.linked.map(t=>t.target),['Nova'])
assert.deepEqual(trio(frame(null,null,null)).linked.map(t=>t.target),['Nova'])

// Hands can pass between scans without a frame where the palms overlap.
// Position alone says the two stayed put, but their textures switched sides.
const otherPatch=[...sample].reverse()
for(const reverse of [false,true]){
 const c=camera()
 const scan=(x,y,sign=null)=>{
  const views=[view(handSigns('Echo')[sign],x),view(handSigns('Lynx')[sign],y,{patch:otherPatch}),
   view(handSigns('Nova')[sign],370)]
  return c(reverse?views.reverse():views)
 }
 for(const sign of [0,0,0,1,1,1])scan(90,230,sign)
 assert.equal(scan(129,191).linked.length,3)
 const crossed=scan(192,128)
 assert.equal(crossed.status,'conflict')
 assert.deepEqual(crossed.linked.map(t=>t.target),['Nova'])
 assert.deepEqual(scan(200,120).linked.map(t=>t.target),['Nova'])
}

// Exercise the worker's actual mask output, including a conflict away from
// the shot, an unlinked finger over the palm and a temporary detector loss.
const scene=handScene(),reference={Echo:true,Lynx:true,Axel:true}
const shifted=(x,id,stage)=>observeHand(input,points.map(p=>({...p,x:p.x+x-160})),
 {categoryName:handSigns(id)?.[stage],score:.9},'Right')
let stamp=0
const foreground=()=>({mask:body,image:new Uint8Array(w*h),mw:w,mh:h})
const see=views=>scene({...input,version:1,reference,time:stamp+=100},views,foreground)
let seen
for(const stage of [0,0,0,1,1,1])seen=see([shifted(50,'Echo',stage),shifted(130,'Lynx',stage),shifted(245,'Axel',stage)])
for(const [x,id] of [[50,'Echo'],[130,'Lynx'],[245,'Axel']])assert.equal(playerAt(seen,x/w,85/h)?.target,id)
seen=see([shifted(245),shifted(106),shifted(74)])
assert.equal(playerAt(seen,245/w,85/h)?.target,'Axel')
assert.equal(playerAt(seen,106/w,85/h),null)
assert.equal(playerAt(seen,74/w,85/h),null)
const stranger=shifted(180)
stranger.points[8]={x:245,y:85}
seen=see([stranger,shifted(245)])
assert.equal(playerAt(seen,245/w,85/h),null)
assert.equal(playerAt(seen,245/w,95/h)?.target,'Axel')

// A single connected foreground region is insufficient immediately after
// another hand disappears. It can extend a lone hand again after 1.4 s.
body.fill(0)
for(let y=27;y<177;y++)body.fill(1,y*w+227,y*w+272)
assert.equal(see([shifted(245)]).body,false)
for(let i=0;i<14;i++)seen=see([shifted(245)])
assert.ok(seen.body&&onPart(seen,245/w,162/h))
console.log('Hands: six signals, three-hand crossings, masks, dropouts, cover, finger gaps, team and freshness checks OK')
