import {batch,group,box,cyl,stroke,label,loft,V,PI} from './model.js'

// P17. The slide, frame and magazine are separate rigid assemblies.
// The open rear notch and front bead share the optical axis at y=.064.
export function pistol(root,m){
 const frame=group(root),bolt=group(root),mag=group(root),port=group(root,.028,.031,-.006)
 const slide=group(bolt),grip=group(frame,0,-.014,.052),stack=group(mag,0,-.014,.052)
 grip.rotation.x=stack.rotation.x=-.22

 box(frame,m.dark,0,-.005,-.031,.054,.034,.22,.007)
 box(frame,m.rubber,0,-.014,.046,.063,.039,.108,.009)
 box(frame,m.black,0,.005,-.027,.059,.006,.249)
 box(frame,m.graphite,0,-.02,-.103,.044,.009,.079)
 for(let j=0;j<4;j++)box(frame,m.black,0,-.023,-.13+.017*j,.05,.009,.008)
 // Sculpted polymer grip, flared magazine well and checkered panels.
 box(grip,m.rubber,0,-.079,0,.057,.161,.081,.012)
 box(grip,m.dark,0,-.081,.033,.049,.15,.025,.011)
 box(grip,m.graphite,0,-.152,0,.063,.018,.089,.005)
 box(grip,m.black,0,-.162,0,.058,.006,.081)
 for(const s of [-1,1]){
  box(grip,m.guard,s*.028,-.091,.001,.005,.102,.058,.002)
  for(let j=0;j<17;j++){
   box(grip,m.rubber,s*.031,-.139+.006*j,0,.002,.002,.052,0).rotation.x=s*.16
  }
  box(grip,m.dark,s*.031,-.072,0,.003,.024,.022,.001)
  cyl(grip,m.frame,s*.031,-.036,-.025,.008,.005,'x',16)
  box(frame,m.frame,s*.031,-.004,.021,.004,.013,.037,.002)
  for(let j=0;j<4;j++)box(frame,m.black,s*.033,-.004,.012+.006*j,.002,.009,.002,0)
  cyl(frame,m.steel,s*.029,-.006,-.024,.003,.003,'x')
 }
 stroke(frame,m.dark,.006,[[0,-.016,-.065],[0,-.052,-.06],[0,-.061,-.046],[0,-.061,.016],[0,-.041,.024]])
 stroke(frame,m.frame,.005,[[0,-.016,-.018],[0,-.033,-.011],[0,-.051,-.027]])
 box(stack,m.graphite,0,-.09,0,.043,.163,.061,.005)
 box(stack,m.black,0,-.176,0,.061,.016,.091,.005)
 box(stack,m.frame,0,-.184,0,.054,.003,.08)
 for(let i=0;i<7;i++)cyl(stack,m.black,0,-.052-.015*i,.031,.003,.002)
 cyl(stack,m.brass,0,-.009,.002,.009,.048)
 cyl(stack,m.copper,0,-.009,-.027,.009,.014,'z',12,.003)
 // Recessed barrel, moving slide and ejection window.
 cyl(frame,m.steel,0,.028,-.109,.017,.135,'z',28)
 cyl(frame,m.black,0,.028,-.177,.012,.002,'z',28)
 box(slide,m.graphite,0,.029,-.035,.062,.046,.273,.006)
 box(slide,m.dark,0,.049,-.034,.049,.009,.265,.003)
 box(slide,m.black,.009,.053,-.028,.037,.003,.065)
 box(slide,m.steel,.009,.055,-.026,.032,.002,.056)
 box(slide,m.black,.031,.037,-.028,.002,.023,.063)
 box(slide,m.bronze,.032,.04,-.027,.002,.014,.056)
 for(const s of [-1,1]){
  for(const [z,n] of [[.03,9],[-.157,5]])for(let j=0;j<n;j++){
   box(slide,m.dark,s*.031,.028,z+j*.007,.002,.034,.004,0).rotation.x=-.26
   box(slide,m.frame,s*.0315,.028,z+j*.007-.002,.001,.034,.001,0).rotation.x=-.26
  }
  box(slide,m.frame,s*.028,.047,-.035,.003,.003,.256).rotation.z=-s*PI/4
 }
 label(slide,'R E A L M   /   P17',-.0312,.029,-.055,.072,.012,true)
 box(slide,m.black,0,.026,.102,.047,.037,.006,.003)
 box(slide,m.dark,0,.028,.106,.036,.029,.003)
 for(let j=0;j<6;j++)box(slide,m.graphite,0,.016+j*.004,.108,.03,.001,.001,0)
 // Fixed metallic backstrap below the slide.
 box(frame,m.bronze,0,-.003,.105,.028,.03,.019,.003).rotation.x=-.24
 box(frame,m.copper,0,-.012,.116,.025,.004,.004)
 box(slide,m.black,0,.055,.081,.058,.008,.025)
 for(const d of [-1,1]){
  box(slide,m.dark,.019*d,.062,.082,.018,.015,.022,.002)
  cyl(slide,m.paint,.016*d,.063,.0935,.0025,.001)
 }
 box(slide,m.black,0,.059,-.151,.011,.013,.021,.002)
 cyl(slide,m.ember,0,.063,-.14,.0026,.002)
 batch(frame);batch(slide);batch(mag)
 return {mag,bolt,port,muzzle:group(root,0,.028,-.178),lens:group(root,0,.064,.081)}
}

// The thumb web wraps the backstrap. Follow the fixed shooting hand
// while the other hand breaks contact to reach for a new magazine.
export function pistolPalm(root,m){
 const g=group(root)
 loft(g,m.leather,[
  [.018,-.021,.101,.008,.005],[.004,-.03,.112,.029,.012],
  [.002,-.044,.121,.042,.018],[.01,-.064,.126,.048,.022],
  [.017,-.083,.128,.049,.022],[.024,-.102,.122,.044,.022],
  [.039,-.119,.112,.029,.014],[.05,-.123,.102,.012,.006]
 ],22,V(1,0,0),.022)
 loft(g,m.leather,[
  [.051,-.08,.1,.02,.024],[.033,-.059,.122,.02,.019],
  [.006,-.048,.129,.017,.016],[-.019,-.046,.124,.017,.015],
  [-.036,-.043,.102,.015,.014],[-.039,-.04,.077,.014,.012],
  [-.038,-.035,.048,.012,.011],[-.039,-.036,.041,.004,.004]
 ],16,V(0,1,0))
 stroke(g,m.guard,.0016,[[-.03,-.044,.127],[-.011,-.052,.145],[.009,-.054,.146],[.032,-.063,.14],[.048,-.077,.127]])
 stroke(g,m.welt,.00074,[[-.022,-.062,.14],[.001,-.071,.148],[.029,-.081,.15],[.047,-.093,.138]])
 batch(g)
 return g
}

const mix=(a,b,t)=>a+(b-a)*t
function ease(p,a,b){
 const v=Math.max(0,Math.min(1,(p-a)/(b-a)))
 return v*v*(3-2*v)
}

export function drawPistol(root,weapon,left,right,{p,ads,sway,pitch,lift,kick,climb,lateral,roll,cycle,empty}){
 const {mag,bolt}=weapon
 const tilt=ease(p,0,.19)-ease(p,.8,1)
 const reach=ease(p,.035,.21)-ease(p,.75,.96)
 const pull=ease(p,.21,.39)-ease(p,.49,.706)
 const release=empty?ease(p,.74,.812)-ease(p,.84,.92):0
 const hip=1-ads
 // Pivot around the firing hand. Keep the iron sights clear of the target.
 root.position.set(.071*hip+.011*sway*hip+.047*tilt+lateral*.48,
  mix(-.114,-.068,ads)+lift+.006*pitch*hip+.049*tilt+.012*kick+climb*.47+.007*release,
  mix(-.551,-.526,ads)+.037*kick-.04*tilt)
 root.rotation.set(.154*hip+.137*kick+.19*tilt+.45*climb,
  .209*hip+.88*tilt-.66*lateral,-.04*hip-1.23*tilt+sway*.061*hip+roll-.054*kick,'YXZ')
 // Follow the magazine along the grip's raked axis. The replacement
 // approaches from the support side and seats before the thumb returns.
 const side=(p<.43?.029:-.044)*Math.sin(pull*PI)
 mag.position.set(side,-.224*pull,.054*pull)
 mag.rotation.set(-.16*pull,.15*pull,.12*pull)
 const hand=left.pivot
 hand.scale.set(1.09,1.1,1.02)
 right.pivot.scale.set(1.08,1.12,1.08)
 hand.position.set(.007+side-.058*Math.sin(PI*reach)-.018*release,
  -.057-.133*reach+mag.position.y+.045*release,.076+.018*reach+mag.position.z)
 hand.rotation.set(1.39-.08*reach-.16*pull,.35-.22*reach-.14*pull,.23-.36*reach-.11*release)
 right.pivot.position.set(-.005,-.061,.09)
 right.pivot.rotation.set(1.35,-.21,.06)
 bolt.position.z=.048*Math.max(cycle,empty&&p>0?1-ease(p,.805,.856):0)
 right.squeeze(cycle)
}
