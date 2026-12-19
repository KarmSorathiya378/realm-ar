import {build} from "esbuild"
import {cp,mkdir,readFile,rm,writeFile} from 'node:fs/promises'
import aruco from 'js-aruco2'
import {badgeDictionary,badgeIds,stationId} from './public/badge.js'
import {createHash} from 'node:crypto'
const dir=new URL('./public/',import.meta.url)
const out=new URL('../dist/',import.meta.url)
const data=await readFile(new URL('posenet.bin',dir))
if(createHash('sha256').update(data).digest('hex')!=='ad074e69cd58ec5a5efb209b2ee7061689ab4e1e07c39b13671fe59a6edfb9d3')
 throw Error('PoseNet weights are missing or corrupted')
for(const [file,hash] of [
 ['segment.tflite','490e9ea734313e0de10fa0cd9e3c6133e36ea4db2b7a49bde9ef019f72796b8e'],
 ['pose75.bin','fa9f00dab1468f722f497c06f5c29f60ee3ad9eb1fa81499d0eb16d99290cbd8'],
 ['pose75.json','38b860de18e6e48ff274477c2b7207ade6f24fa0ca5509319fa01458ca5884d7']
]){
 if(createHash('sha256').update(await readFile(new URL(file,dir))).digest('hex')!==hash)
  throw Error('Missing or damaged tracking model: '+file)
}
await rm(out,{recursive:true,force:true})
await mkdir(out)
// Vendor a fixed Google MediaPipe bundle at build time. Never fetch models
// across origins on a player's phone. A local mirror can seed offline builds.
const handModel='gesture_recognizer.task'
const expected='97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482'
async function loadHands(){
 if(process.env.REALM_GESTURE_FILE)return readFile(process.env.REALM_GESTURE_FILE)
 const url='https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/'+handModel
 for(let attempt=1;attempt<=3;attempt++){
  try{
   const response=await fetch(url,{signal:AbortSignal.timeout(30000)})
   if(!response.ok)throw Error('Gesture model download failed ('+response.status+')')
   return Buffer.from(await response.arrayBuffer())
  }catch(error){if(attempt===3)throw error}
 }
}
const model=await loadHands()
if(createHash('sha256').update(model).digest('hex')!==expected)throw Error('Gesture model integrity check failed')
await writeFile(new URL(handModel,out),model)
for(const file of ['index.html','icon.svg','p17.webp','r7.webp','v9.webp','client.js','flight.js','proximity.js','combat.js','supply.js','badge.js','tracker.js','visible.js','player.js','rules.js','segment.tflite','pose.mjs','posenet.bin','posenet.json','pose75.bin','pose75.json','weapons.js','scene.js','effects.js','sound.js','foley.wav','range.js','style.css','barlow-condensed.woff2','teko.woff2','cover.webp']){
 await cp(new URL(file,dir),new URL(file,out))
}
// Self-host pinned inference assets. No external script or image service.
const dep=name=>new URL('./',import.meta.resolve(name+'/package.json'))
const api=dep('@vladmandic/face-api'),wasm=dep('@tensorflow/tfjs-backend-wasm')
const dictionary=new aruco.AR.Dictionary(badgeDictionary)
const badges=Object.entries(badgeIds).map(([seat,id])=>
 '<article>'+dictionary.generateSVG(id)+'<strong>'+seat+'</strong></article>').join('\n')
const sheet=await readFile(new URL('./badge-sheet.html',import.meta.url),'utf8')
await writeFile(new URL('badges.html',out),sheet.replace('<!-- PLAYER BADGES -->',badges))
const station=await readFile(new URL('./station.html',import.meta.url),'utf8')
await writeFile(new URL('station.html',out),station.replace('<!-- STATION -->',dictionary.generateSVG(stationId)))
await cp(new URL('LICENSE.txt',dep('js-aruco2')),new URL('LICENSE-aruco.txt',out))
await cp(new URL('dist/face-api.js',api),new URL('face-api.js',out))
await cp(new URL('LICENSE',api),new URL('LICENSE-face-api.txt',out))
await cp(new URL('./LICENSE-posenet.txt',import.meta.url),new URL('LICENSE-apache.txt',out))
for(const model of ['tiny_face_detector_model','face_landmark_68_tiny_model','face_recognition_model']){
 for(const ext of ['.bin','-weights_manifest.json']){
  const name=model+ext
  await cp(new URL('model/'+name,api),new URL(name,out))
 }
}
for(const kind of ['','-simd','-threaded-simd']){
 const name='tfjs-backend-wasm'+kind+'.wasm'
 await cp(new URL('dist/'+name,wasm),new URL(name,out))
}
// Classic worker supports the runtime's importScripts loader on mobile.
for(const simd of ['','nosimd_'])for(const ext of ['js','wasm']){
 const name='vision_wasm_'+simd+'internal.'+ext
 await cp(new URL(import.meta.resolve('@mediapipe/tasks-vision/'+name)),new URL(name,out))
}
await build({entryPoints:[new URL("pose-worker.js",dir).pathname],outfile:new URL("pose-worker.js",out).pathname,bundle:true,minify:true,format:"iife",target:"es2020"})
await build({entryPoints:[new URL("view.js",dir).pathname],outfile:new URL("view.js",out).pathname,bundle:true,minify:true,format:"esm",target:"es2020"})
await build({entryPoints:[new URL("hand-worker.js",dir).pathname],outfile:new URL("hand-worker.js",out).pathname,bundle:true,minify:true,format:"iife",target:"es2020"})
await build({entryPoints:[new URL("badge-worker.js",dir).pathname],outfile:new URL("badge-worker.js",out).pathname,bundle:true,minify:true,format:"iife",target:"es2020"})
console.log('Built REALM into dist/')
