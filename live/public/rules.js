export const seats=['Nova','Echo','Lynx','Axel','Blaze','Onyx']
export const teamNames=['Ember','Frost']
export const maxMinutes=30
export const protocol='guided-v4'
export const badgeProtocol='badges-v2'
export const handProtocol='hands-v1'
export const handFreshAge=280,handMaxAge=460
const thumb='Thumb_Up',v='Victory',fist='Closed_Fist'
const signs=[[thumb,v],[v,thumb],[thumb,fist],[v,fist],[fist,thumb],[fist,v]]
export const handSigns=id=>signs[seats.indexOf(id)]
export const handLabel=sign=>({[thumb]:'Thumb up',[v]:'V sign',[fist]:'Fist'})[sign]
export const handCue=id=>handSigns(id).map(handLabel).join(' → ')
export const matchingProtocol=mode=>mode==='hands'?handProtocol:mode==='badges'?badgeProtocol:protocol
export const enemies=(r,a,b)=>!!(a&&b&&a.id!==b.id&&(!r.teams||a.team!==b.team))
export const validTime=n=>Number.isInteger(n)&&n>=1&&n<=maxMinutes
export function roomCode(input){
 const code=String(input??'').replace(/[\s-]/g,'').toUpperCase()
 return /^[A-Z2-9]{6}$/.test(code)?code:null
}
export function lobbyHint(r,online,cameraReady){
 if(!online)return 'Reconnecting to room…'
 if(cameraReady&&!r.players.find(p=>p.id===r.me)?.ready)return 'Confirming your camera with the host…'
 if(r.players.length<2)return 'Invite another player with the code above.'
 const waiting=r.players.filter(p=>!p.ready)
 if(waiting.length)return 'Waiting for cameras · '+waiting.map(p=>p.name).join(', ')
 if(!canLink(r))return 'Move a player to the other team to start.'
 if(!host(r))return 'Waiting for '+r.players[0].name+' to '+(r.tracking==='hands'?'start.':'link players.')
 return r.tracking==='hands'?'Start, then show your signal to each camera.':'Link players, then start the match.'
}
export const modeTitle=r=>(r.teams?'Teams':'Free for all')+' · '+(r.mode==='royale'?'One life':'Respawns')
export const host=r=>r.players[0]?.id===r.me
export const canLink=r=>r.players.length>=2&&r.players.every(p=>p.ready)&&(!r.teams||new Set(r.players.map(p=>p.team)).size===2)
// Pairing cues contain only per-seat progress. The observing camera keeps
// the identity reference and must finish the whole movement itself.
export function cueState(r){
 const peers=r.players.filter(p=>p.id!==r.focus)
 const step=p=>p.links.includes(r.focus)?3:p.cue||0
 const ready=peers.filter(p=>step(p)>=1).length
 const turned=peers.filter(p=>step(p)>=2).length
 const count=peers.length
 return {ready,turned,count,phase:ready<count?'center':turned<count?'tilt':'return'}
}
export const ranking=r=>(a,b)=>r.mode==='royale'
 ?Number(!!b.hp)-Number(!!a.hp)||b.score-a.score||b.hp-a.hp
 :b.score-a.score||a.deaths-b.deaths||b.hp-a.hp
export function teamStats(r){
 return teamNames.map((name,team)=>{
  const players=r.players.filter(p=>p.team===team)
  const alive=players.filter(p=>p.hp>0).length
  return {name,team,alive,score:r.points[team],count:players.length,hp:players.reduce((n,p)=>n+p.hp,0)}
 })
}
export function winner(r){
 if(r.final)r={...r,players:r.final}
 if(!r.teams){
  const [a,b]=[...r.players].sort(ranking(r))
  return a&&(!b||ranking(r)(a,b)!==0)?a.id:null
 }
 const [a,b]=teamStats(r)
 const delta=!a.count?-1:!b.count?1:r.mode==='royale'?a.alive-b.alive||a.score-b.score||a.hp-b.hp:a.score-b.score
 return delta?delta>0?a.name:b.name:null
}
export const timeLabel=seconds=>String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
