import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export const V=(...xyz)=>new T.Vector3(...xyz)
export const PI=Math.PI
export function group(parent,x=0,y=0,z=0){
 const g=new T.Group()
 parent.add(g)
 g.position.set(x,y,z)
 return g
}
export function surface(w,h,paint){
 const a=document.createElement('canvas')
 a.width=w;a.height=h
 paint(a.getContext('2d'),w,h)
 const tex=new T.CanvasTexture(a)
 tex.colorSpace=T.SRGBColorSpace
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.anisotropy=4
 return tex
}
function finish(type){
 let seed=89261
 function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
 return surface(256,256,(ctx,w,h)=>{
  const img=ctx.createImageData(w,h)
  for(let i=0;i<w*h;i++){
   const x=i%w,y=i>>8
   const fabric=type==='canvas'?Math.sin((x+2*y)*1.57)*34+Math.sin((x-y)*1.57)*21:
    type==='hide'?18*Math.sin((x+y)*.79)*Math.cos((y-x)*.79):type==='steel'?5*Math.sin(x*3.11):0
   let value=Math.round(218+(rnd()-.5)*(type==='steel'?30:45)+fabric)
   img.data.set([value,value,value,255],i*4)
  }
  ctx.putImageData(img,0,0)
  if(type==='steel')for(let i=0;i<650;i++){
   const x=rnd()*w,y=rnd()*h
   ctx.strokeStyle=rnd()>.32?'#fff8':'#2224';ctx.lineWidth=rnd()*.9+.12
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+rnd()**4*27,y+rnd()*4-2);ctx.stroke()
  }
  for(let i=0;i<90;i++){
   const x=rnd()*w,y=rnd()*h,r=rnd()*24+4
   const g=ctx.createRadialGradient(x,y,0,x,y,r)
   g.addColorStop(0,rnd()>.4?'#fff2':'#12141618');g.addColorStop(1,'#4440')
   ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r)
  }
 })
}
export function palette(){
 const steel=finish('steel'),cloth=finish('canvas'),hide=finish('hide')
 const mat=(color,metalness=.64,roughness=.42,map=steel)=>new T.MeshStandardMaterial({color,metalness,roughness,map,roughnessMap:map})
 const fabric=(c)=>mat(c,.03,.96,cloth)
 const grain=(c)=>mat(c,.04,.84,hide)
 return {
  dark:mat(0x181e22,.52,.53),frame:mat(0x515961,.7,.52),graphite:mat(0x373f48,.68,.52),steel:mat(0x777e83,.78,.36),
  ember:mat(0xe86025,.39,.35),ice:mat(0x87f6fd,.45,.31),blue:mat(0x128fa6,.56,.45),
  bronze:mat(0x78664d,.52,.52),sand:mat(0xa0927e,.3,.66),brass:mat(0xffbe51,.78,.27),copper:mat(0xc1743d,.72,.3),
  black:mat(0x0d1115,.15,.77),rubber:mat(0x282729,.08,.88,hide),grip:mat(0x504a42,.09,.8,hide),
  leather:grain(0x333537),guard:grain(0x47494a),cloth:fabric(0x383e43),
  fatigue:fabric(0x252c31),cuff:fabric(0x212427),welt:fabric(0x8b8374),strap:mat(0x49556a,.6,.35),
  glass:new T.MeshBasicMaterial({color:0x339b9c,opacity:.13,transparent:true,depthWrite:false}),
  paint:mat(0xe2d5b2,.14,.78),red:new T.MeshBasicMaterial({color:0xff4717,toneMapped:false})
 }
}
export function add(g,geom,m,x=0,y=0,z=0){
 const obj=new T.Mesh(geom,m)
 obj.position.set(x,y,z)
 g.add(obj)
 return obj
}
export function box(g,m,x,y,z,w,h,d,edge=.0012){
 // Subpixel bevels waste vertex bandwidth on the vent inserts, tiny grip
 // ribs and rail highlights. Keep them on the receiver and other large parts.
 if(Math.min(w,h,d)<.0045||edge<.0011)edge=0
 return add(g,edge?new RoundedBoxGeometry(w,h,d,1,edge):new T.BoxGeometry(w,h,d),m,x,y,z)
}
export function cyl(g,m,x,y,z,r,d,axis='z',n=20,r2=r){
 const obj=add(g,new T.CylinderGeometry(r,r2,d,n),m,x,y,z)
 if(axis==='z')obj.rotation.x=PI/2
 if(axis==='x')obj.rotation.z=-PI/2
 return obj
}
export function oval(g,m,x,y,z,w,h,d){
 const a=add(g,new T.SphereGeometry(1,14,10),m,x,y,z)
 a.scale.set(w,h,d)
 return a
}
export function stroke(g,m,r,points,n=7){
 return add(g,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v=>V(...v))),points.length*3,r,n,false),m)
}
// Sweep elliptical sections along an arbitrary path, using parallel transport to
// keep the cross section stable around bent knuckles and the heel of the hand.
export function loft(g,m,rings,n=16,axis=V(1,0,0),fold=0){
 const centers=rings.map(v=>V(...v))
 const positions=[],uv=[],indices=[]
 let a=axis.clone()
 for(let i=0;i<rings.length;i++){
  const c=centers[i],t=centers[Math.min(i+1,rings.length-1)].clone().sub(centers[Math.max(0,i-1)]).normalize()
  a.addScaledVector(t,-t.dot(a)).normalize()
  const b=V().crossVectors(t,a)
  for(let j=0;j<=n;j++){
   const f=2*PI*j/n,r=1+fold*(Math.sin(6*f+i*.71)+.53*Math.cos(4*f-i*.82))
   const p=c.clone().addScaledVector(a,Math.cos(f)*rings[i][3]*r).addScaledVector(b,Math.sin(f)*rings[i][4]*r)
   positions.push(...p.toArray());uv.push(j/n,i/(rings.length-1))
   const k=i*(n+1)+j
   if(i&&j)indices.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(indices);geo.computeVertexNormals()
 return add(g,geo,m)
}
// Batch rigid pieces once. Only the wrist, fingers' grip, bolt and other moving
// assemblies need separate transforms at runtime.
export function batch(g){
 g.updateWorldMatrix(true,true)
 const inv=g.matrixWorld.clone().invert(),byMaterial=new Map()
 g.traverse(o=>{
  if(!o.isMesh)return
  const geo=(o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone())
  geo.applyMatrix4(inv.clone().multiply(o.matrixWorld))
  const {position:p,normal:n,uv}=geo.attributes
  if(o.material.isMeshStandardMaterial&&!o.material.userData.keepUV){
   const freq=o.material.metalness>.2?5:12
   for(let i=0;i<p.count;i++){
    const x=Math.abs(n.getX(i)),y=Math.abs(n.getY(i)),z=Math.abs(n.getZ(i))
    uv.setXY(i,(x>y&&x>z?p.getZ(i):p.getX(i))*freq,(y>z&&y>x?p.getZ(i):p.getY(i))*freq)
   }
  }
  if(!byMaterial.has(o.material))byMaterial.set(o.material,[])
  byMaterial.get(o.material).push(geo)
  o.geometry.dispose()
 })
 g.clear()
 for(const [m,arr] of byMaterial){
  const geo=mergeGeometries(arr)
  if(m.isMeshStandardMaterial&&!m.userData.keepUV){
   // Bake a subtle worn rim on bevels and darken the lower-facing recesses.
   // Vertex colors add no texture samples or extra passes to the phone GPU.
   const n=geo.attributes.normal,p=geo.attributes.position
   const colors=new Float32Array(n.count*3)
   for(let i=0;i<n.count;i++){
    const y=n.getY(i)
    const bevel=1-Math.max(Math.abs(n.getX(i)),Math.abs(y),Math.abs(n.getZ(i)))
    const wear=m.metalness>.4?bevel*(.62+1.45*Math.abs(Math.sin(p.getZ(i)*357+p.getX(i)*185))):0
    const ao=.83+Math.min(0,y)*.23+.13*Math.max(0,y)
    colors[3*i]=colors[3*i+1]=colors[3*i+2]=ao+wear
   }
   m.vertexColors=true;geo.setAttribute('color',new T.BufferAttribute(colors,3))
  }
  add(g,geo,m)
  arr.forEach(a=>a.dispose())
 }
 return g
}
export function label(g,text,x,y,z,w,h,side=false){
 const map=surface(512,96,c=>{
  c.fillStyle='#f1e8cf';c.font='bold 70px monospace';c.textAlign='center'
  c.fillText(text,256,72,490)
 })
 const badge=add(g,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,opacity:.77,depthWrite:false}),x,y,z)
 if(side)badge.rotation.y=-PI/2
 return badge
}
