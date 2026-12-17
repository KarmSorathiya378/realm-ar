import * as T from 'three'
import {V,PI,group,cyl,palette,surface,batch} from '../src/model.js'
import {steelPlate} from '../src/plate.js'
import {carbine} from '../src/carbine.js'
import {hand,sleeve} from '../src/hands.js'

const mix=(a,b,p)=>a+(b-a)*p
function ramp(v,a,b){
 const f=Math.min(1,Math.max(0,(v-a)/(b-a)))
 return f*f*(3-2*f)
}
function environment(){
 const tex=surface(512,256,(c,w,h)=>{
  const sky=c.createLinearGradient(0,0,0,h)
  for(const [a,b] of [[0,'#a5bdd8'],[.41,'#eaf5ff'],[.48,'#fff3d4'],[.51,'#242727'],[.6,'#504e45'],[1,'#8b7c68']])sky.addColorStop(a,b)
  c.fillStyle=sky;c.fillRect(0,0,w,h)
  c.fillStyle='#2e343b'
  for(const x of [27,141,300,325,400])c.fillRect(x,100,23,69)
  c.fillStyle='#fff9d9';c.fillRect(45,38,58,84)
 })
 tex.mapping=T.EquirectangularReflectionMapping
 return tex
}

export function rig(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
 renderer.setClearColor(0,0)
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(54,1,.01,5)
 const m=palette(),root=group(scene),plate=steelPlate(scene,m,cam)
 const {mag,bolt,muzzle,port,lens}=carbine(root,m)
 const left=hand(root,m,-1),right=hand(root,m,1)
 const followL=sleeve(scene,m,true),followR=sleeve(scene,m,false)
 const sky=new T.HemisphereLight(0xe9f6ff,0x846443,1.16)
 const sun=new T.DirectionalLight(0xffe2b9,3.4),edge=new T.DirectionalLight(0xffedce,2.5)
 sun.position.set(-1.5,2,.38);edge.position.set(.6,1,-1.5)
 const burst=new T.PointLight(0xff9933,0,1.1)
 burst.position.set(-.042,.046,-.53);root.add(burst)
 scene.add(sun,edge,sky)
 scene.environment=environment();scene.environmentIntensity=1.05
 const shells=Array.from({length:5},()=>{
  const g=group(scene)
  cyl(g,m.brass,0,0,0,.006,.035,'z',14,.0055)
  cyl(g,m.brass,0,0,.019,.0064,.002)
  cyl(g,m.black,0,0,-.018,.0046,.001)
  cyl(g,m.copper,0,0,.0203,.0028,.001)
  batch(g);g.visible=false
  return {g,born:-Infinity,pos:V(),vel:V()}
 })
 const at=V()
 function project(node,w,h){
  node.getWorldPosition(at).project(cam)
  return {x:(at.x+1)*w*.5,y:(1-at.y)*h*.5}
 }
 let width=0,height=0,round=0,stamp=0,previous=0,quality=1,slow=0,fast=0
 function clear(){
  stamp=previous=slow=fast=0
  for(const s of shells){s.born=-Infinity;s.g.visible=false}
 }
 function draw(w,h,t,shot,p,sway,ads,light={power:1,warm:0,side:0},pitch=0,target=null){
  // Adjust only the 3D pass. The camera and the pose input keep their resolution.
  const elapsed=t-previous
  if(previous&&elapsed>0){
   fast=elapsed<21?fast+1:0
   slow=elapsed>40?slow+1:0
   if((slow>=4&&quality>.5)||(fast>=90&&quality<1)){
    quality=Math.max(.5,Math.min(1,quality+(slow>=4 ? -.25 : .125)))
    width=slow=fast=0
   }
  }
  previous=t
  if(width!==w||height!==h){
   width=w;height=h;cam.aspect=w/h;cam.updateProjectionMatrix()
   renderer.setPixelRatio(quality*Math.min(devicePixelRatio,1.7,Math.sqrt(1600000/(w*h))))
   renderer.setSize(w,h,false)
  }
  const dt=shot?Math.max(0,t-shot):Infinity
  const impulse=dt<310?(1-Math.exp(-dt/7))*Math.exp(-dt/74)*Math.cos((dt-32)*.017):0
  const kick=impulse*(1-.63*ads)
  const tilt=ramp(p,0,.23)-ramp(p,.79,1)
  const reach=ramp(p,.018,.17)-ramp(p,.79,.979)
  const pull=ramp(p,.198,.39)-ramp(p,.445,.62)
  const release=ramp(p,.69,.767)-ramp(p,.786,.859)
  const cycle=ramp(dt,0,26)-ramp(dt,26,79)
  const lift=Math.sin(t*.0022)*.0027*(1-ads)
  root.position.set(mix(.161,0,ads)+.013*sway*(1-ads)-.013*tilt,
   mix(-.197,-.133,ads)+lift+.014*kick+.006*pitch*(1-ads)+.122*tilt+.01*release,
   mix(-.525,-.466,ads)+.044*kick-.082*tilt)
  root.rotation.set((.192+.014*pitch)*(1-ads)+.092*kick+.085*tilt,.334*(1-ads)+.64*tilt+.011*kick,
   -.04*(1-ads)-1.09*tilt+sway*.048*(1-ads)-.026*kick,'YXZ')
  // Bring the support hand around the well, withdraw and replace the magazine,
  // then lift the thumb to release the action and return to the front grip.
  const out= -.55*pull, offset= .028*pull
  const swing=(p<.42 ? -.045 : .045)*Math.sin(pull*PI)
  mag.position.set(offset,out,-.12*pull+swing)
  mag.rotation.set(-.22*pull,.2*pull,-.28*pull)
  const grip=left.pivot
  grip.position.set(-.002-.009*reach-.061*Math.sin(PI*reach)+offset-.009*release,
   .008-.137*reach+out+.105*release,
   -.235+.184*reach-.12*pull+swing+.075*release)
  grip.rotation.set(1.58*reach-.22*pull,-.19*pull+.03,.09-.3*pull-.22*release)
  right.pivot.position.set(.001,-.094,.083)
  right.pivot.rotation.set(1.28,.1,0)
  bolt.position.z=.053*cycle+.063*release
  followL(left.wrist);followR(right.wrist)
  const {power,warm,side}=light
  sun.position.x=-.9+2.55*side
  sun.color.setRGB(1+warm,.89,.781-warm)
  sun.intensity=3.45*power;sky.intensity=1.25*power
  edge.intensity=2.25*power
  scene.environmentIntensity=power
  burst.intensity=dt<65?1.08*Math.exp(-dt/21):0
  if(shot>0&&shot!==stamp&&dt<210){
   stamp=shot
   const shell=shells[round++%shells.length]
   port.getWorldPosition(shell.pos)
   shell.born=shot+18
   shell.vel.set(1.14+Math.random()*.63,1.68+Math.random()*.48,.24+Math.random()*.3)
  }
  for(const {g,born,pos,vel} of shells){
   const u=(t-born)/1000
   g.visible=u>=0&&u<.52
   if(!g.visible)continue
   g.position.copy(pos).addScaledVector(vel,u)
   g.position.y-=5.65*u*u
   g.rotation.set(u*28,.9+u*39,u*18)
  }
  plate(target,t)
  renderer.render(scene,cam)
  return {muzzle:project(muzzle,w,h),lens:project(lens,w,h),kick}
 }
 draw.clear=clear
 return draw
}
