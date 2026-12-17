export const meta={game:'REALM AR',minPlayers:1,maxPlayers:4}
const ids=['Nova','Echo','Rift','Volt']
function spawn(p){
 return {...p,hp:100,score:0,ammo:16,reload:0,last:0,shield:0,next:0,respawn:0,shot:0,seq:0,streak:0,x:0,dir:0,moved:0}
}
export function setup(players){
 return {mode:'duel',players:players.map((id,i)=>spawn({id:ids[i],key:id,name:ids[i],seen:0,ready:false})),start:0,end:0,done:false,expiry:0}
}
const no=error=>({ok:false,error})
export function validateAction(r,id,a){
 if(!a||!Number.isFinite(a.t))return no('Invalid packet')
 let p=r.players.find(q=>q.key===id)
 if(a.op==='create')return r.players.length?no('Code occupied. Try again.'):{ok:true}
 if(!p&&a.op==='join'){
  if(!r.players.length)return no('Room not found')
  if(r.players.length>=4)return no('Room full')
  if(r.start)return no('Round already started')
  return {ok:true}
 }
 if(!p)return no('Session expired')
 if(['join','ready','leave','tick'].includes(a.op))return {ok:true}
 if(a.op==='start')return !r.start&&p===r.players[0]&&r.players.length>=2&&r.players.every(q=>q.ready)?{ok:true}:no('All players must be ready')
 if(a.op==='reset')return r.done&&p===r.players[0]?{ok:true}:no('Host only')
 if(!r.start||r.done||a.t<r.start||a.t>=r.end||!p.hp||!Number.isSafeInteger(a.seq)||a.seq<=p.seq)return no('Inactive')
 if(a.op==='step'&&r.mode!=='tags'&&[-1,0,1].includes(a.target))return {ok:true}
 if(a.op==='shield'&&a.t>=p.next)return {ok:true}
 if(a.op==='reload'&&!p.reload&&p.ammo<16)return {ok:true}
 if(a.op==='fire'&&p.ammo&&!p.reload&&a.t-p.last>=115&&(!a.target||r.players.some(q=>q.id===a.target&&q.key!==id)))return {ok:true}
 return no('Inactive')
}
export function applyAction(state,id,a){
 const r={...state,players:state.players.map(q=>({...q}))}
 let p=r.players.find(q=>q.key===id),t=a.t
 if(a.op==='create'){r.mode=['royale','tags'].includes(a.mode)?a.mode:'duel';r.expiry=t+3600000}
 if(!p&&['create','join'].includes(a.op)){
  const slot=ids.find(i=>!r.players.some(q=>q.id===i))
  p=spawn({id:slot,key:id,name:String(a.name||'').replace(/[^a-z0-9 _-]/gi,'').trim().slice(0,12)||slot,ready:false,seen:t})
  r.players.push(p)
 }
 if(p)p.seen=t
 if(a.op==='ready')p.ready=true
 if(a.op==='leave')r.players=r.players.filter(q=>q!==p)
 if(a.op==='reset'){r.done=false;r.start=0;r.end=0;r.players=r.players.map(spawn)}
 if(a.op==='start'){r.start=t+3300;r.end=r.start+90000;r.players=r.players.map(spawn)}
 if(r.start&&!r.done){
  for(let q of r.players){
   if(q.reload&&t>=q.reload){q.reload=0;q.ammo=16}
   if(q.respawn&&t>=q.respawn){q.respawn=0;q.hp=100;q.shield=t+1200;q.ammo=16}
  }
  if(a.op==='step'){
   p.x=Math.max(-.4,Math.min(.4,p.x+p.dir*.00064*(t-p.moved)))
   p.moved=t;p.dir=a.target;p.seq=a.seq
  }
  if(a.op==='shield'){p.shield=t+2300;p.next=t+10000;p.seq=a.seq}
  if(a.op==='reload'){p.reload=t+1350;p.seq=a.seq}
  if(a.op==='fire'){
   p.last=t;p.seq=a.seq;p.shot++
   if(!--p.ammo)p.reload=t+1350
   const q=r.players.find(u=>u.id===a.target&&u!==p&&u.hp&&u.shield<=t)
   if(q){
    q.hp-=20
    if(!q.hp){q.dir=0;q.x=0;p.score++;p.streak++;q.streak=0;if(r.mode!=='royale')q.respawn=t+2800}
   }
  }
  r.done=t>=r.end||r.players.length<2||(r.mode==='royale'&&r.players.filter(q=>q.hp).length<=1)
 }
 return r
}
export function isGameOver(r){
 const [a,b]=[...r.players].sort((x,y)=>r.mode==='royale'?y.hp-x.hp||y.score-x.score:y.score-x.score||y.hp-x.hp)
 return r.done?{over:true,winner:a&&(!b||a.hp!==b.hp||a.score!==b.score)?a.id:null}:{over:false}
}
export function viewFor(r,id){
 return {...r,me:r.players.find(q=>q.key===id)?.id,players:r.players.map(({key,seen,...q})=>q)}
}
