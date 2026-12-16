import { DurableObject } from "cloudflare:workers"
import type { Env } from "./env"
import * as logic from "./logic.js"
type Seat={key:string,seen:number}
type State={players:Seat[],expiry:number,start:number,done:boolean}
export class Room extends DurableObject<Env>{
 override async fetch(_request:Request){
  const pair=new WebSocketPair()
  if(this.ctx.getWebSockets().length>=12)return new Response('Full',{status:429})
  this.ctx.acceptWebSocket(pair[1])
  pair[1].serializeAttachment({born:Date.now()})
  await this.ctx.storage.setAlarm(Date.now()+5000)
  return new Response(null,{status:101,webSocket:pair[0]})
 }
 async read(){
  const saved=await this.ctx.storage.get<State>('arena')
  return saved&&saved.expiry>Date.now()?saved:logic.setup([]) as State
 }
 async broadcast(s:State){
  await this.ctx.storage.put('arena',s)
  for(const ws of this.ctx.getWebSockets()){
   const key=ws.deserializeAttachment()?.key
   if(!key)continue
   if(!s.players.some(x=>x.key===key)){ws.close(1000,'Left');continue}
   try{ws.send(JSON.stringify({...(logic.viewFor(s,key) as object),t:Date.now()}))}catch{}
  }
  if(s.players.length)await this.ctx.storage.setAlarm(Date.now()+(s.start&&!s.done?500:5000))
  else await this.ctx.storage.delete('arena')
 }
 override async webSocketMessage(ws:WebSocket,msg:string|ArrayBuffer){
  if(typeof msg!=='string'||msg.length>700){ws.close(1009);return}
  let a
  try{a=JSON.parse(msg)}catch{return}
  if(!a||typeof a.op!=='string')return
  const prev=ws.deserializeAttachment()
  const key=prev.key||a.key
  if(typeof key!=='string'||!/^[0-9a-f-]{36}$/.test(key))return
  if(!prev.key&&!['create','join'].includes(a.op))return
  const t=Date.now()
  if(prev.last&&t-prev.last<1000&&prev.count>35){ws.close(1008);return}
  const s=await this.read()
  a.t=t
  const check=logic.validateAction(s,key,a)
  if(!check.ok){if(check.error!=='Inactive')ws.send(JSON.stringify({error:check.error}));return}
  const fresh=!prev.last||t-prev.last>=1000
  ws.serializeAttachment({key,last:fresh?t:prev.last,count:fresh?1:prev.count+1})
  if(!prev.key)for(const other of this.ctx.getWebSockets())if(other!==ws&&other.deserializeAttachment()?.key===key)other.close(1000,'Replaced')
  await this.broadcast(logic.applyAction(s,key,a) as State)
 }
 override async alarm(){
  const t=Date.now()
  let s=await this.read()
  const connected=new Set<string>()
  for(const ws of this.ctx.getWebSockets()){
   const {key,born}=ws.deserializeAttachment()
   if(key)connected.add(key)
   else if(t-born>10000)ws.close(1000)
  }
  for(const p of s.players){
   if(connected.has(p.key))p.seen=t
   else if(t-p.seen>18000)s=logic.applyAction(s,p.key,{op:'leave',t}) as State
  }
  if(s.players.length&&s.start&&!s.done)s=logic.applyAction(s,'',{op:'tick',t}) as State
  await this.broadcast(s)
 }
}
