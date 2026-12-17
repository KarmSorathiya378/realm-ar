import assert from 'node:assert/strict'
import * as L from '../src/logic.js'
for(const mode of ['duel','royale']){
 let s=L.setup([])
 const play=(id,op,t,extra={},ok=true)=>{
  const a={op,t,...extra},before=JSON.stringify(s)
  assert.equal(L.validateAction(s,id,a).ok,ok,op)
  if(ok){const next=L.applyAction(s,id,a);assert.equal(JSON.stringify(s),before);s=next}
 }
 play('a','create',1,{mode});play('b','join',2)
 play('c','join',3,{},false);play('a','start',4,{},false)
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
