import assert from 'node:assert/strict'
import {combatMotion,damageCounter} from '../public/combat.js'
import {weapons,trigger,recoil,profile,pulse,fullHealth} from '../public/weapons.js'
import {range} from '../public/range.js'
import {setup,applyAction,validateAction} from '../src/logic.js'

function timer(emit){
 let t=1000,due=null,callback=null
 const fire=trigger(emit,()=>t,(fn,delay)=>{callback=fn;due=t+delay},()=>{due=null})
 return {...fire,advance(until,stall=false){
  if(stall)t=until
  while(due!==null&&due<=until){
   t=Math.max(t,due);due=null;callback()
  }
  t=until
 }}
}
function match(weapon){
 let state=setup([])
 function cmd(id,op,t,extra={},ok=true){
  const action={op,t,roster:state.roster,round:state.start,...extra}
  assert.equal(validateAction(state,id,action).ok,ok,op+' at '+t)
  if(ok)state=applyAction(state,id,action)
  return state.players[0]
 }
 cmd('1','create',1,{weapon})
 cmd('2','join',2)
 cmd('1','ready',3,{matching:'guided-v4'});cmd('2','ready',4,{matching:'guided-v4'})
 cmd('1','link',4)
 cmd('2','pair',4,{target:'Nova'});cmd('1','pair',4,{target:'Echo'})
 cmd('1','start',5)
 return cmd
}

for(const gun of Object.values(weapons)){
 const {interval,capacity}=gun
 let r=range(1000,()=>.5,gun.id)
 const shots=[]
 const input=timer(t=>{shots.push(t);return !!r.fire(t)})
 input.press(interval,true)
 const last=1000+(capacity-1)*interval
 input.advance(last)
 assert.equal(r.state.ammo,0)
 assert.equal(r.state.shots,capacity)
 assert.equal(r.state.reload,last+gun.empty)
 assert.equal(shots.length,capacity)
 for(let i=1;i<shots.length;i++)assert.equal(shots[i]-shots[i-1],interval)
 input.release();input.advance(last+gun.empty+90)
 assert.equal(shots.length,capacity)
 r.tick(last+gun.empty)
 assert.equal(r.state.ammo,capacity)
 assert.ok(r.fire(last+gun.empty))
 assert.ok(r.reload(last+gun.empty+2))
 assert.equal(r.state.reload,last+gun.empty+2+gun.tactical)

 const taps=[],single=timer(t=>{taps.push(t);return true})
 single.press(interval,false);single.advance(2000)
 assert.deepEqual(taps,[1000]);single.release()
 single.press(interval,true);single.advance(2600,true)
 assert.deepEqual(taps,[1000,2000,2600])
 single.advance(2600+interval-1);assert.equal(taps.length,3)
 single.release();single.advance(5000);assert.equal(taps.length,3)
 const motion=recoil()
 assert.ok(Object.values(motion.sample(1500,0)).every(Number.isFinite))
 for(let t=1600;t<2470;t+=interval)motion.tap(t,gun)
 const hip=motion.sample(2470,0),ads=motion.sample(2470,1)
 assert.ok(hip.y<0&&Math.abs(ads.y)<Math.abs(hip.y))
 assert.ok(Math.abs(motion.sample(3600,0).y)<.00001)
 motion.clear();assert.equal(motion.sample(3610,0).kick,0)
 const cmd=match(gun.id)
 let p=cmd('1','fire',4000,{seq:1})
 assert.equal(p.weapon,gun.id)
 cmd('1','fire',4010,{seq:2},false)
 for(let i=1;i<capacity;i++){
  const offset=[-7,4,0,-11,8][i%5]
  p=cmd('1','fire',4000+i*interval+offset,{seq:i+1})
 }
 assert.equal(p.ammo,0)
 const end=p.reload
 cmd('1','fire',end-1,{seq:31},false)
 p=cmd('1','fire',end,{seq:31})
 assert.equal(p.ammo,capacity-1)
 cmd('1','fire',end+interval,{seq:31},false)
 p=cmd('1','reload',end+interval,{seq:32})
 assert.equal(p.reload,end+interval+gun.tactical)
 console.log(gun.name,capacity+' rounds',last-1000+' ms first to last, trigger, reload, pose offset and server timing OK')
}
assert.equal(profile('unknown').id,'r7')

assert.equal(fullHealth,350)
const pistol=match('p17')
let p=pistol('1','fire',4000,{seq:1,target:'Echo',band:0,age:80})
assert.equal(p.impact,null)
p=pistol('1','impact',4056,{seq:1,shot:1,target:'Echo',age:90})
assert.equal(p.ammo,16)
assert.deepEqual(p.impact,{seq:1,shot:1,target:'Echo',damage:23,t:4056})
const total=damageCounter()
assert.ok(total.record(p.impact,4060))
assert.ok(!total.record(p.impact,4061))
p=pistol('1','fire',4225,{seq:2,target:'Echo',band:0,age:80})
p=pistol('1','impact',4281,{seq:2,shot:2,target:'Echo',age:90})
total.record(p.impact,4300)
assert.equal(total.read(4300).amount,46)
assert.equal(total.read(5031),null)
assert.equal(total.record({...p.impact,seq:3,target:'Blaze'},4330),true)
assert.equal(total.read(4330).amount,23)
assert.equal(total.read(4330).target,'Blaze')
pistol('1','collect',4400,{seq:3},false)
pistol('1','throw',4600,{seq:3})
pistol('1','throw',4800,{seq:4},false)
pistol('1','fire',4900,{seq:4},false)
pistol('1','reload',4940,{seq:4},false)
pistol('1','burst',5000,{seq:4,target:'Echo',age:60},false)
pistol('1','burst',6550,{seq:4,target:'Echo',age:490},false)
p=pistol('1','burst',6550,{seq:4,target:'Echo',age:60})
assert.equal(p.impact.damage,pulse.damage)
assert.equal(p.ammo,15)
pistol('1','burst',6600,{seq:5,target:'Echo',age:80},false)
p=pistol('1','reload',6700,{seq:5})
assert.equal(p.spares,1)
p=pistol('1','collect',8780,{seq:6})
assert.equal(p.spares,2)
pistol('1','collect',8790,{seq:7},false)
pistol('1','throw',19600,{seq:7})
pistol('2','shield',20000,{seq:1})
p=pistol('1','burst',21550,{seq:8,target:'Echo',age:80})
assert.equal(p.impact.shot,4)
assert.equal(p.blastAt,0)
const solo=range(1000,()=>.5,'p17')
let now=1000
for(let mag=0;mag<3;mag++){
 for(let i=0;i<17;i++){assert.ok(solo.fire(now));now+=225}
 now+=2150;solo.tick(now)
}
assert.equal(solo.state.spares,0)
assert.equal(solo.state.ammo,0)
assert.equal(solo.fire(now),null)
assert.equal(solo.pickup(now),true)
assert.equal(solo.pickup(now),false)
assert.equal(solo.state.spares,0)
now+=2140;solo.tick(now)
assert.equal(solo.state.ammo,17)
assert.ok(solo.launch(now))
assert.equal(solo.fire(now),null)
solo.shift(4000);now+=4000
assert.ok(solo.fire(now+pulse.fuse,{x:0,y:0},false,true))
assert.equal(solo.fire(now+pulse.fuse,{x:0,y:0},false,true),null)
assert.equal(solo.state.ammo,17)
const move=combatMotion()
const drop=move.supply(true,1500)
move.move(drop.x,drop.y)
assert.equal(move.supply(true,1600).hold,0)
assert.equal(move.supply(true,1980).hold,1)
move.claim(1980)
assert.equal(move.supply(true,2100),null)
assert.equal(move.travel(3000,3000,pulse.fuse).age,0)
move.move(.21,-.12)
assert.equal(move.travel(4000,3000,pulse.fuse).x,-.21)
move.spend()
assert.equal(move.travel(4980,3000,pulse.fuse).spent,true)
console.log('P17 hit totals, pulse delay, occlusion timing, stock limits, camera motion and restocking OK')
