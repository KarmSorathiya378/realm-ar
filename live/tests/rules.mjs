import assert from 'node:assert/strict'
import * as L from '../src/logic.js'
for(const mode of ['duel','tags','royale']){
 let s=L.setup([])
 const play=(id,op,t,extra={},ok=true)=>{
  const a={op,t,...extra},before=JSON.stringify(s)
  assert.equal(L.validateAction(s,id,a).ok,ok,op)
  if(ok){const next=L.applyAction(s,id,a);assert.equal(JSON.stringify(s),before);s=next}
 }
 play('a','create',1,{mode});play('b','join',2)
 play('a','start',4,{},false)
 play('a','ready',5);play('b','ready',6)
 play('b','start',7,{},false);play('a','start',8)
 play('b','shield',3450,{seq:1})
 play('a','fire',3500,{target:'Echo',seq:1})
 assert.equal(s.players[1].hp,100)
 play('a','fire',3520,{target:'Echo',seq:2},false)
 for(let i=2;i<=6;i++)play('a','fire',6000+i*200,{target:'Echo',seq:i})
 assert.equal(s.players[0].score,1)
 assert.equal(L.isGameOver(s).over,mode==='royale')
 play('a','tick',11000)
 if(!s.done)assert.equal(s.players[1].hp,100)
 console.log(mode,'OK')
}
{
 let s=L.setup(['a','b'])
 function play(key,op,t,extra={}){
  const a={op,t,...extra}
  assert.ok(L.validateAction(s,key,a).ok)
  s=L.applyAction(s,key,a)
 }
 play('a','ready',1);play('b','ready',2);play('a','start',10)
 play('a','step',3400,{seq:1,target:1})
 play('a','step',4400,{seq:2,target:0})
 assert.equal(L.viewFor(s,'b').players[0].x,.4)
 assert.equal(L.validateAction(s,'a',{op:'step',target:2,seq:3,t:4700}).ok,false)
 console.log('Server-side movement limits OK')
}
