import {fullHealth,profile,stock,canCollect,collect,startReload,pulse,eligible,advance} from '../public/weapons.js'
import {flightTime,networkGrace} from '../public/flight.js'
import {maxAge} from '../public/player.js'
import {seats,matchingProtocol,handMaxAge,validTime,enemies,canLink,winner} from '../public/rules.js'
import {badgeMaxAge,stationAge} from '../public/badge.js'
export const meta={game:'REALM AR',minPlayers:2,maxPlayers:seats.length}
function spawn(p){
 return {...p,...stock(),hp:fullHealth,pending:[],blocked:0,impact:null,score:0,deaths:0,ammo:profile(p.weapon).capacity,reload:0,last:0,due:0,shield:0,shieldAt:0,next:0,respawn:0,shot:0,seq:0,streak:0,by:null}
}
export function setup(players){
 return {mode:'duel',minutes:3,teams:false,station:false,restockAt:0,points:[0,0],roster:0,linking:false,focus:null,tilt:0,
  players:players.map((key,i)=>spawn({id:seats[i],key,name:seats[i],team:i%2,seen:0,ready:false,links:[],paired:false})),
  start:0,end:0,done:false,expiry:0,kill:null,final:null}
}
const no=error=>({ok:false,error}),yes={ok:true}
const validConfig=a=>validTime(a.minutes)&&['duel','royale'].includes(a.mode)&&typeof a.teams==='boolean'&&(a.station===undefined||typeof a.station==='boolean')
export function validateAction(r,id,a){
 if(!a||!Number.isFinite(a.t))return no('Invalid packet')
 const p=r.players.find(q=>q.key===id),host=p&&p===r.players[0],lobby=!r.start&&!r.linking
 if(a.op==='create'){
  if(r.players.length)return no('Code occupied. Try again.')
  if(a.tracking!==undefined&&!['hands','face','badges'].includes(a.tracking))return no('Choose a player detection mode')
  return validConfig({minutes:3,teams:false,mode:'duel',...a})?yes:no('Choose a mode and 1–30 whole minutes')
 }
 if(!p&&a.op==='join'){
  if(!r.players.length)return no('Room not found')
  if(a.resume)return no('Session expired')
  if(!lobby)return no('Roster locked. Ask the host to reopen the lobby.')
  if(r.players.length>=seats.length)return no('Room full')
  return yes
 }
 if(!p)return no('Session expired')
 if(a.op==='join'||a.op==='leave'||a.op==='tick')return yes
 if(a.op==='ready')return lobby&&a.matching===matchingProtocol(r.tracking)?yes:no('Refresh to use the current matching mode')
 if(a.op==='settings')return host&&lobby&&validConfig(a)?yes:no('Only the host can set match rules in the lobby')
 if(a.op==='team'){
  const q=r.players.find(q=>q.id===a.target)
  if(a.swap){
   const second=r.players.find(o=>o.id===a.swap)
   return lobby&&host&&r.teams&&q&&second&&second.team!==q.team?yes:no('Select two opposing players')
  }
  return lobby&&r.teams&&q&&(host||p===q)&&r.players.filter(u=>u.team!==q.team).length<3?yes:no('Team full or locked')
 }
 if(a.op==='link')return r.tracking!=='hands'&&host&&lobby&&a.roster===r.roster&&canLink(r)?yes:no('Wait for everyone to get ready')
 if(a.op==='back')return host&&!r.start&&r.linking?yes:no('Host only')
 if(a.op==='cue')return r.tracking!=='badges'&&r.linking&&!r.start&&a.roster===r.roster&&r.focus&&a.target===r.focus&&
  a.target!==p.id&&!p.links.includes(a.target)&&(a.step===1||a.step===2)&&a.step>p.cue?yes:no('Inactive')
 if(a.op==='pair')return r.linking&&!r.start&&a.roster===r.roster&&r.focus&&a.target===r.focus&&
  a.target!==p.id&&!p.links.includes(a.target)?yes:no('Link the current player')
 if(a.op==='start'&&r.tracking==='hands')return host&&lobby&&a.roster===r.roster&&canLink(r)
  ?yes:no('Wait for everyone to enable hand tracking')
 if(a.op==='start')return host&&!r.start&&r.linking&&!r.focus&&a.roster===r.roster&&canLink(r)&&r.players.every(q=>q.paired)
  ?yes:no('Wait for every camera to link')
 if(a.op==='reset')return r.done&&host?yes:no('Host only')
 if(!r.start||r.done||a.t<r.start||a.t>=r.end||!p.hp||!Number.isSafeInteger(a.seq)||a.seq<=0||(a.op!=='impact'&&a.seq<=p.seq)||
  a.round!==r.start||a.roster!==r.roster)return no('Inactive')
 const gun=profile(p.weapon)
 const impact=a.op==='impact'
 if(impact){
  const shot=p.pending?.find(v=>v.id===a.shot&&v.target===a.target)
  if(!shot||a.t<shot.due||a.t>shot.due+networkGrace)return no('Inactive')
 }
 const cycling=p.reload>0&&a.t<p.reload
 const ammo=p.reload&&!cycling?gun.capacity:p.ammo
 if(a.op==='shield'&&a.t>=p.next)return yes
 if(a.op==='collect'&&canCollect(p,a.t)){
  if(r.station&&(a.t<r.restockAt||!Number.isInteger(a.age)||a.age<0||a.age>stationAge))return no('Inactive')
  return yes
 }
 if(a.op==='throw'&&!cycling&&(!p.throwAt||a.t>=p.throwAt+pulse.cooldown))return yes
 const busy=p.throwAt&&a.t<p.throwAt+pulse.lock
 if(a.op==='reload'&&!busy&&!cycling&&p.spares&&ammo<gun.capacity)return yes
 const blast=a.op==='burst'&&p.blastAt&&a.t>=p.blastAt&&a.t<=p.blastAt+900
 if(impact||blast||a.op==='fire'&&ammo&&!cycling&&!busy&&eligible(p,a.t,gun.interval)){
  if(a.target==null)return impact?no('Inactive'):yes
  if(a.op==='fire'&&!flightTime(gun,a.band))return no('Inactive')
  const q=r.players.find(q=>q.id===a.target)
  if(q?.hp&&enemies(r,p,q)&&p.paired&&q.paired&&p.links.includes(q.id)&&
    Number.isInteger(a.age)&&a.age>=0&&a.age<=(r.tracking==='hands'?handMaxAge:r.tracking==='badges'?badgeMaxAge:maxAge))return yes
 }
 return no('Inactive')
}
function clearLinks(r){
 r.roster++;r.linking=false;r.focus=null;r.tilt=0
 for(const p of r.players){p.links=[];p.paired=false;p.cue=0}
}
function nextFocus(r){
 for(const p of r.players)p.paired=p.links.length===r.players.length-1
 const next=r.players.find(q=>r.players.some(p=>p!==q&&!p.links.includes(q.id)))
 if(r.focus!==next?.id){
  for(const p of r.players)p.cue=0
  r.tilt=next?(Math.random()<.5?-1:1):0
 }
 r.focus=next?.id||null
}
function roomName(r,requested,slot){
 const base=String(requested||'').replace(/[^a-z0-9 _-]/gi,'').trim().slice(0,12)||slot
 let name=base,i=2
 while(r.players.some(p=>p.name.toLowerCase()===name.toLowerCase()))name=base.slice(0,9)+' '+i++
 return name
}
export function applyAction(state,id,a){
 const r={...state,points:[...state.points],players:state.players.map(q=>({...q,links:[...q.links]}))}
 let p=r.players.find(q=>q.key===id),t=a.t
 if(a.op==='settings'||a.op==='create'){
  if(a.station!==undefined)r.station=a.station
  r.mode=a.mode||'duel';r.minutes=a.minutes||3;r.teams=!!a.teams
  if(a.op==='create'){
   r.expiry=t+3600000
   r.tracking=a.tracking||'face'
  }
 }
 if(!p&&['create','join'].includes(a.op)){
  const slot=seats.find(i=>!r.players.some(q=>q.id===i))
  const team=Number(r.players.filter(q=>q.team===0).length>r.players.length/2)
  p=spawn({id:slot,key:id,team,weapon:profile(a.weapon).id,name:roomName(r,a.name,slot),ready:false,seen:t,links:[]})
  r.players.push(p);clearLinks(r)
 }
 if(p)p.seen=t
 if(a.op==='team'){
  const q=r.players.find(q=>q.id===a.target)
  if(a.swap)r.players.find(o=>o.id===a.swap).team=q.team
  q.team=1-q.team
 }
 if(a.op==='ready')p.ready=true
 if(a.op==='link'){clearLinks(r);r.linking=true;nextFocus(r)}
 if(a.op==='cue')p.cue=a.step
 if(a.op==='pair'){p.links.push(a.target);nextFocus(r)}
 if(a.op==='back')clearLinks(r)
 if(a.op==='leave'){
  r.players=r.players.filter(q=>q!==p)
  // Keep surviving links during a round. No new seats until a reset.
  if(!r.start)clearLinks(r)
 }
 if(a.op==='reset'){
  clearLinks(r);r.done=false;r.start=r.end=0;r.kill=null;r.final=null;r.points=[0,0]
  r.players=r.players.map(q=>spawn({...q,ready:false}));r.expiry=t+3600000
 }
 if(a.op==='start'){
  // In hands mode each camera resolves seats locally during play. This
  // list only authorizes seats from the locked, consenting roster.
  if(r.tracking==='hands')for(const player of r.players){
   player.links=r.players.filter(q=>q!==player).map(q=>q.id)
   player.paired=true
  }
  r.restockAt=0;r.linking=false;r.start=t+3300;r.end=r.start+r.minutes*60000
  r.expiry=r.end+600000;r.players=r.players.map(spawn)
 }
 if(r.start&&!r.done){
  for(const q of r.players){
   q.pending=(q.pending||[]).filter(s=>t<=s.due+networkGrace&&r.players.some(v=>v.id===s.target&&v.hp))
   if(q.reload&&t>=q.reload){q.reload=0;q.ammo=profile(q.weapon).capacity}
   if(q.respawn&&t>=q.respawn){
    Object.assign(q,stock());q.respawn=0;q.hp=fullHealth;q.shieldAt=t;q.shield=t+1200;q.ammo=profile(q.weapon).capacity;q.reload=q.due=0;q.by=null
   }
  }
  if(a.op==='shield'){p.shieldAt=t;p.shield=t+2300;p.next=t+10000;p.seq=a.seq}
  const gun=profile(p?.weapon)
  if(a.op==='throw'){p.blastAt=t+pulse.fuse;p.throwAt=t;p.seq=a.seq}
  if(a.op==='collect'){collect(p,gun,t);if(r.station)r.restockAt=p.restock;p.seq=a.seq}
  if(a.op==='reload'){startReload(p,gun,t);p.seq=a.seq}
  if(a.op==='fire'){
   advance(p,t,gun.interval);p.seq=a.seq;p.shot++
   if(a.target)p.pending.push({id:a.seq,target:a.target,due:t+flightTime(gun,a.band)})
   if(!--p.ammo)startReload(p,gun,t)
  }
  if(a.op==='burst'){p.blastAt=0;p.seq=a.seq}
  if(a.op==='impact'||a.op==='burst'){
   // Late inference and packet jitter cannot move the collision across
   // either edge of a shield. Only the server sets the shot deadline.
   const at=a.op==='impact'?p.pending.find(v=>v.id===a.shot).due:t
   if(a.op==='impact')p.pending=p.pending.filter(v=>v.id!==a.shot)
   const q=r.players.find(u=>u.id===a.target&&u!==p&&u.hp)
   const protectedAtImpact=q&&(q.shieldAt||0)<=at&&at<q.shield
   if(q&&!a.outside&&protectedAtImpact&&a.op==='impact')p.blocked=a.shot
   if(q&&!a.outside&&!protectedAtImpact){
    const damage=Math.min(a.op==='burst'?pulse.damage:gun.damage,q.hp)
    p.impact={seq:(p.impact?.seq||0)+1,shot:a.op==='impact'?a.shot:a.seq,target:q.id,damage,t}
    q.hp-=damage
    if(!q.hp){
     q.pending=[]
     for(const u of r.players)u.pending=u.pending.filter(s=>s.target!==q.id)
     p.score++;p.streak++;r.points[p.team]++;q.streak=0;q.deaths++;q.by=p.name;q.reload=q.blastAt=0
     r.kill={n:(r.kill?.n||0)+1,from:p.name,to:q.name,t}
     if(r.mode!=='royale')q.respawn=t+3000
    }
   }
  }
  const remaining=r.players.filter(q=>q.hp||r.mode!=='royale')
  r.done=t>=r.end||(r.teams?new Set(remaining.map(q=>q.team)).size<2:remaining.length<2)
  // Keep the same results on every phone even if the winner leaves first.
  if(r.done)r.final=r.players.map(({id,name,team,hp,weapon,score,deaths,respawn})=>({id,name,team,hp,weapon,score,deaths,respawn}))
 }
 return r
}
export function isGameOver(r){
 return r.done?{over:true,winner:winner(r)}:{over:false}
}
export function viewFor(r,id){
 return {...r,me:r.players.find(q=>q.key===id)?.id,players:r.players.map(({key,seen,pending,...q})=>q)}
}
