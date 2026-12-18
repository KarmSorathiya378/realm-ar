import {createServer} from 'node:http'
import {WebSocketServer} from 'ws'
import Redis from 'ioredis'
import {setup,validateAction,applyAction,viewFor} from './logic.js'

// Write and notify in one operation. Conflicting actions retry against the newer revision.
const swap = `
if (redis.call("GET",KEYS[1]) or "") ~= ARGV[1] then return 0 end
if ARGV[3]=="0" then redis.call("DEL",KEYS[1])
else redis.call("SET",KEYS[1],ARGV[2],"EX",90) end
redis.call("PUBLISH",KEYS[1],ARGV[2])
return 1`
export function createArena({url=process.env.REDIS_URL||process.env.KV_URL,serve}={}){
 const server=createServer(serve||((_,res)=>res.writeHead(426).end('WebSocket required')))
 const sockets=new WebSocketServer({server,maxPayload:768,perMessageDeflate:false})
 const memory=new Map(), rooms=new Map(), subscriptions=new Map(), writes=new Map()
 let db,sub
 function connect(){
  if(!url||db)return
  db=new Redis(url,{maxRetriesPerRequest:1,connectTimeout:4500,commandTimeout:6000})
  sub=db.duplicate()
  for(const conn of [db,sub])conn.on('error',()=>console.warn('Room store connection interrupted'))
  sub.on('message',(channel,json)=>broadcast(channel,JSON.parse(json)))
 }
 function broadcast(channel,s){
  for(const client of rooms.get(channel)||[]){
   if(!client.active||s.version<=client.version)continue
   client.version=s.version
   const p=s.players.find(q=>q.key===client.key)
   if(!p){client.ws.close(1000,'Left');continue}
   client.send({...viewFor(s,client.key),temporary:!db,t:Date.now()})
   clearTimeout(client.timer)
   const times=[s.end,p.reload,p.respawn].filter(t=>t>Date.now()&&!s.done)
   const wait=times.length?Math.min(...times)-Date.now()+15:Infinity
   if(Number.isFinite(wait))client.timer=setTimeout(()=>client.queue({op:'tick'}),Math.max(20,wait))
  }
 }
 async function action(client,msg){
  const {channel,key,ws}=client
  // Simultaneous reconnects share the first SUBSCRIBE. Every join waits
  // for delivery to be active before reading or changing the room.
  if(url&&!client.active){
   connect()
   let pending=subscriptions.get(channel)
   if(!pending){
    pending=sub.subscribe(channel)
    subscriptions.set(channel,pending)
   }
   try{await pending}catch(error){
    if(subscriptions.get(channel)===pending)subscriptions.delete(channel)
    throw error
   }
  }
  if(ws.readyState!==1&&msg.op!=='leave')return
  for(let i=0;i<24;i++){
   const raw=db?await db.get(channel):memory.get(channel)
   const t=Date.now()
   let s=raw?JSON.parse(raw):setup([])
   const version=(s.version||0)+1
   if(s.expiry&&t>s.expiry)s=setup([])
   for(const seat of [...s.players])if(t-seat.seen>21000)s=applyAction(s,seat.key,{op:'leave',t})
   const a={...msg,t}
   if(!s.players.some(p=>p.key===key)&&client.active){ws.close(1000,'Expired');return}
   const check=validateAction(s,key,a)
   if(!check.ok){
    if(check.error==='Inactive'&&client.active&&['fire','reload','collect'].includes(a.op)){
     // Reconcile the shooter's local ammo when an early or late action was rejected.
     client.send({...viewFor(s,key),temporary:!db,t,rejected:a.seq})
    }else if(check.error!=='Inactive'){
     const retry=!db&&a.op==='join'&&check.error==='Room not found'
     client.send({error:check.error,retry})
    }
    return
   }
   const next={...applyAction(s,key,a),version}
   const json=JSON.stringify(next)
   if(db){
    if(!await db.eval(swap,1,channel,raw||'',json,next.players.length)){
     if(i>=2)await new Promise(resolve=>setTimeout(resolve,1+Math.random()*8))
     continue
    }
   }else if(next.players.length)memory.set(channel,json)
   else memory.delete(channel)
   client.active=true
   broadcast(channel,next)
   return
  }
  ws.close(1013,'Retry')
 }
 sockets.on('connection',(ws,req)=>{
  const room=new URL(req.url,'http://localhost').searchParams.get('room')
  const origin=req.headers.origin
  if(!/^[A-Z2-9]{6}$/.test(room||'')||(origin&&!['https://'+req.headers.host,'http://'+req.headers.host].includes(origin))){
   ws.close(1008,'Invalid request');return
  }
  const channel='realm:v3:'+room
  let packets=0,since=Date.now()
  const client={ws,channel,active:false,version:0,send:data=>{if(ws.readyState===1)ws.send(JSON.stringify(data))}}
  function fail(){
   client.send({error:'Match service unavailable. Try again shortly.'});ws.close(1011)
  }
  // Order concurrent players on this instance before reading Redis.
  // The script still reconciles writers on different instances.
  client.queue=msg=>{
   const head=writes.get(channel)||Promise.resolve()
   const next=head.then(()=>action(client,msg)).catch(fail)
   writes.set(channel,next)
   next.then(()=>{if(writes.get(channel)===next)writes.delete(channel)})
  }
  const joinTimer=setTimeout(()=>{if(!client.active)ws.close(1008)},12000)
  const pulse=setInterval(()=>{if(client.active&&ws.readyState===1)client.queue({op:'tick'})},5500)
  ws.on('error',()=>ws.terminate())
  ws.on('close',()=>{
   clearInterval(pulse);clearTimeout(joinTimer);clearTimeout(client.timer)
   const set=rooms.get(channel)
   if(!set)return
   set.delete(client)
   if(!set.size){
    rooms.delete(channel)
    if(sub){
     subscriptions.delete(channel)
     sub.unsubscribe(channel).catch(()=>{})
    }
    else setTimeout(()=>{if(!rooms.has(channel))memory.delete(channel)},25000).unref()
   }
  })
  ws.on('message',(bytes,binary)=>{
   if(Date.now()-since>1000){since=Date.now();packets=0}
   if(++packets>35||binary){ws.close(1008);return}
   let a
   try{a=JSON.parse(bytes.toString())}catch{return}
   if(!a||typeof a.op!=='string'||a.op==='tick')return
   if(!client.key){
    if(!['join','create'].includes(a.op)||typeof a.key!=='string'||!/^[a-f0-9-]{36}$/.test(a.key)){ws.close(1008);return}
    client.key=a.key
    if(!rooms.has(channel))rooms.set(channel,new Set())
    rooms.get(channel).add(client)
   }else if(['join','create'].includes(a.op))return
   client.queue(a)
  })
 })
 server.on('close',()=>{sub?.disconnect();db?.disconnect()})
 return server
}
