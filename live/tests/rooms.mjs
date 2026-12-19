import {cellFor} from '../public/proximity.js'
import {seats,matchingProtocol,cueState} from '../public/rules.js'
import {createArena} from '../src/arena.js'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import WebSocket from 'ws'
const url=process.env.TEST_REDIS_URL||''
const tracking=process.env.TEST_TRACKING==='hands'?'hands':'face'
const servers=[createArena({url})]
if(url)servers.push(createArena({url}))
const code='T'+randomUUID().slice(0,5).toUpperCase().replace(/[01]/g,'Z')
const clients=[]
async function open(server,key=randomUUID()){
 const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/api/ws?room='+code)
 clients.push(ws)
 let state,outside=false
 ws.on('message',data=>{
  assert.ok(!data.toString().includes(key))
  assert.ok(!/\"(?:cell|pending|fix)\"/.test(data.toString()))
  const event=JSON.parse(data)
  if(event.outside){outside=true;return}
  state=event
 })
 await once(ws,'open')
 return {
  key,ws,get outside(){return outside},shoot(seq,target){
   this.send('fire',seq,target,{band:0})
   this.send('impact',seq,target,{shot:seq})
  },send:(op,seq,target,extra={})=>ws.send(JSON.stringify({op,key,seq,target,matching:matchingProtocol(tracking),...extra,age:54,roster:state?.roster,round:state?.start})),
  async wait(test){
   for(let i=0;i<150;i++){
    if(state&&test(state))return state
    await delay(40)
   }
   throw Error('Timeout '+JSON.stringify(state))
  }
 }
}
try{
 for(const server of servers){server.listen(0,'127.0.0.1');await once(server,'listening')}
 const peers=[]
 const all=fn=>Promise.all(peers.map(p=>p.wait(fn)))
 for(let i=0;i<6;i++){
  const p=await open(servers[i%servers.length]);peers.push(p)
  p.send(i?'join':'create',0,null,i?{}:{mode:'duel',minutes:9,teams:false,tracking})
  await all(s=>s.players?.length===i+1)
 }
 let [a,b]=peers
 const c=await open(servers[0])
 c.send('join');await c.wait(s=>s.error==='Room full')
 for(const p of peers)p.send('ready')
 const [ready]=await all(s=>s.players.every(p=>p.ready))
 assert.equal(ready.temporary,!url)
 if(tracking==='face'){
  a.send('link')
  for(const target of seats){
   await all(s=>s.focus===target&&cueState(s).phase==='center')
   for(const step of [1,2]){
    peers.forEach((p,i)=>{if(seats[i]!==target)p.send('cue',0,target,{step})})
    await all(s=>s.focus===target&&cueState(s).phase===(step===1?'tilt':'return'))
   }
   peers.forEach((p,i)=>{if(seats[i]!==target)p.send('pair',0,target)})
  }
  await all(s=>s.players.every(p=>p.paired))
 }
 a.send('start')
 const [s]=await all(s=>s.start>0)
 assert.equal(s.end-s.start,540000)
 assert.equal(s.tracking,tracking)
 assert.ok(s.players.every(p=>p.paired&&p.links.length===5&&!p.links.includes(p.id)))
 if(url){
  // Send concurrent bursts before replacing the two original servers.
  await delay(Math.max(0,s.start+90-Date.now()))
  for(let k=1;k<=5;k++){
   peers.forEach((p,i)=>p.shoot(k,seats[(i+1)%6]))
   await all(s=>s.players.every(p=>p.seq===k&&p.hp===350-20*k&&p.ammo===30-k))
   await delay(100)
  }
  console.log('Two Redis-backed servers agreed on all 30 shots and damage totals')
  // A Vercel instance can expire during a match. Drop all six sockets
  // and resume on a completely fresh node using nothing but Redis.
  const replacement=createArena({url})
  servers.push(replacement)
  replacement.listen(0,'127.0.0.1');await once(replacement,'listening')
  for(const p of peers)p.ws.terminate()
  for(const server of servers.slice(0,2))server.close()
  const resumed=await Promise.all(peers.map(async(p,i)=>{
   const next=await open(replacement,p.key)
   next.send('join')
   const q=await next.wait(q=>q.me===seats[i])
   assert.equal(q.start,s.start);assert.equal(q.end,s.end);assert.equal(q.roster,s.roster)
   assert.equal(q.players[i].links.length,5)
   assert.equal(q.players[i].hp,250);assert.equal(q.players[i].ammo,25)
   return next
  }))
  peers.splice(0,6,...resumed)
  ;[a,b]=peers
  console.log('All six players resumed after full server replacement with Redis')
 }
 await delay(Math.max(0,s.start+150-Date.now()))
 const used=url?5:0,hp=330-20*used
 peers.forEach((p,i)=>p.shoot(used+1,seats[(i+1)%6]))
 await all(s=>s.players.every(p=>p.hp===hp&&p.ammo===29-used))
 await delay(105)
 a.send('fire',used+2)
 const [miss]=await all(s=>s.players[0].seq===used+2)
 assert.equal(miss.players[0].ammo,28-used)
 assert.equal(miss.players[1].hp,hp)
 a.send('reload',used+3)
 await b.wait(s=>s.players[0].reload)
 await b.wait(s=>s.players[0].ammo===30)
 // Two consenting players, explicitly far apart. The shooter receives
 // a private veto, while room snapshots contain no coordinates.
 for(const [peer,longitude] of [[a,0],[b,.003]]){
  const timestamp=Date.now()
  peer.send('fix',0,null,cellFor({coords:{latitude:0,longitude,accuracy:4},timestamp},timestamp))
 }
 await delay(100)
 a.shoot(used+4,'Echo')
 await a.wait(()=>a.outside)
 const [veto]=await all(s=>s.players[0].ammo===29)
 assert.equal(veto.players[1].hp,hp)
 a.send('forget');b.send('forget')
 console.log('Distant seat blocked without exposing location in snapshots')
 b.ws.close()
 const back=await open(servers.at(-1),b.key)
 back.send('join')
 await back.wait(s=>s.me==='Echo'&&s.players[1].hp===hp)
 back.send('leave')
 await a.wait(s=>!s.done&&s.players.length===5)
 peers[2].shoot(used+2,'Onyx')
 await a.wait(s=>s.players.at(-1).hp===hp-20)
 for(const p of peers.slice(2))p.send('leave')
 await a.wait(s=>s.done&&s.players.length===1)
 a.send('leave');await delay(100)
 console.log('Room seats, readiness, combat, reconnect and exit OK on',servers.length,'server(s)')
}finally{
 for(const ws of clients)ws.terminate()
 for(const s of servers)if(s.listening)s.close()
}
