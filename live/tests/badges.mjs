import assert from 'node:assert/strict'
import aruco from 'js-aruco2'
import {badgeDictionary,badgeIds,badgeMaxAge,onBadge,stationId,stationAge} from '../public/badge.js'
import {badgeProtocol,protocol} from '../public/rules.js'
import {detectBadge} from '../public/badge-worker.js'
import {setup,validateAction,applyAction} from '../src/logic.js'

const w=576,h=288
const dictionary=new aruco.AR.Dictionary(badgeDictionary)
const frame=()=>new Uint8ClampedArray(w*h*4).fill(220)
function print(rgba,seat,left=264,top=120,cell=6){
 const bits=dictionary.codeList[seat==='station'?stationId:badgeIds[seat]]
 for(let y=0;y<cell*8;y++)for(let x=0;x<cell*8;x++){
  const row=Math.floor(y/cell),column=Math.floor(x/cell)
  const white=row>0&&row<7&&column>0&&column<7&&bits[(row-1)*6+column-1]==='1'
  const offset=((top+y)*w+left+x)*4
  rgba.fill(white?235:10,offset,offset+3);rgba[offset+3]=255
 }
 return rgba
}
const check=(rgba,params)=>detectBadge({rgba,w,h,...params})
const reference={Nova:true}
for(const seat of Object.keys(badgeIds)){
 const image=print(frame(),seat)
 assert.equal(check(image,{badgeTarget:seat}).target,seat)
 assert.equal(check(image,{reference}).target,seat==='Nova'?seat:undefined)
}
assert.equal(check(frame(),{reference}).status,'search')
const covered=print(frame(),'Nova')
for(let y=120;y<152;y++)covered.fill(150,(y*w+264)*4,(y*w+312)*4)
assert.equal(check(covered,{reference}).target,undefined)
assert.equal(check(print(print(frame(),'Nova'),'Nova',380,120),{reference}).status,'multiple')
assert.equal(check(print(frame(),'Nova',270,130,2),{reference}).target,undefined)
const tilted=[{x:.4,y:.5},{x:.5,y:.4},{x:.6,y:.5},{x:.5,y:.6}]
assert.equal(onBadge(tilted,.5,.5),true)
assert.equal(onBadge(tilted,.59,.59),false)

const supply=print(frame(),'station')
assert.ok(check(supply,{station:true}).station)
assert.equal(check(supply,{reference}).status,'search')
assert.equal(check(print(frame(),'Nova'),{station:true}).status,'search')
assert.equal(check(print(supply,'station',365,106),{station:true}).status,'multiple')

let room=setup([]),t=0
function act(key,op,extra={},valid=true){
 const action={op,band:1,t:t+=140,seq:t,roster:room.roster,round:room.start,...extra}
 assert.equal(validateAction(room,key,action).ok,valid,op)
 if(valid)room=applyAction(room,key,action)
}
act('first','create',{tracking:'badges',station:true})
act('second','join')
act('first','ready',{matching:protocol},false)
for(const id of ['first','second'])act(id,'ready',{matching:badgeProtocol})
act('first','link')
act('second','cue',{target:'Nova',step:1},false)
act('second','pair',{target:'Nova'})
act('first','pair',{target:'Echo'})
act('first','start')
t=room.start
act('first','fire',{target:'Echo',age:badgeMaxAge+1},false)
act('first','fire',{target:'Nova',age:90},false)
act('first','fire',{target:'Echo',age:90})
assert.equal(room.players[1].hp,350)
act('first','impact',{shot:t,target:'Echo',age:75})
assert.equal(room.players[1].hp,330)
console.log('Six badge IDs, occlusion, wrong and duplicate badges, hit bounds and badge room validation OK')

act('second','fire')
for(const key of ['first','second'])act(key,'reload')
t+=2200
act('first','collect',{},false)
act('first','collect',{age:stationAge+1},false)
act('first','collect',{age:64})
act('second','collect',{age:60},false)
assert.deepEqual(room.players.map(q=>q.spares),[2,1])
t=room.restockAt
act('second','collect',{age:55})
assert.equal(room.players[1].spares,2)
console.log('Shared station, distinct player badges, expiry and first claim OK')
