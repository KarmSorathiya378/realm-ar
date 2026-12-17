import {build} from "esbuild"
import {cp,mkdir,readFile,rm} from 'node:fs/promises'
import {createHash} from 'node:crypto'
const dir=new URL('./public/',import.meta.url)
const out=new URL('../dist/',import.meta.url)
const data=await readFile(new URL('posenet.bin',dir))
if(createHash('sha256').update(data).digest('hex')!=='ad074e69cd58ec5a5efb209b2ee7061689ab4e1e07c39b13671fe59a6edfb9d3')
 throw Error('PoseNet weights are missing or corrupted')
await rm(out,{recursive:true,force:true})
await mkdir(out)
for(const file of ['index.html','icon.svg','client.js','tracker.js','pose-worker.js','pose.mjs','posenet.bin','posenet.json','weapons.js','scene.js','effects.js','sound.js','foley.wav','range.js','style.css','barlow-condensed.woff2','teko.woff2','cover.webp']){
 await cp(new URL(file,dir),new URL(file,out))
}
await build({entryPoints:[new URL("view.js",dir).pathname],outfile:new URL("view.js",out).pathname,bundle:true,minify:true,format:"esm",target:"es2020"})
console.log('Built REALM into dist/')
