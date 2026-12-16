import './bundle.mjs'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import worker from '../worker/index.js'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_rooms.sql','utf8'))
export const DB={prepare(sql){return {bind(...args){let q=db.prepare(sql);return {first:()=>q.get(...args),run:()=>({meta:q.run(...args)})}}}}}
if(!process.env.TEST_DB)createServer(async(req,res)=>{
 let body='';for await(const part of req)body+=part
 const r=await worker.fetch(new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,body:body||undefined}),{DB})
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
}).listen(Number(process.env.PORT||3000),'127.0.0.1')
