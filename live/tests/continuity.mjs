import assert from 'node:assert/strict'
import {followPlayer,followWindow,followAge} from '../public/continuity.js'
import {onPart} from '../public/visible.js'

const w=160,h=90,face={x:.47,y:.22,w:.11,h:.21}
function frame({move=0,hand=false,cover=false,other=false,flat=false,hole=false,seed=4}={}){
 const image=new Uint8Array(w*h).fill(107),mask=new Float32Array(w*h)
 let sample=seed
 for(let y=11;y<79;y++)for(let x=47;x<132;x++){
  sample=(Math.imul(sample,1664525)+1013904223)>>>0
  const arm=y>=39&&y<59&&x>=86
  const core=y<30?x>=66&&x<84:x>=58&&x<93
  if(cover||!(hand?arm&&x>=103:arm||core))continue
  if(hole&&x>=106&&x<=113&&y>=44&&y<=50)continue
  const i=y*w+x+move
  image[i]=flat?107:42+(sample>>>25)
  mask[i]=1
 }
 if(other)for(let y=15;y<62;y++)mask.fill(1,y*w+5,y*w+30)
 return {mask,image}
}
function start(n=2){
 const follow=followPlayer(w,h)
 let t=0
 const check=(args={},overrides={})=>follow.observe({version:3,time:t+=120,faces:0,...frame(args),...overrides})
 for(let i=0;i<n;i++)check({},{target:'Echo',face,faces:1})
 return check
}
assert.ok(!start(0)({hand:true}).matched)
assert.ok(!start(1)({}).matched)
const verify=start()
let p=verify({move:4})
assert.equal(p.target,'Echo')
assert.equal(p.follow,true)
assert.equal(p.validFor,followAge)
assert.ok(p.anchor&&!p.head)
const arm=verify({hand:true,move:9,hole:true})
assert.equal(arm.target,'Echo')
assert.ok(arm.x>.68&&arm.mask.reduce((a,b)=>a+b,0)>85)
assert.ok(!onPart(arm,.47,.4))
assert.ok(!onPart(arm,119/w,47/h))
assert.ok(!verify({cover:true}).matched)
assert.ok(!verify({hand:true}).matched)
for(const [data,params] of [
 [{flat:true},{}],[{seed:19},{}],[{other:true},{}],[{cover:true},{}],
 [{},{version:4}],[{},{time:1250}],[{},{faces:1}],[{},{faces:2}],
 [{},{mask:null}],[{},{target:'Nova',faces:1,face}]
]){
 const observe=start()
 assert.ok(!observe(data,params).matched)
 assert.ok(!observe({}).matched)
}
const expired=start()
for(let dt=120;dt<followWindow;dt+=120)assert.equal(expired().target,'Echo')
assert.ok(!expired().matched)
const handFollow=followPlayer(w,h)
for(const time of [0,120]){
 handFollow.observe({...frame(),target:'Nova',version:1,time,hand:true,face,faces:1})
}
assert.equal(handFollow.observe({...frame({move:1}),version:1,time:230,hand:true,faces:0}).target,'Nova')
assert.ok(!handFollow.observe({...frame(),version:1,time:345,hand:true,faces:0,mask:new Float32Array(w*h)}).matched)
const isolated=start()
const absent={mask:new Float32Array(w*h)}
assert.equal(isolated({hand:true},absent).target,'Echo')
for(let k=0;k<9;k++)p=isolated({hand:true},absent)
assert.ok(!p.matched)
console.log('Partial tracking follows visible body and hand detail, rejects swaps, cover, gaps, resets and expired tracks')
