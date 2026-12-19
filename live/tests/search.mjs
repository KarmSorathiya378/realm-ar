import assert from 'node:assert/strict'
import {components,onPart} from '../public/visible.js'
import {reacquireWindow,detailWindow,mergeViews,detectionScale} from '../public/search.js'
import {identify,faceShift} from '../public/player.js'

for(const compact of [true,false]){
 const cycle=Array.from({length:5},(_,i)=>detectionScale(compact,i))
 assert.equal(new Set(cycle).size,5)
 assert.ok(cycle.every(size=>size%32===0))
 assert.equal(detectionScale(compact,5),cycle[0])
}
const mask=new Float32Array(256*144)
function rect(x,y,w,h){
 for(let j=y;j<y+h;j++)mask.fill(1,j*256+x,j*256+x+w)
}
function scan(pass=0){
 return detailWindow(components(mask,256,144,true),256,144,1152,532,pass)
}
assert.equal(scan(),null)
rect(12,19,59,123) // closer spectator
rect(117,3,19,65) // linked person above sight
const high=scan()
assert.ok(high.top===0&&Math.abs(high.x-.5)<.05)
assert.ok(scan(1).size>high.size)
mask.fill(0)
rect(228,25,23,74)
const edge=scan()
assert.equal(edge.left+edge.size,1152)
assert.ok(edge.top>=0&&edge.top+edge.size<=532)
const last={at:780,x:.98,y:.03,height:.071}
const cue=reacquireWindow(last,1400,1152,532,0)
assert.equal(cue.top,0);assert.equal(cue.left+cue.size,1152)
assert.equal(reacquireWindow(last,1400,1152,532,1),null)
assert.equal(reacquireWindow(last,1900,1152,532,0),null)
assert.equal(reacquireWindow(null,1400,1152,532,0),null)
const face=(x,d=0,pixels=46)=>({x,y:.4,w:.055,h:.13,pixels,vector:new Float32Array([d,...Array(127).fill(0)])})
const bystander=face(.14,.78),player=face(.5),book={Echo:player.vector}
const both=mergeViews([bystander],[player])
assert.equal(both.length,2)
assert.equal(identify(both,book).id,'Echo')
assert.equal(identify(mergeViews([bystander],[]),book).status,'different')
assert.equal(identify(mergeViews([face(.18)],[player]),book).status,'multiple')
assert.equal(mergeViews([player],[player,player]),null)
assert.equal(mergeViews([face(.5,.88)],[player])[0].vector[0]>.7,true)
assert.deepEqual(mergeViews([face(.5,0,16)],[player]),[player])
assert.equal(mergeViews([player],null),null)

const original=new Uint8ClampedArray(41*41*4),shifted=original.slice()
let seed=0x23411
for(let y=7;y<34;y++)for(let x=7;x<34;x++){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0
 const index=4*(41*y+x),to=index+4*(6-41*4)
 original.fill(seed>>>24,index,index+3)
 shifted.fill(seed>>>24,to,to+3)
}
assert.deepEqual(faceShift(original,shifted),{x:6,y:-4})
assert.equal(faceShift(original,original),null)
assert.equal(faceShift(original,shifted.fill(89)),null)
assert.equal(faceShift(shifted,original),null)
mask.fill(0)
rect(123,65,9,14)
const p={mask,w:256,h:144,scale:1,move:{x:12/256,y:0}}
assert.ok(!onPart(p,.5,.5)&&onPart(p,.5+12/256,.5))
console.log('Detailed search above sight and at edges, crowd checks and measured movement OK')
