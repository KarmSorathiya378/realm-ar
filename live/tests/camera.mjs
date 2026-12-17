import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {motion,illumination,crop} from '../public/scene.js'
import {onTorso} from '../public/pose.mjs'
import {range} from '../public/range.js'

const frame={videoWidth:1280,videoHeight:720}
assert.deepEqual(crop(frame,640,360),[0,0,1280,720])
assert.deepEqual(crop(frame,800,360),[0,72,1280,576])
assert.deepEqual(crop(frame,360,360),[280,0,720,720])
const w=160,h=80
let seed=19
const a=Uint8Array.from({length:w*h},()=>((seed=seed*48271%2147483647)&255))
function translate(dx,dy,occluded=false){
 return Uint8Array.from(a,(_,i)=>{
  const x=i%w,y=Math.floor(i/w)
  if(occluded&&x>58&&x<101)return a[i]
  return a[(y-dy)*w+x-dx]||0
 })
}
assert.deepEqual(motion(a,a,w,h),{x:0,y:0})
assert.deepEqual(motion(a,translate(4,-3),w,h),{x:4,y:-3})
assert.deepEqual(motion(a,translate(-5,2,true),w,h),{x:-5,y:2})
const blank=new Uint8Array(w*h)
assert.equal(motion(blank,blank,w,h),null)
assert.equal(motion(a,blank,w,h),null)
const bright=illumination([200,170,100,255,255,250,210,255],2)
const shadow=illumination([23,25,38,255,2,10,20,255],2)
assert.ok(bright.power>shadow.power&&bright.side>0&&shadow.side<0&&bright.warm>0&&shadow.warm<0)
const lean={x:.4,y:.28,width:.14,hipX:.54,bottom:.75,hipWidth:.09}
assert.equal(onTorso(lean,.39,.33),true)
assert.equal(onTorso(lean,.39,.71),false)
assert.equal(onTorso(lean,.53,.71),true)
assert.equal(onTorso(lean,.4,.21),false)
const solo=range(1000,()=>.5)
assert.equal(solo.falling(1000),null)
solo.fire(1000)
solo.aim(-.05,.02)
assert.equal(solo.falling(1090).fall,.4)
assert.equal(solo.falling(1090).dx,.05)
solo.shift(3000)
assert.equal(solo.falling(4090).fall,.4)
assert.equal(solo.falling(4250),null)
const wav=readFileSync(new URL('../public/foley.wav',import.meta.url))
assert.equal(wav.toString('ascii',0,4),'RIFF')
assert.equal(wav.readUInt32LE(24),44100)
assert.equal(wav.readUInt16LE(22),1)
assert.equal(wav.readUInt16LE(34),16)
assert.ok(wav.length>=44100*2*7.35+44)
for(const time of [0,1.25,2.5,3.75,5.2,5.95,6.9]){
 const start=44+Math.round(time*44100)*2
 assert.ok(wav.subarray(start,start+24000).some(v=>v!==0))
}
console.log('Camera projection, frame motion, light, torso, falling plates and sound bank OK')
