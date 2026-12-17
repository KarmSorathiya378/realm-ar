import assert from 'node:assert/strict'
import * as L from '../src/logic.js'
for(const mode of ['duel','royale']){
 let s=L.setup([])
 const play=(id,op,t,extra={},ok=true)=>{
  const a={op,t,roster:s.roster,round:s.start,age:60,...extra},before=JSON.stringify(s)
  assert.equal(L.validateAction(s,id,a).ok,ok,op)
  if(ok){const next=L.applyAction(s,id,a);assert.equal(JSON.stringify(s),before);s=next}
 }
 play('a','create',1,{mode});play('b','join',2)
 play('c','join',3,{},false);play('a','start',4,{},false)
 play('a','ready',4,{},false)
 play('a','ready',5,{matching:'local-face-v1'});play('b','ready',6,{matching:'local-face-v1'})
 play('a','start',6,{},false)
 play('a','pair',6,{target:'Nova'},false)
 play('a','pair',6,{target:'Echo',roster:0},false)
 play('a','pair',6,{target:'Echo'})
 play('a','start',6,{},false)
 play('b','pair',7,{target:'Nova'})
 play('b','unpair',7,{target:'Nova'})
 play('a','start',7,{},false)
 play('b','pair',7,{target:'Nova'})
 play('b','start',7,{},false);play('a','start',8)
 play('a','unpair',9,{target:'Echo'},false)
 for(const bad of [{age:-1},{age:null},{age:undefined},{age:481},{roster:0},{round:0},{target:'Nova'}]){
  play('a','fire',3400,{target:'Echo',seq:1,...bad},false)
 }
 play('b','shield',3450,{seq:1})
 play('a','fire',3500,{target:'Echo',seq:1})
 assert.equal(s.players[1].hp,100)
 play('a','fire',3520,{target:'Echo',seq:2},false)
 for(let i=2;i<=6;i++)play('a','fire',6000+i*200,{target:'Echo',seq:i})
 assert.equal(s.players[0].score,1)
 assert.equal(L.isGameOver(s).over,mode==='royale')
 play('a','tick',11000)
 if(!s.done)assert.equal(s.players[1].hp,100)
 play('a','tick',95000)
 const old=s.roster
 play('a','reset',95001)
 assert.ok(!s.players.some(p=>p.paired))
 play('a','pair',95002,{target:'Echo',roster:old},false)
 play('a','pair',95003,{target:'Echo'})
 play('b','leave',95004)
 play('c','join',95005)
 assert.ok(!s.players.some(p=>p.paired))
 console.log(mode,'OK')
}
