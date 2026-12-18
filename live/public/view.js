import * as T from 'three'
import {V,PI,group,cyl,palette,surface,batch} from '../src/model.js'
import {steelPlate} from '../src/plate.js'
import {pistol,drawPistol,pistolPalm} from '../src/pistol.js'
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
 const variants=new Map()
 let weapon,compact=false,sidearm=false
 function equip(id){
  if(!variants.has(id)){
   const body=group(root)
   variants.set(id,{body,...(id==='p17'?pistol(body,m):carbine(body,m,id==='v9'))})
   if(lite)simplify(body)
  }
  if(weapon)weapon.body.visible=false
  weapon=variants.get(id);weapon.body.visible=true
  compact=id==='v9';sidearm=id==='p17';resting=null
 }
 const left=hand(root,m,-1),right=hand(root,m,1)
 const palm=pistolPalm(root,m)
 const followL=sleeve(scene,m,true),followR=sleeve(scene,m,false)
 const sky=new T.HemisphereLight(0xe9f6ff,0x846443,1.16)
 const sun=new T.DirectionalLight(0xffe2b9,3.4),edge=new T.DirectionalLight(0xffedce,2.5)
 sun.position.set(-1.5,2,.38);edge.position.set(.6,1,-1.5)
 const burst=new T.PointLight(0xff9933,0,1.1)
 burst.position.set(-.042,.046,-.53);root.add(burst)
 scene.add(sun,edge,sky)
 scene.environment=environment();scene.environmentIntensity=1.05
 const shells=Array.from({length:9},()=>{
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
 // Keep the camera and input responsive when detailed reflections are too
 // expensive. Share cheaper materials across all the moving parts.
 const simple=new Map()
 function simplify(node){
  node.traverse(o=>{
   const mat=o.material
   if(!mat?.isMeshStandardMaterial)return
   if(!simple.has(mat)){
    const light=new T.MeshPhongMaterial({
     color:mat.color,map:mat.map,vertexColors:mat.vertexColors,
     emissive:mat.color.clone().multiplyScalar(.19),
     shininess:8+65*(1-mat.roughness),
     specular:new T.Color().setScalar(.023+.19*mat.metalness)
    })
    simple.set(mat,light)
   }
   o.material=simple.get(mat)
  })
 }
 let lite=false,overloaded=0,resting=null,restAt=0,pressureUntil=0
 let width=0,height=0,round=0,stamp=0,previous=0,quality=1,slow=0,fast=0
 function clear(){
  stamp=previous=slow=fast=0;resting=null
  for(const s of shells){s.born=-Infinity;s.g.visible=false}
 }
 function draw(w,h,t,shot,p,sway,ads,light={power:1,warm:0,side:0},pitch=0,target=null,ray=null,empty=true,toss=0){
  if(!weapon)equip('r7')
  const {mag,bolt,muzzle,port,lens}=weapon
  // Adjust only the 3D pass. The camera and the pose input keep their resolution.
  const elapsed=t-previous
  if(previous&&elapsed>0){
   overloaded=elapsed>65?overloaded+1:Math.max(0,overloaded-1)
   if(elapsed>65)pressureUntil=t+2200
   if(overloaded>=5&&!lite){
    lite=true;quality=.5;width=0
    simplify(scene)
   }
   fast=elapsed<24?fast+1:0
   slow=elapsed>40?slow+1:0
   if((slow>=4&&quality>.5)||(fast>=90&&quality<1)){
    quality=Math.max(.5,Math.min(1,quality+(slow>=4 ? -.25 : .125)))
    width=slow=fast=0
   }
  }
  previous=t
  // On overloaded devices, let the compositor keep the idle weapon in
  // place. Spend the saved frames on the live video and player masks.
  // Always redraw a shot, motion, reload, aim transition or moving plate.
  const idle=!(toss>0&&toss<1)&&(lite||t<pressureUntil)&&!target&&!p&&(ads===0||ads===1)&&(!shot||t-shot>550)&&Math.abs(sway)+Math.abs(pitch)<.035
  if(idle&&resting&&resting.ads===ads&&width===w&&height===h&&t-restAt<540)return resting
  if(width!==w||height!==h){
   width=w;height=h;cam.aspect=w/h;cam.updateProjectionMatrix()
   const base=Math.min(devicePixelRatio,1.7,Math.sqrt(1300000/(w*h)))
   renderer.setPixelRatio(lite?Math.min(base,Math.max(quality*base,Math.min(.84,266/h))):Math.min(base,Math.max(quality*base,Math.min(.85,280/h))))
   renderer.setSize(w,h,false)
  }
  const dt=shot?Math.max(0,t-shot):Infinity
  // Short bolt movement and a longer damped shoulder response.
  const pulse=(1-Math.exp(-dt/4))*Math.exp(-dt/(compact?26:34))
  const kick=Math.max(ray?.kick??0,pulse*(1-(sidearm?.44:.75)*ads)*(compact ? .68 : 1))
  const lateral=ray?.x||0,climb=-(ray?.y||0)
  const roll=ray?.roll||0
  const tilt=ramp(p,0,.23)-ramp(p,.79,1)
  const reach=ramp(p,.018,.17)-ramp(p,.79,.979)
  const pull=ramp(p,.198,.39)-ramp(p,.445,.62)
  const release=empty?ramp(p,.69,.767)-ramp(p,.786,.859):0
  const cycle=ramp(dt,0,compact?12:16)-ramp(dt,compact?14:18,compact?49:63)
  const lift=Math.sin(t*.0022)*.0027*(1-ads)
  palm.visible=sidearm
  if(sidearm){
   drawPistol(root,weapon,left,right,{p,ads,sway,pitch,lift,kick,climb,lateral,roll,cycle,empty})
  }else{
  left.pivot.scale.setScalar(1);right.pivot.scale.setScalar(1)
  const hip=1-ads
  root.position.set(mix(compact ? .164 : .202,0,ads)+.011*sway*hip-.013*tilt+lateral*.47,
   mix(compact?-.202:-.218,-.133,ads)+lift+.005*kick*hip+.006*pitch*hip+.118*tilt+.009*release+climb*.45,
   mix(compact?-.509:-.55,compact?-.465:-.441,ads)+(.038-.018*ads)*kick-.083*tilt)
  root.rotation.set((.164+.013*pitch)*hip+(.071-.052*ads)*kick+.094*tilt+.48*climb,
   (compact ? .245 : .279)*hip+.65*tilt-.5*lateral+.007*kick,
   -.036*hip-1.08*tilt+sway*.045*hip+roll-.023*kick,'YXZ')
  // Bring the support hand around the well, withdraw and replace the magazine,
  // then lift the thumb to release the action and return to the front grip.
  const out= -.55*pull, offset= .028*pull
  const swing=(p<.42 ? -.045 : .045)*Math.sin(pull*PI)
  mag.position.set(offset,out,-.12*pull+swing-(compact ? .012 : 0))
  mag.rotation.set(-.22*pull,.2*pull,-.28*pull)
  const grip=left.pivot
  grip.position.set(-.002-.009*reach-.061*Math.sin(PI*reach)+offset-.009*release,
   .008-.137*reach+out+.105*release,
   mix(compact?-.193:-.261,-.051,reach)-.12*pull+swing+.075*release)
  grip.rotation.set(1.58*reach-.22*pull,-.19*pull+.03,.09-.3*pull-.22*release)
  right.pivot.position.set(.001,-.094,.083)
  right.pivot.rotation.set(1.28,.1,0)
  bolt.position.z=.053*cycle+.063*release
  right.squeeze(cycle)
  }
  if(toss>0&&toss<1){
   // The off hand swings up for the throw and returns to the grip.
   const amount=ramp(toss,0,.28)-ramp(toss,.49,1)
   const lift=ramp(toss,.09,.37)-ramp(toss,.47,.79)
   root.position.y-=.325*amount
   const destination=V(-.19+.106*lift,-.302+.286*lift,-.36-.308*lift)
   root.worldToLocal(destination)
   left.pivot.position.lerp(destination,amount)
   left.pivot.rotation.set(mix(left.pivot.rotation.x,.22,amount),-.48*amount,-.68*amount)
  }
  followL(left.wrist);followR(right.wrist)
  const {power,warm,side}=light
  sun.position.x=-.9+2.55*side
  sun.color.setRGB(1+warm,.89,.781-warm)
  sun.intensity=3.45*power;sky.intensity=1.25*power
  edge.intensity=2.25*power
  scene.environmentIntensity=power
  burst.position.z=sidearm?-.175:compact?-.39:-.538
  burst.intensity=dt<50?(sidearm ? .26 : compact ? .44 : .89)*Math.exp(-dt/16):0
  if(shot>0&&shot!==stamp&&dt<210){
   stamp=shot
   const shell=shells[round++%shells.length]
   port.getWorldPosition(shell.pos)
   shell.born=shot+12
   shell.g.scale.setScalar(sidearm||compact ? .63 : .86)
   shell.vel.set(.97+Math.random()*.51,1.29+Math.random()*.57,.08+Math.random()*.23)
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
  const result={muzzle:project(muzzle,w,h),lens:project(lens,w,h),kick,ads}
  resting=idle?result:null;restAt=t
  return result
 }
 draw.clear=clear;draw.equip=equip
 return draw
}
