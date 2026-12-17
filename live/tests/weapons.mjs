import assert from 'node:assert/strict'
import {weapons,trigger,recoil,profile} from '../public/weapons.js'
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
 cmd('1','ready',3,{matching:'guided-v2'});cmd('2','ready',4,{matching:'guided-v2'})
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
