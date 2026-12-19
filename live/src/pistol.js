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

 // Recessed barrel, moving slide and ejection window.
 cyl(frame,m.steel,0,.028,-.109,.017,.135,'z',28)
 cyl(frame,m.black,0,.028,-.177,.012,.002,'z',28)
 // The chamber stays with the frame as the two shoulders slide past it.
 // Leave an actual opening in the top and right wall of the slide.
 box(slide,m.graphite,0,.018,-.035,.062,.024,.273,.004)
 box(slide,m.graphite,-.023,.037,-.035,.016,.029,.273,.004)
 for(const [z,length] of [[-.117,.109],[.054,.095]]){
  box(slide,m.graphite,.005,.036,z,.052,.03,length,.004)
  box(slide,m.dark,0,.05,z,.049,.007,length,.003)
  for(let i=-4;i<=4;i++)box(slide,m.graphite,i*.004,.0536,z,.001,.0005,length-.009,0)
 }
 box(slide,m.black,.009,.029,-.028,.041,.004,.078)
 box(frame,m.steel,.007,.039,-.028,.04,.025,.064,.004)
 box(frame,m.frame,.009,.052,-.026,.03,.001,.053)
 label(frame,'17    //    RX',.009,.0528,-.027,.026,.008).rotation.x=-PI/2
 for(let i=0;i<3;i++)box(slide,m.black,0,.0537,-.087-.014*i,.023,.0006,.007,0)
 for(const s of [-1,1]){
  for(const [z,n] of [[.03,9],[-.157,5]])for(let j=0;j<n;j++){
   box(slide,m.dark,s*.031,.028,z+j*.007,.002,.034,.004,0).rotation.x=-.26
   box(slide,m.frame,s*.0315,.028,z+j*.007-.002,.001,.034,.001,0).rotation.x=-.26
  }
  for(const [z,len] of [[-.117,.097],[.054,.085]]){
   box(slide,m.frame,s*.026,.05,z,.007,.003,len).rotation.z=-s*PI/4
   box(slide,m.steel,s*.029,.047,z,.00065,.0007,len,0)
  }
  box(slide,m.frame,s*.03,.011,-.034,.002,.001,.255,0)
  cyl(slide,m.black,s*.031,.031,.012,.005,.001,'x',16)
  cyl(slide,m.frame,s*.0317,.031,.012,.003,.001,'x',12)
 }
 label(slide,'R E A L M   /   P17',-.0312,.029,-.055,.072,.012,true)
 // Three planes of relief remain readable at normal phone resolution.
 box(slide,m.black,0,.027,.101,.049,.038,.006,.003)
 box(slide,m.frame,0,.027,.104,.039,.031,.004,.002)
 box(slide,m.dark,0,.028,.106,.034,.027,.003)
 for(let j=0;j<5;j++)box(slide,m.graphite,0,.016+j*.003,.108,.03,.001,.001,0)
 cyl(slide,m.black,0,.035,.108,.005,.002,'z',16)
 cyl(slide,m.steel,0,.035,.109,.0038,.001,'z',16)
 cyl(slide,m.ember,0,.035,.11,.0024,.001,'z',16)
 box(frame,m.black,0,-.004,.104,.041,.026,.023,.007).rotation.x=-.32
 box(frame,m.bronze,0,-.003,.113,.025,.022,.01,.004).rotation.x=-.32
 for(let j=0;j<4;j++)box(frame,m.dark,0,-.01+.004*j,.12-.0013*j,.019,.0018,.001,0)
 box(slide,m.black,0,.055,.081,.058,.008,.025)
 for(const d of [-1,1]){
  box(slide,m.dark,.019*d,.062,.082,.018,.015,.022,.002)
  cyl(slide,m.black,.017*d,.063,.093,.0046,.001)
  cyl(slide,m.paint,.017*d,.063,.094,.003,.001)
  box(slide,m.frame,.019*d,.068,.083,.016,.003,.016,.001).rotation.x=-.17
 }
 box(slide,m.black,0,.059,-.151,.011,.013,.021,.002)
 cyl(slide,m.red,0,.063,-.14,.0031,.002)
 batch(frame);batch(slide);batch(mag)
 const round=group(mag,0,-.014,.052)
 round.rotation.x=-.22
 cyl(round,m.brass,0,-.009,.002,.009,.048)
 cyl(round,m.copper,0,-.009,-.027,.009,.014,'z',12,.003)
 return {mag,round,bolt,port,muzzle:group(root,0,.028,-.178),lens:group(root,0,.064,.081)}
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
 // Raised suede panel sewn across the thumb web.
 loft(g,m.guard,[
  [-.027,-.057,.132,.003,.002],[-.018,-.064,.138,.008,.003],
  [.005,-.073,.147,.011,.004],[.024,-.081,.149,.012,.004],[.04,-.095,.142,.008,.002],
  [.046,-.104,.132,.003,.002]
 ],12,V(0,1,0))
 for(let i=0;i<9;i++){
  const x=-.017+i*.006,y=-.064-i*.0025,z=.151-10*(x-.015)**2
  box(g,m.welt,x,y,z,.0032,.0009,.001,0).rotation.z=-.4
 }
 for(let i=0;i<4;i++)stroke(g,m.rubber,.0012,[[-.025,-.044-i*.002,.136],[-.013,-.046-i*.002,.143],[.002,-.048-i*.002,.145]])

 batch(g)
 return g
}

const mix=(a,b,t)=>a+(b-a)*t
function ease(p,a,b){
 const v=Math.max(0,Math.min(1,(p-a)/(b-a)))
 return v*v*(3-2*v)
}

export function drawPistol(root,weapon,left,right,{p,ads,sway,pitch,lift,kick,climb,lateral,roll,cycle,empty,lock,settle,seat}){
 const {mag,bolt}=weapon
 const tilt=ease(p,0,.19)-ease(p,.8,1)
 const reach=ease(p,.035,.21)-ease(p,.75,.96)
 const pull=ease(p,.21,.39)-ease(p,.49,.706)
 const release=empty?ease(p,.74,.812)-ease(p,.84,.92):0
 const hip=1-ads
 // Pivot around the firing hand. Keep the iron sights clear of the target.
 root.position.set(.061*hip+.011*sway*hip+.047*tilt+lateral*.48,
  mix(-.122,-.064,ads)+lift-.006*settle+.009*seat+.006*pitch*hip+.049*tilt+.012*kick+climb*.47+.007*release,
  mix(-.527,-.526,ads)+.041*kick-.008*settle-.04*tilt)
 root.rotation.set(.149*hip+.163*kick-.035*settle+.02*seat+.19*tilt+.45*climb,
  .171*hip+.88*tilt-.66*lateral,-.04*hip-1.23*tilt+sway*.061*hip+roll-.072*kick+.017*settle,'YXZ')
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
 bolt.position.z=.051*Math.max(cycle,lock)
 right.squeeze(cycle)
}
