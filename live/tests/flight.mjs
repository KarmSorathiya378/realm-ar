import assert from 'node:assert/strict'
import {cellFor,lifetime,locationWatch,separated,validCell} from '../public/proximity.js'
import {flights,flightTime,visualBand} from '../public/flight.js'
import {weapons} from '../public/weapons.js'
import {range} from '../public/range.js'
import {setup,applyAction,validateAction,viewFor} from '../src/logic.js'

let t=10000
const pos=(longitude,accuracy=4,age=0)=>({coords:{latitude:0,longitude,accuracy},timestamp:t-age})
const fix=(longitude)=>({...cellFor(pos(longitude),t),at:t})
const a=fix(0),b=fix(.00004),far=fix(.003)
assert.ok(validCell(a))
assert.equal(cellFor(pos(0,45),t),null)
assert.equal(cellFor(pos(0,4,lifetime),t),null)
assert.equal(cellFor(pos(NaN),t),null)
assert.ok(!validCell({...a,cell:[0,0,0]}))
assert.ok(!validCell({...a,age:-1}))
assert.ok(!separated(a,b,t))
assert.ok(!separated(a,null,t))
assert.ok(separated(a,far,t))
assert.ok(!separated(a,far,t+lifetime))
assert.ok(!separated(fix(-179.99999),fix(179.99999),t))
let ok,fail,opened=0,cleared=0
const packets=[],messages=[]
const watch=locationWatch(v=>packets.push(v),v=>messages.push(v),{
 watchPosition(good,bad){ok=good;fail=bad;return opened++},clearWatch(){cleared++}
},()=>t)
watch.start();watch.start();assert.equal(opened,1)
ok(pos(0));ok(pos(0))
assert.deepEqual(packets,[cellFor(pos(0),t)])
watch.stop();ok(pos(1))
assert.equal(cleared,1)
assert.deepEqual(packets.slice(1),[null])
watch.start();ok(pos(0,44));fail({code:1});watch.start()
assert.equal(opened,2);assert.equal(cleared,2)
assert.match(messages.at(-1),/blocked/)
watch.reset();watch.start();ok(pos(0));fail({code:3})
assert.equal(packets.at(-1),null)
console.log('Location opt-in watch, rate cap, stale callbacks, denial, weak signals, expiry and uncertainty OK')

assert.deepEqual([.32,.17,.07,undefined].map(visualBand),[0,1,2,1])
for(const gun of Object.values(weapons)){
 assert.ok(flightTime(gun,0)<flightTime(gun,1)&&flightTime(gun,1)<flightTime(gun,2))
 assert.equal(flightTime(gun,-1),null)
}
const events=[],queue=new Map()
let key=0
const rays=flights(s=>events.push(s),()=>t,fn=>{queue.set(++key,fn);return key},id=>queue.delete(id))
rays.launch({x:.25,y:0},120,1);t+=67
rays.move(.125,.125);rays.launch({x:0,y:0},50,2)
t+=50;queue.get(2)();queue.get(2)()
t+=3;rays.flush();assert.ok(!queue.has(1))
assert.deepEqual(events.map(e=>[e.data,e.x,e.y]),[[2,0,0],[1,.125,-.125]])
rays.launch({x:0,y:0},100,3);rays.clear();assert.ok(!queue.has(3))
rays.launch({x:0,y:0},100,4);t+=600;queue.get(4)();assert.equal(events.length,2)
const drill=range(t,()=>.5)
assert.ok(drill.spend(t));assert.equal(drill.state.hits,0)
assert.equal(drill.resolve(t+90,{x:0,y:0},false,0).points,150)
assert.equal(drill.resolve(t+95,{x:0,y:0},false,0).points,0)
assert.equal(drill.state.shots,1);assert.equal(drill.state.hits,1)
console.log('Travel bands, overlapping shots, projection, cancellation, suspended timers and moving plate OK')

let r=setup(['a','b','c'])
r.start=1000;r.end=90000;r.tracking='face'
for(const p of r.players){
 p.paired=true;p.links=r.players.filter(v=>v!==p).map(v=>v.id)
 p.weapon='v9'
}
function action(key,op,time,extra,valid=true){
 const m={op,t:time,round:1000,roster:0,age:20,seq:1,...extra}
 assert.equal(validateAction(r,key,m).ok,valid,JSON.stringify(m))
 if(valid)r=applyAction(r,key,m)
}
const hp=()=>r.players[1].hp
const fire=(time,seq,band)=>action('a','fire',time,{seq,band,target:'Echo'})
const impact=(time,shot,extra={},valid=true)=>action('a','impact',time,{shot,target:'Echo',...extra},valid)
action('a','fire',1000,{target:'Echo'},false)
fire(1000,1,2);assert.equal(hp(),350)
assert.equal(r.players[0].ammo,29)
assert.ok(!('pending' in viewFor(r,'b').players[0]))
fire(1067,2,0)
impact(1116,2,{},false)
impact(1117,2,{target:'Lynx'},false)
impact(1117,2,{age:900},false)
impact(1117,2,{round:99},false)
impact(1117,2);assert.equal(hp(),335)
impact(1120,2,{},false)
impact(1124,1);assert.equal(hp(),320)
assert.equal(r.players[0].impact.seq,2)
fire(1200,3,1);action('b','shield',1240,{})
impact(1282,3);assert.equal(hp(),320)
assert.equal(r.players[0].blocked,3)
fire(4000,4,1);impact(4082,4,{outside:true});assert.equal(hp(),320)
fire(4100,5,1);impact(4900,5,{},false)
assert.equal(hp(),320)
fire(5000,6,1)
r.players[1].hp=4
action('c','fire',5001,{band:0,target:'Echo'})
action('c','impact',5051,{shot:1,target:'Echo'})
impact(5082,6,{},false)
assert.equal(r.players[2].score,1);assert.equal(r.players[0].score,0)
assert.equal(hp(),0)
console.log('Launch cost, early and stale arrivals, switched seats, replay, shield, proximity veto and death OK')
