import * as T from 'three'
import {group,cyl,add,batch,surface,PI} from './model.js'

// The dimensions of the mesh are expressed in target radii. The front face
// sits on the projection plane used by range.tick() and the timer arc.
export function steelPlate(scene,m,camera){
 const plate=group(scene)
 const orange=new T.MeshStandardMaterial({
  color:0xf94c13,emissive:0x711501,roughness:.51,metalness:.25,map:m.steel.map
 })
 const face=surface(512,512,(c,w,h)=>{
  c.translate(w/2,h/2)
  const circle=(r,color)=>{
   c.beginPath();c.arc(0,0,r,0,2*PI);c.fillStyle=color;c.fill()
  }
  for(const [r,color] of [[256,'#172331'],[247,'#e6e2da'],[230,'#203040'],[213,'#101b25'],
    [189,'#fff4e2'],[170,'#ece3cf'],[147,'#2b3e4b'],[139,'#142029'],[111,'#ffffff']])circle(r,color)
  for(let i=0;i<24;i++){
   c.rotate(PI/12)
   c.fillStyle='#dfebee';c.fillRect(-3,-224,6,i%3?11:24)
  }
  for(let k=0;k<2400;k++){
   const x=Math.random()*512-256,y=Math.random()*512-256
   c.fillStyle=k%3?'#10111b49':'#f0f1df52'
   c.fillRect(x,y,Math.random()**3*7+1,Math.random()*3+1)
  }
 })
 const enamel=new T.MeshStandardMaterial({map:face,roughness:.62,metalness:.17,emissiveMap:face,emissive:0x252525})
 enamel.userData.keepUV=true
 cyl(plate,m.graphite,0,0,-.13,1,.2,'z',64)
 cyl(plate,m.steel,0,0,-.04,1,.065,'z',64,.96)
 add(plate,new T.CircleGeometry(.95,64),enamel,0,0,0)
 cyl(plate,m.black,0,0,.015,.4,.027,'z',48)
 cyl(plate,orange,0,0,.047,.38,.054,'z',48,.36)
 cyl(plate,m.paint,0,0,.075,.087,.008,'z',24)
 for(let i=0;i<4;i++){
  const a=i*PI/2+PI/4,x=.777*Math.sin(a),y=.777*Math.cos(a)
  cyl(plate,m.steel,x,y,.012,.059,.028,'z',8)
  cyl(plate,m.black,x,y,.03,.028,.012,'z',6)
 }
 batch(plate)
 plate.visible=false
 const depth=2.25,frustum=2*depth*Math.tan(camera.fov*PI/360)
 return (target,t)=>{
  plate.visible=!!target
  if(!target)return
  const {r,dx,dy,fall=0}=target
  plate.scale.setScalar(frustum*r)
  plate.position.set(frustum*dx,frustum*(-dy+.14*fall-.42*fall*fall),-depth-fall*.47)
  plate.rotation.set(.061*Math.cos(t*.003)-3.5*fall,.16*Math.sin(t*.004)+1.26*fall,.06*Math.sin(t*.0035)+fall*.55)
 }
}
