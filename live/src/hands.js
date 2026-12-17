import {batch,group,loft,box,oval,stroke,V,cyl,PI} from './model.js'

// The grip encloses a local Z axis. A continuous palm, thumb saddle and
// tapered, curled phalanges keep the hands solid as they turn in profile.
export function hand(parent,m,d){
 const pivot=group(parent),g=group(pivot),finger=group(pivot)
 const X=a=>d*a
 loft(g,m.leather,[
  [X(.038),-.018,-.052,.002,.002],
  [X(.046),-.016,-.045,.014,.025],
  [X(.05),-.018,-.03,.019,.035],
  [X(.05),-.019,.006,.023,.039],
  [X(.052),-.021,.037,.022,.039],
  [X(.055),-.022,.055,.019,.031],
  [X(.047),-.03,.064,.008,.012]
 ],22)
 // Ball of the thumb and padded back.
 oval(g,m.leather,X(.045),-.003,.021,.024,.032,.042)
 oval(g,m.guard,X(.066),-.017,.01,.012,.037,.047)
 for(let i=0;i<4;i++){
  const z=-.039+i*.024, k=1-i*.052
  const r=.013*k
  const path=[
   [.06,-.021,z,.013,.014],[.055,-.037,z,.014,.015],
   [.045,-.047,z,r,.014],[.028,-.051,z,r,.013],
   [.009,-.051,z-.001,r,.012],[-.01,-.05,z-.002,r,.012],
   [-.026*k,-.044,z-.003,r,.011],[-.037*k,-.032,z-.004,r,.011],
   [-.044*k,-.015,z-.004,.011,.012],[-.044*k,-.009,z-.004,.009,.009],
   [-.044*k,-.005,z-.004,.003,.003]
  ]
  if(d>0&&i===0){
   path.splice(3,8,[.026,-.05,z,.012,.012],[.009,-.045,z,.012,.012],[0,-.03,z,.011,.011],[0,-.02,z,.004,.004])
  }
  loft(i===0&&d>0?finger:g,m.leather,path.map(([x,y,z,a,b])=>[X(x),y,z,a,b]),12,V(0,0,1))
  oval(g,m.rubber,X(.063),-.038,z,.015,.017,.012)
  oval(g,m.guard,X(.07),-.035,z,.01,.013,.009)
  for(let j=0;j<3;j++){
   oval(g,m.guard,X(.04-j*.009),-.056,z,.0025,.003,.01)
  }
  stroke(g,m.welt,.00073,[[X(.074),-.032,z],[X(.079),-.02,z+.002],[X(.075),-.006,z+.006]],4)
 }
 loft(g,m.leather,[
  [X(.054),-.002,.041,.014,.017],[X(.061),.009,.025,.018,.02],
  [X(.06),.023,.009,.018,.019],[X(.055),.03,-.008,.016,.017],
  [X(.049),.033,-.022,.015,.016],[X(.044),.034,-.041,.015,.014],
  [X(.044),.033,-.052,.012,.011],[X(.044),.033,-.058,.004,.004]
 ],16,V(d,0,0))
 oval(g,m.guard,X(.053),.04,-.035,.011,.011,.021).rotation.y=d*.25
 stroke(g,m.welt,.001,[[X(.072),.009,.027],[X(.07),.023,.006],[X(.064),.034,-.014],[X(.059),.037,-.04]])
 for(let j=0;j<3;j++)oval(g,m.guard,X(.065),.028,.005-j*.006,.004,.009,.002)
 batch(g)
 return {pivot,wrist:group(pivot,X(.061),-.008,.041),squeeze(v){
  finger.rotation.z=-.072*v;finger.position.y=.005*v
 }}
}
export function sleeve(scene,m,left){
 const arm=group(scene),g=group(arm)
 loft(g,m.guard,[[0,0,-.017,.013,.016],[0,0,0,.032,.029],[0,0,.034,.041,.034],[0,0,.068,.039,.04]],18)
 const sections=[]
 for(let i=0;i<25;i++){
  const z=.061+i*.016
  const r=.045+.0015*i+Math.sin(i*1.9)*.0037
  sections.push([.002*Math.sin(i),.001*Math.cos(i),z,r*.98,r])
 }
 loft(g,m.fatigue,sections,26,V(1,0,0),.048)
 for(let i=0;i<6;i++){
  const z=.1+i*.046
  const r=.054+.004*i
  const fold=group(g,0,0,z)
  fold.rotation.set(Math.sin(i)*.21,.18*Math.cos(i*1.6),0)
  loft(fold,i%3?m.cloth:m.fatigue,[[0,0,-.017,r-.01,r-.004],[0,0,-.004,r,r],[0,0,.006,r+.002,r+.003],[0,0,.018,r-.007,r-.005]],24,V(1,0,0),.046)
 }
 cyl(g,m.cuff,0,0,.05,.047,.054,'z',28,.04)
 for(let j=0;j<5;j++)cyl(g,m.rubber,0,0,.03+.008*j,.042+j*.001,.003,'z',28)
 cyl(g,m.strap,0,0,.083,.055,.031,'z',28,.053)
 for(let i=0;i<2;i++)cyl(g,m.guard,0,0,.07+.024*i,.055,.002,'z',28)
 if(left){
  const w=group(g,0,.051,.086)
  cyl(w,m.rubber,0,0,0,.035,.014,'y',28)
  cyl(w,m.frame,0,.009,0,.032,.008,'y',32)
  cyl(w,m.black,0,.014,0,.027,.005,'y',32)
  for(let i=0;i<12;i++){
   const f=PI*i/6
   box(w,m.paint,.022*Math.sin(f),.017,.022*Math.cos(f),.0018,.001,.005,0).rotation.y=f
  }
  box(w,m.paint,.006,.018,0,.017,.001,.002,0)
  box(w,m.red,0,.018,.009,.002,.001,.023,0)
 }
 batch(g)
 const elbow=V(left?-.43:.4,-.39,-.17)
 return wrist=>{
  wrist.getWorldPosition(arm.position)
  arm.lookAt(elbow)
  arm.rotateZ(left?-.42:.4)
 }
}
