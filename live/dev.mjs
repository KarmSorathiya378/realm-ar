import './build.mjs'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {createArena} from './src/arena.js'
const mime={'.wasm':'application/wasm','.wav':'audio/wav','.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.woff2':'font/woff2','.webp':'image/webp','.json':'application/json','.svg':'image/svg+xml'}
const server=createArena({serve:async(req,res)=>{
 const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html'
 try{
  if(!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(file)||file.includes('..'))throw Error()
  const data=await readFile(new URL('../dist/'+file,import.meta.url))
  res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(data)
 }catch{res.writeHead(404).end()}
}})
server.listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('REALM on http://127.0.0.1:'+server.address().port))
