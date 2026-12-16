import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
export function rig(canvas){
 const renderer=canvas.getContext("webgl2",{alpha:true,antialias:true})?new T.WebGLRenderer({canvas,alpha:true,antialias:true}):software(canvas)
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(55,1,.02,4)
 const group=(parent,x=0,y=0,z=0)=>{
  let g=new T.Group();parent.add(g);g.position.set(x,y,z);return g
 }
 const materials=new Map()
 function mesh(g,geo,c,x,y,z){
  if(!materials.has(c))materials.set(c,c[0]==='!'?new T.MeshBasicMaterial({color:c.slice(1)}):new T.MeshStandardMaterial({color:c,metalness:.32,roughness:.46}))
  let m=new T.Mesh(geo,materials.get(c));m.position.set(x,y,z);g.add(m);return m
 }
 function block(g,c,x,y,z,w,h,d,r=.006){
  return mesh(g,new RoundedBoxGeometry(w,h,d,1,r),c,x,y,z)
 }
 const dark='#171e29',steel='#485161',silver='#c0bdb0',light='!#76f5ff',orange='#ff5313',rubber='#0d1018'
 const root=group(scene),body=group(root),cell=group(root),hand=group(root)
 block(body,dark,0,0,0,.115,.115,.42,.023)
 block(body,steel,0,.015,-.17,.128,.115,.21,.024)
 block(body,rubber,0,-.046,-.07,.095,.064,.34)
 block(body,silver,0,.033,.07,.126,.09,.214,.018)
 block(body,dark,0,.03,.156,.105,.077,.07,.014)
 block(body,light,0,.04,.192,.07,.008,.004)
 for(let i=0;i<5;i++)block(body,steel,0,.079,.004+i*.026,.06,.006,.014)
 for(let s of [-1,1]){
  block(body,orange,s*.061,.014,.07,.012,.033,.177)
  block(body,light,s*.066,.026,-.14,.006,.012,.155)
  for(let i=0;i<5;i++)block(body,dark,s*.064,.052,-.18+.025*i,.009,.023,.012).rotation.x=.4
  block(body,steel,s*.041,.089,.115,.018,.037,.024).rotation.z=-s*.23
  block(body,light,s*.044,.096,.128,.011,.011,.004)
 }
 for(let i=0;i<4;i++){
  let ring=mesh(body,new T.TorusGeometry(.047,.009,8,20),i%2?light:dark,0,.02,-.28-i*.023)
  ring.scale.y=1.1
 }
 block(body,dark,0,.082,-.214,.016,.023,.022)
 block(body,light,0,.093,-.202,.01,.009,.005)
 block(cell,orange,-.063,-.003,-.049,.043,.065,.132,.012)
 for(let i=0;i<3;i++)block(cell,light,-.086,0,-.09+.03*i,.004,.011,.018)
 function glove(parent,s){
  block(parent,rubber,0,0,0,.101,.103,.112,.035)
  block(parent,steel,.034*s,0,.01,.042,.081,.093,.02)
  for(let i=0;i<4;i++){
   const y=.038-i*.024
   block(parent,dark,-.02*s,y,-.054,.091,.022,.04,.011)
   block(parent,steel,-.05*s,y,-.035,.027,.021,.045,.009)
  }
  block(parent,dark,-.036*s,.044,.001,.043,.037,.106,.015).rotation.y=-s*.47
  block(parent,orange,.05*s,.002,.02,.014,.048,.016)
 }
 glove(hand,-1)
 const right=group(root,.015,-.091,.109);glove(right,1)
 const arm=(s)=>{
  const g=group(scene)
  for(let i=0;i<7;i++){
   let m=mesh(g,new T.CylinderGeometry(.056+i*.004,.063+i*.004,.068,12),[rubber,orange,steel,dark,dark,steel,rubber][i],0,0,i*.059)
   m.rotation.x=Math.PI/2
  }
  block(g,steel,0,.073,.225,.1,.021,.188)
  block(g,light,0,.086,.2,.058,.006,.012)
  return g
 }
 const leftArm=arm(-1),rightArm=arm(1)
 const key=new T.DirectionalLight(0xffe0b6,3.1);key.position.set(-1,3,1)
 const rim=new T.DirectionalLight(0xb2e6ff,3);rim.position.set(1,1,-3)
 const flash=new T.PointLight(0x48eeff,0,1)
 flash.position.set(0,.1,-.36);body.add(flash)
 scene.add(key,rim,new T.HemisphereLight(0xe6f5ff,0x654330,1.4))
 const pos=new T.Vector3()
 function follow(g,h,s){
  h.getWorldPosition(pos);g.position.copy(pos);g.lookAt(s*.34,-.39,-.02)
 }
 return (w,h,t,kick,reload,sway)=>{
  if(camera.aspect!==w/h||canvas.clientWidth!==w||!canvas.dataset.on||canvas.dataset.on!==w+'x'+h){
   camera.aspect=w/h;camera.updateProjectionMatrix()
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setSize(w,h,false);canvas.dataset.on=w+'x'+h
  }
  const a=Math.sin(Math.PI*reload),swap=Math.sin(Math.PI*reload)**4,wide=Math.min(1,w/h)
  root.position.set(.136*wide+Math.sin(t*1.9)*.004+sway*.018,-.193+Math.cos(t*2.7)*.004+kick*.023+a*.025,-.55+kick*.046)
  root.rotation.set(.109+kick*.112+a*.49,.203*wide+a*.3,-.028-a*.66+sway*.045)
  hand.position.set(-.078-swap*.093,-.064-swap*.24,-.114+swap*.078)
  hand.rotation.set(-.25+swap*.9,-.19,.26-swap*.55)
  cell.position.set(-swap*.1,-swap*.243,swap*.08)
  body.position.z=kick*.018;flash.intensity=kick*.8
  follow(leftArm,hand,-1);follow(rightArm,right,1)
  renderer.render(scene,camera)
 }
}

// A painter's algorithm for the near-field view model on browsers without WebGL2.
function software(canvas){
 const ctx=canvas.getContext('2d')
 let ratio=1,prev=0
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3()
 const key=new T.Vector3(-.45,.84,.35).normalize()
 return {
  setPixelRatio(v){ratio=Math.min(1.25,v)},
  setSize(w,h){canvas.width=w*ratio;canvas.height=h*ratio;prev=0},
  render(scene,camera){
   if(performance.now()-prev<33)return
   prev=performance.now()
   const x=canvas.width/2,y=canvas.height/2,f=y*camera.projectionMatrix.elements[5],faces=[]
   scene.updateMatrixWorld()
   scene.traverse(m=>{
    if(!m.isMesh)return
    const pos=m.geometry.attributes.position,idx=m.geometry.index,col=m.material.color
    const vertices=[]
    for(let i=0;i<pos.count;i++)vertices.push(new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld))
    for(let i=0;i<(idx?idx.count:pos.count);i+=3){
     a.copy(vertices[idx?idx.getX(i):i]);b.copy(vertices[idx?idx.getX(i+1):i+1]);c.copy(vertices[idx?idx.getX(i+2):i+2])
     if(Math.max(a.z,b.z,c.z)>-.02)continue
     n.subVectors(b,a).cross(c.clone().sub(a)).normalize()
     if(n.dot(a)>=0)continue
     let k=m.material.isMeshBasicMaterial?1:.38+Math.max(0,n.dot(key))*1.2
     let paint=col.clone().multiplyScalar(k).getStyle()
     faces.push([a.z+b.z+c.z,paint,x-f*a.x/a.z,y+f*a.y/a.z,x-f*b.x/b.z,y+f*b.y/b.z,x-f*c.x/c.z,y+f*c.y/c.z])
    }
   })
   faces.sort((a,b)=>a[0]-b[0])
   ctx.clearRect(0,0,x*2,y*2);ctx.lineWidth=.85
   for(const [,color,ax,ay,bx,by,cx,cy] of faces){
    ctx.strokeStyle=ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.lineTo(cx,cy);ctx.closePath();ctx.fill();ctx.stroke()
   }
  }
 }
}
