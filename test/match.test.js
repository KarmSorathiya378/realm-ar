import test from 'node:test'
import assert from 'node:assert/strict'
import {match} from '../src/server.js'
process.env.TEST_DB='1'
const {DB}=await import('../scripts/dev.mjs')
let t=1000000
Date.now=()=>t
for(const mode of ['duel','royale','tags'])test(mode+' two clients',async()=>{
 const a=await match(DB,{op:'create',mode,name:'<Pilot>'})
 const request=(op,key,extra={})=>match(DB,{op,key,code:a.code,...extra})
 const b=await request('join')
 assert.equal(b.players.length,2)
 assert.equal(b.players[0].name,'Pilot')
 assert.ok(!JSON.stringify(b).includes(a.key))
 assert.equal((await request('start',b.key)).start,0)
 assert.ok((await request('start',a.key)).start>t)
 await assert.rejects(request('join'))
 t+=3600
 const fire=seq=>request('fire',a.key,{target:b.me,seq})
 await Promise.all([request('shield',b.key,{seq:1}),request('poll',a.key)])
 assert.equal((await fire(1)).players[1].hp,100)
 t+=2400
 await fire(2)
 assert.equal((await fire(3)).players[1].hp,80)
 t+=200
 assert.equal((await fire(3)).players[1].hp,80)
 for(let i=4;i<=7;i++){t+=200;await fire(i)}
 let r=await request('poll',b.key)
 assert.equal(r.players[1].hp,0)
 assert.equal(r.players[0].score,1)
 assert.equal(r.done,mode==='royale')
 if(!r.done){
  await request('reload',a.key,{seq:8})
  t+=3000
  let p=(await request('poll',a.key)).players
  assert.equal(p[0].ammo,16)
  assert.equal(p[1].hp,100)
  await request('leave',b.key)
 }
 assert.equal((await request('reset',a.key)).start,0)
})
test('concurrent joins and limits',async()=>{
 let a=await match(DB,{op:'create'})
 await Promise.all([1,2,3].map(()=>match(DB,{op:'join',code:a.code})))
 await assert.rejects(match(DB,{op:'join',code:a.code}),/full/)
 await assert.rejects(match(DB,{op:'poll',code:a.code,key:'invalid'}),/expired/)
 t+=3600001
 await assert.rejects(match(DB,{op:'poll',code:a.code,key:a.key}),/expired/)
})
