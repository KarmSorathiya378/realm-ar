import * as T from 'three'
import {box,cyl,group,stroke,add,batch,PI,label} from './model.js'

function screw(g,m,x,y,z,s=1){
 cyl(g,m.black,x,y,z,.006,.003,'x',16)
 cyl(g,m.steel,x+s*.0016,y,z,.0047,.002,'x',16)
 cyl(g,m.black,x+s*.0027,y,z,.0027,.0006,'x',6)
}
function tubeSight(g,m){
 const scope=group(g,0,.133,.024)
 // Open tube, beveled collars and an anti-reflective lens.
 const rings=[
  [.046,.044,-.055],[.05,.046,-.052],[.05,.046,-.045],
  [.047,.044,-.041],[.047,.044,.033],[.052,.046,.041],
  [.052,.046,.048],[.049,.044,.053],[.043,.04,.053],
  [.0415,.04,.051],[.0415,.04,.049],[.041,.04,.045],
  [.041,.04,-.049],[.046,.044,-.055]
 ]
 const profile=rings.map(([r,,z])=>new T.Vector2(r,z))
 add(scope,new T.LatheGeometry(profile,56),m.graphite,0,0,0).rotation.x=Math.PI/2
 const ring=(z,r,d,mat)=>add(scope,new T.TorusGeometry(r,d,6,56),mat,0,0,z)
 ring(.051,.049,.0015,m.frame);ring(.049,.0416,.001,m.steel)
 ring(.043,.052,.0013,m.black);ring(.034,.047,.0023,m.ember)
 ring(-.042,.047,.002,m.black);ring(-.03,.047,.0015,m.frame)
 for(let i=0;i<4;i++)ring(-.016+i*.009,.041,.00085,m.black)
 for(let j=0;j<40;j++){
  const a=j*PI/20
  box(scope,m.dark,.052*Math.cos(a),.052*Math.sin(a),.044,.002,.003,.008,0).rotation.z=a
 }
 // Recessed ocular, white index ticks and a shallow inner baffle.
 for(let i=-6;i<=6;i++){
  const a=i*.115,len=i%3?.002:.004
  box(scope,i?m.paint:m.ember,.046*Math.sin(a),.046*Math.cos(a),.0536,.00092,len,.0008,0).rotation.z=-a
 }
 for(let j=0;j<5;j++)ring(.012+j*.006,.0412,.0008,m.black)
 const glass=add(scope,new T.CircleGeometry(.041,48),m.glass,0,0,-.011)
 glass.rotation.x=.08
 for(const s of [-1,1]){
  box(scope,m.graphite,s*.026,-.045,0,.013,.032,.072,.003).rotation.z=s*.39
  screw(scope,m,s*.032,-.045,.026,s)
  screw(scope,m,s*.032,-.045,-.026,s)
 }
 box(scope,m.black,0,-.058,0,.079,.016,.112,.004)
 box(scope,m.frame,0,-.052,0,.07,.011,.096,.002)
 for(let i=0;i<2;i++){
  const knob=group(scope,0,0,-.009);knob.rotation.z=i*PI/2
  cyl(knob,m.black,0,.047,0,.019,.013,'y',24)
  cyl(knob,m.frame,0,.056,0,.017,.011,'y',32)
  cyl(knob,m.black,0,.062,0,.014,.002,'y',32)
  box(knob,m.steel,0,.063,0,.013,.001,.002)
  for(let j=0;j<24;j++){
   const a=j*PI/12
   box(knob,m.dark,.017*Math.sin(a),.056,.017*Math.cos(a),.002,.009,.002,0).rotation.y=a
  }
 }
 for(let i=-1;i<=1;i++)box(scope,i?m.paint:m.ember,i*.008,.046,.054,.003,.004,.001,0)
 label(scope,'R 7    /    1 ×',0,-.056,.057,.049,.008)
}

export function carbine(root,m,compact=false){
 if(compact)m={...m,bronze:m.blue,sand:m.blue,frame:m.blue}
 const accent=compact?m.ice:m.ember

 const g=group(root),mag=group(root),bolt=group(root),port=group(root,.039,.014,.032)
 // Anodized receiver, recessed bolt channel and a telescoping cheek rest.
 box(g,m.dark,0,-.015,.006,.072,.061,.283,.008)
 box(g,m.bronze,0,.016,.007,.075,.063,.294,.011)
 box(g,m.graphite,0,.042,.01,.064,.022,.304,.006)
 box(g,m.black,0,.012,.165,.072,.066,.029,.009)
 cyl(g,m.frame,0,.013,.212,.029,.084)
 for(let i=0;i<6;i++)cyl(g,i===2?m.steel:m.dark,0,.013,.19+i*.004,.034,.0028)
 // Sloping stock leaves the rear sight line clear when shouldered.
 const butt=group(g,0,.004,.212)
 butt.rotation.x=.19
 if(compact){
  for(let s of [-1,1])cyl(butt,m.frame,s*.022,0,.055,.007,.132)
  box(butt,m.rubber,0,-.036,.12,.061,.104,.021,.008)
 }else{
  box(butt,m.dark,0,-.002,.062,.069,.059,.13,.016)
  box(butt,m.rubber,0,.017,.058,.075,.028,.138,.011)
  for(let i=0;i<12;i++)box(butt,m.grip,0,.031,.016+i*.009,.058,.0014,.003,0)
  box(butt,m.black,0,-.016,.132,.077,.102,.019,.007)
 }
 for(let s of [-1,1]){
  // Strengthening ribs with inset panel details on each receiver.
  for(let j=0;j<3;j++){
   box(g,m.frame,s*.038,-.027,-.048+.019*j,.008,.019,.014,.002).rotation.x=-.19
   box(g,m.dark,s*.0423,-.027,-.048+.019*j,.001,.015,.009,0).rotation.x=-.19
  }
  box(g,m.black,s*.037,.011,.03,.003,.028,.17,.001)
  box(g,m.frame,s*.038,-.007,.011,.004,.009,.231,.001)
  box(g,m.bronze,s*.038,-.031,-.044,.006,.047,.104,.003)
  box(g,m.dark,s*.038,-.023,.087,.005,.03,.057)
  box(g,m.steel,s*.04,.022,.034,.003,.002,.156,0)
  for(let n=0;n<3;n++){
   box(g,n===2?m.steel:accent,s*.041,.01,.092+.011*n,.002,.021,.006,0).rotation.x=-.44
  }
  box(g,accent,s*.033,.045,.028,.002,.003,.149,0)
  for(let z of [-.114,-.076,.12])screw(g,m,s*.038,-.014,z,s)
  for(let j=0;j<5;j++)box(g,m.graphite,s*.038,.013,-.076-j*.009,.002,.021,.004,0).rotation.x=-.37
  box(g,m.black,s*.037,.018,.149,.048,.015,.029,.004)
  for(let j=0;j<5;j++)box(g,m.frame,s*(.029+.006*j),.018,.164,.003,.011,.002,0)
 }
 box(bolt,m.steel,0,.011,.009,.079,.02,.109,.003)
 cyl(bolt,m.graphite,-.049,.011,.056,.008,.027,'x')
 cyl(bolt,m.dark,-.064,.011,.056,.011,.012,'x',10)
 box(bolt,m.black,.04,.011,.031,.002,.015,.051)
 for(const side of [-1,1]){
  for(let j=0;j<7;j++)box(bolt,m.dark,side*.04,.011,-.038+.006*j,.001,.017,.002,0).rotation.x=-.27
  box(bolt,m.frame,side*.04,.011,.022,.002,.014,.047,.001)
  box(bolt,m.dark,side*.041,.011,.022,.001,.008,.029,0)
 }
 for(let j=0;j<4;j++)cyl(bolt,m.frame,-.06-j*.003,.011,.056,.0116,.0012,'x',14)

 box(g,m.graphite,0,-.051,-.044,.087,.044,.108,.008)
 box(g,m.bronze,0,-.047,-.045,.09,.036,.109,.005)
 box(g,m.black,0,-.067,-.045,.093,.013,.113,.003)
 box(g,m.grip,0,-.097,.082,.05,.139,.064,.014).rotation.x=-.29
 box(g,m.black,0,-.16,.101,.052,.016,.067,.005).rotation.x=-.29
 stroke(g,m.dark,.006,[[0,-.041,.003],[0,-.073,.015],[0,-.075,.058],[0,-.042,.069]])
 stroke(g,m.steel,.004,[[0,-.043,.041],[0,-.06,.04],[0,-.066,.03]])
 cyl(g,m.frame,-.045,-.028,.092,.011,.013,'x')
 box(g,m.dark,-.053,-.023,.105,.009,.012,.035).rotation.x=-.32
 cyl(g,m.red,-.041,-.027,.065,.003,.003,'x')
 label(g,compact?'V 9   /   S M G':'R 7   /   A R',-.0456,-.045,-.045,.077,.014,true)
 // A tapered front end on the rifle and a short, shrouded fore-end on the V9.
 const n=compact?4:8,end=-.14-n*.031
 cyl(g,m.black,0,.011,(end-.14)/2,.026,-end-.13)
 cyl(g,m.graphite,0,.01,(end-.14)/2,.044,-end-.14,'z',8)
 for(const s of [-1,1]){
  box(g,m.bronze,.039*s,.01,(end-.14)/2,.008,.044,-end-.142,.004)
  for(let j=0;j<n;j++){
   const z=-.156-j*.031
   box(g,m.dark,s*.043,.012,z,.003,.017,.026,.001)
   box(g,m.black,s*.044,.013,z,.003,.012,.022,.001)
   box(g,m.frame,s*.029,.038,z,.022,.009,.024,.002).rotation.z=-s*.72
   box(g,m.black,s*.032,.042,z,.009,.002,.018).rotation.z=-s*.72
  }
  for(let z of [-.15,end+.014])screw(g,m,s*.043,-.004,z,s)
 }
 box(g,m.dark,0,.052,(end+.145)/2,.044,.014,.145-end)
 for(let j=0;j<(compact?24:32);j++){
  const z=.141-j*.0163
  box(g,compact?m.frame:m.graphite,0,.061,z,.049,.009,.011,.001)
  box(g,m.dark,0,.0656,z,.031,.0006,.006,0)
  box(g,m.steel,0,.0655,z+.004,.044,.0006,.0006,0)
 }
 const tip=compact?-.389:-.578
 if(compact){
  cyl(g,m.black,0,.01,-.321,.034,.12,'z',32)
  for(let i=0;i<9;i++)cyl(g,i===5?m.sand:m.frame,0,.01,-.278-i*.012,.0345,.004,'z',32)
  cyl(g,m.frame,0,.01,tip+.009,.033,.018,'z',32,.027)
  for(const s of [-1,1])box(g,m.frame,s*.023,.074,-.24,.007,.032,.015).rotation.z=s*.25
 }else{
  cyl(g,m.frame,0,.01,-.455,.014,.143)
  cyl(g,m.black,0,.01,-.406,.022,.026)
  for(let i=0;i<4;i++)cyl(g,m.frame,0,.01,-.397-i*.005,.023,.002)
  cyl(g,m.graphite,0,.01,-.545,.021,.066,'z',20)
  for(let i=0;i<4;i++)cyl(g,m.dark,0,.01,-.526-i*.012,.022,.006,'z',20)
  cyl(g,m.frame,0,.01,-.573,.022,.009)
  // Folding sight with a protected center post.
  box(g,m.black,0,.062,-.366,.043,.013,.031,.004)
  for(const s of [-1,1])box(g,m.dark,s*.014,.083,-.371,.005,.036,.013).rotation.z=-s*.2
  cyl(g,m.graphite,0,.069,-.371,.009,.042,'x')
 }
 box(g,m.red,0,.079,compact?-.24:-.371,.003,.019,.004)
 // Relief around the muzzle is visible when turning the model in the armory.
 cyl(g,m.dark,0,.01,tip-.0002,compact?.026:.017,.002,'z',28)
 cyl(g,m.black,0,.01,tip-.0014,compact?.016:.011,.001,'z',28)
 for(let i=0;i<8;i++){
  const r=compact?.022:.014,a=i*PI/4
  cyl(g,m.black,r*Math.sin(a),.01+r*Math.cos(a),tip-.0014,.002,.001,'z',8)
 }
 // Curved magazine with separate feed lips and a visible top round.
 box(mag,m.graphite,0,-.117,-.046,.056,.143,.082,.007)
 box(mag,m.dark,0,-.196,-.057,.057,.085,.082,.007).rotation.x=.25
 for(const s of [-1,1]){
  for(let j=0;j<3;j++){
   const z=-.074+.027*j
   box(mag,m.black,.028*s,-.11,z,.002,.099,.017,.001)
   box(mag,m.black,.028*s,-.193,z-.011,.002,.068,.017,.001).rotation.x=.25
  }
  box(mag,m.steel,.028*s,-.048,-.047,.004,.023,.082)
 }
 box(mag,m.sand,0,-.207,-.061,.06,.023,.086).rotation.x=.25
 box(mag,m.black,0,-.238,-.069,.065,.016,.091).rotation.x=.25

 if(compact){
 mag.scale.z=.72;mag.position.z=-.012
 // Open-window reflex optic. Axis is 0.133 above the center of the receiver.
 const sight=group(g,0,.066,.041)
 box(sight,m.black,0,.006,0,.076,.017,.101,.005)
 box(sight,m.frame,0,.017,0,.083,.018,.096,.004)
 box(sight,m.dark,0,.026,.003,.086,.02,.091,.007)
 for(const s of [-1,1]){
  box(sight,m.graphite,s*.038,.057,0,.013,.067,.049,.004)
  box(sight,m.black,s*.038,.055,.024,.011,.058,.006)
  box(sight,accent,s*.038,.035,.027,.008,.014,.002,0)
  box(sight,m.steel,s*.033,.056,.027,.001,.051,.002,0)
  box(sight,m.graphite,s*.03,.089,0,.013,.031,.049,.003).rotation.z=s*.78
  screw(sight,m,s*.043,.017,.031,s)
  screw(sight,m,s*.043,.017,-.031,s)
 }
 box(sight,m.graphite,0,.098,0,.052,.012,.049,.004)
 box(sight,m.black,0,.092,.024,.041,.003,.003)
 for(const s of [-1,1]){
  cyl(sight,m.black,.032*s,.022,.05,.005,.003,'z',18)
  cyl(sight,m.steel,.032*s,.022,.052,.0034,.002,'z',14)
  cyl(sight,m.dark,.032*s,.022,.053,.002,.001,'z',6)
 }
 for(let i=-3;i<=3;i++)box(sight,i?m.frame:m.ice,.006*i,.098,.0248,.003,.004,.001,0)
 const pane=add(sight,new T.PlaneGeometry(.064,.055),m.glass,0,.063,0)
 pane.rotation.x=-.16
 cyl(sight,m.dark,-.049,.053,-.001,.018,.023,'x',28)
 cyl(sight,m.steel,-.061,.053,-.001,.015,.002,'x',28)
 cyl(sight,m.graphite,-.063,.053,-.001,.013,.003,'x',28)
 box(sight,m.black,-.065,.053,-.001,.001,.003,.021,0).rotation.x=.7
 for(let j=0;j<20;j++){
  const a=j*PI/10
  box(sight,m.frame,-.054,.053+.018*Math.cos(a),-.001+.018*Math.sin(a),.013,.002,.0022,0).rotation.x=a
 }
 label(sight,'R E A L M',0,.023,.049,.058,.012)
 for(let i=-1;i<=1;i++)cyl(sight,i?m.paint:m.red,.019*i,.008,.051,.0016,.002)
 }else tubeSight(g,m)
 batch(g);batch(mag);batch(bolt)
 const round=group(mag)
 cyl(round,m.brass,0,-.04,-.04,.008,.05)
 cyl(round,m.copper,0,-.04,-.074,.008,.022,'z',14,.001)
 return {mag,round,bolt,port,muzzle:group(root,0,.01,tip),lens:group(root,0,.133,.041)}
}
