import {createArena} from '../src/arena.js'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import WebSocket from 'ws'
const url=process.env.TEST_REDIS_URL||''
const servers=[createArena({url})]
if(url)servers.push(createArena({url}))
const code='T'+randomUUID().slice(0,5).toUpperCase().replace(/[01]/g,'Z')
const clients=[]
async function open(server,key=randomUUID()){
 const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/api/ws?room='+code)
 clients.push(ws)
 let state
 ws.on('message',data=>{
  assert.ok(!data.toString().includes(key))
  state=JSON.parse(data)
 })
 await once(ws,'open')
 return {
  key,ws,send:(op,seq,target)=>ws.send(JSON.stringify({op,key,seq,target,matching:'local-face-v1',age:54,roster:state?.roster,round:state?.start})),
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
 const a=await open(servers[0]),b=await open(servers.at(-1))
 a.send('create')
 const created=await a.wait(s=>s.players?.length===1)
 assert.equal(created.temporary,!url)
 b.send('join');await a.wait(s=>s.players?.length===2)
 await b.wait(s=>s.players?.length===2)
 const c=await open(servers[0])
 c.send('join');await c.wait(s=>s.error==='Room full')
 a.send('ready');b.send('ready')
 await a.wait(s=>s.players.every(p=>p.ready))
 await b.wait(s=>s.players.every(p=>p.ready))
 a.send('pair',0,'Echo');b.send('pair',0,'Nova')
 await a.wait(s=>s.players.every(p=>p.paired))
 a.send('start')
 await b.wait(s=>s.start>0)
 await delay(3450)
 a.send('fire',1,'Echo')
 const after=await b.wait(s=>s.players[1].hp===80)
 assert.equal(after.players[0].ammo,29)
 // A shot without a confirmed target still spends ammo and is broadcast.
 await delay(100)
 a.send('fire',2)
 const miss=await b.wait(s=>s.players[0].seq===2)
 assert.equal(miss.players[0].ammo,28)
 assert.equal(miss.players[1].hp,80)
 a.send('reload',3)
 await b.wait(s=>s.players[0].reload)
 await b.wait(s=>s.players[0].ammo===30)
 b.ws.close()
 const back=await open(servers[0],b.key)
 back.send('join')
 await back.wait(s=>s.me==='Echo'&&s.players[1].hp===80)
 back.send('leave')
 await a.wait(s=>s.done&&s.players.length===1)
 a.send('leave');await delay(100)
 console.log('Room seats, readiness, combat, reconnect and exit OK on',servers.length,'server(s)')
}finally{
 for(const ws of clients)ws.terminate()
 for(const s of servers)s.close()
}
