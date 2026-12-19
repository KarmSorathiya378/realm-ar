import assert from 'node:assert/strict'
import * as L from '../src/logic.js'
import {seats,protocol,winner,cueState} from '../public/rules.js'

function arena(mode='duel',teams=false,n=6,minutes=7){
 let room=L.setup([]),time=0
 function play(i,op,extra={},ok=true,dt=110){
  const id='p'+i
  const a={op,band:0,t:time+=dt,roster:room.roster,round:room.start,age:65,seq:(room.players.find(q=>q.key===id)?.seq||0)+1,...extra}
  const before=JSON.stringify(room)
  const result=L.validateAction(room,id,a)
  assert.equal(result.ok,ok,op+' '+id+' '+result.error)
  if(ok){
   const next=L.applyAction(room,id,a)
   assert.equal(JSON.stringify(room),before)
   room=next
   if(op==='fire'&&a.target)play(i,'impact',{shot:a.seq,target:a.target},true,42)
  }
 }
 for(const m of [-1,0,null,'4',2.5,31])play(0,'create',{minutes:m},false)
 play(0,'create',{mode,teams,minutes})
 for(let i=1;i<n;i++)play(i,'join')
 if(n===6)play(n,'join',{},false)
 play(1,'settings',{minutes:5,teams,mode},false)
 play(0,'settings',{minutes:0,teams,mode},false)
 play(0,'settings',{minutes,teams,mode})
 if(teams&&n===6){
  play(1,'team',{target:'Nova',swap:'Echo'},false)
  play(0,'team',{target:'Nova'},false)
  play(0,'team',{target:'Nova',swap:'Echo'})
  assert.equal(room.players[0].team,1)
  play(0,'team',{target:'Nova',swap:'Echo'})
 }
 play(0,'ready',{matching:'local-face-v1'},false)
 play(0,'link',{},false)
 for(let i=0;i<n;i++)play(i,'ready',{matching:protocol})
 play(1,'link',{},false)
 play(0,'link')
 play(0,'team',{target:'Echo'},false)
 play(0,'start',{},false)
 assert.equal(cueState(room).phase,'center')
 play(0,'cue',{step:1,target:'Nova'},false)
 play(1,'cue',{step:1,target:'Echo'},false)
 play(1,'cue',{step:1,target:'Nova',roster:room.roster-1},false)
 play(1,'cue',{step:3,target:'Nova'},false)
 for(let i=1;i<n;i++)play(i,'cue',{step:1,target:'Nova'})
 assert.equal(cueState(room).phase,'tilt')
 play(1,'cue',{step:1,target:'Nova'},false)
 for(let i=1;i<n;i++)play(i,'cue',{step:2,target:'Nova'})
 assert.equal(cueState(room).phase,'return')
 play(0,'pair',{target:'Nova'},false)
 play(1,'pair',{target:'Nova',roster:room.roster-1},false)
 play(1,'pair',{target:'Nova'})
 play(0,'back')
 assert.ok(room.players.every(q=>!q.links.length&&!q.paired))
 play(0,'link')
 for(let j=0;j<n;j++){
  assert.equal(room.focus,seats[j])
  assert.equal(cueState(room).ready,0)
  for(let i=0;i<n;i++)if(i!==j)play(i,'pair',{target:seats[j]})
 }
 assert.ok(room.players.every(p=>p.paired&&p.links.length===n-1))
 play(1,'start',{},false);play(0,'start')
 assert.equal(room.end-room.start,minutes*60000)
 play(0,'settings',{minutes:2,teams,mode},false)
 play(n,'join',{},false)
 play(1,'fire',{target:'Nova'},false)
 time=room.start
 return {play,get r(){return room},eliminate(i,j){for(let k=0;k<18;k++)play(i,'fire',{target:seats[j]})},
 finish(){time=room.end;play(0,'tick')}}
}
for(const mode of ['duel','royale']){
 const a=arena(mode)
 const {play}=a
 for(const bad of [{age:-1},{age:null},{age:undefined},{age:481},{roster:0},{round:0},{target:'Nova'},{target:'Ghost'}]){
  play(0,'fire',{target:'Echo',...bad},false)
 }
 play(1,'shield')
 play(0,'fire',{target:'Echo'})
 assert.equal(a.r.players[1].hp,350)
 play(0,'fire',{target:'Echo'},false,1)
 play(1,'tick',{},true,2400)
 a.eliminate(0,1)
 assert.equal(a.r.players[1].hp,0)
 assert.equal(a.r.players[1].deaths,1)
 assert.equal(a.r.players[1].by,'Nova')
 assert.equal(a.r.done,false)
 for(const op of ['shield','reload','fire'])play(1,op,{},false)
 play(1,'tick',{},true,3400)
 assert.equal(a.r.players[1].hp,mode==='royale'?0:350)
 play(2,'leave')
 play(3,'fire',{target:'Blaze'})
 assert.equal(a.r.players.find(p=>p.id==='Blaze').hp,330)
 a.finish()
 assert.equal(L.isGameOver(a.r).winner,'Nova')
 play(1,'reset',{},false)
 play(0,'reset')
 assert.ok(a.r.players.every(q=>!q.ready&&!q.paired&&q.hp===350&&q.deaths===0))
 console.log('Six-player '+mode+', clock, protected shots, deaths, leave and rematch OK')
}
const teams=arena('royale',true,6,30)
teams.play(0,'fire',{target:'Lynx'},false)
teams.eliminate(0,1);teams.eliminate(2,3)
assert.equal(teams.r.done,false)
teams.eliminate(4,5)
assert.equal(teams.r.done,true)
assert.equal(winner(teams.r),'Ember')
assert.deepEqual(teams.r.points,[3,0])
const duel=arena('royale',false,2,1)
duel.eliminate(1,0)
assert.equal(L.isGameOver(duel.r).winner,'Echo')
duel.play(1,'leave')
assert.equal(L.isGameOver(duel.r).winner,'Echo')
assert.equal(duel.r.final.length,2)
assert.ok(!('key' in duel.r.final[0]))
duel.play(0,'reset')
assert.equal(duel.r.final,null)
const hostWin=arena('royale',false,2,1)
hostWin.eliminate(0,1)
hostWin.play(0,'leave')
assert.equal(winner(hostWin.r),'Nova')
hostWin.play(1,'reset')
const tied=arena('duel',true,4)
tied.finish()
assert.equal(winner(tied.r),null)
const migrated=arena('duel',false,3)
migrated.play(0,'leave')
migrated.play(2,'fire',{target:'Echo'})
assert.equal(migrated.r.players[0].hp,330)
migrated.play(2,'leave')
assert.equal(migrated.r.done,true)
migrated.play(1,'reset')
console.log('Teams, last survivor, host migration and timeout draw OK')
