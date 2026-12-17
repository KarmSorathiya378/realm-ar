import * as T from 'three'
import {box,cyl,group,stroke,add,batch,PI,label} from './model.js'

function screw(g,m,x,y,z,s=1){
 cyl(g,m.black,x,y,z,.006,.003,'x',16)
 cyl(g,m.steel,x+s*.0016,y,z,.0047,.002,'x',16)
 cyl(g,m.black,x+s*.0027,y,z,.0027,.0006,'x',6)
}
export function carbine(root,m){
 const g=group(root),mag=group(root),bolt=group(root),port=group(root,.039,.014,.032)
 // Anodized receiver, recessed bolt channel and a telescoping cheek rest.
 box(g,m.dark,0,-.015,.006,.072,.061,.283,.008)
 box(g,m.bronze,0,.016,.007,.075,.063,.294,.011)
 box(g,m.graphite,0,.042,.01,.064,.022,.304,.006)
 box(g,m.black,0,.012,.165,.072,.066,.029,.009)
 cyl(g,m.frame,0,.013,.212,.029,.084)
 for(let i=0;i<6;i++)cyl(g,i===2?m.steel:m.dark,0,.013,.19+i*.004,.034,.0028)
 box(g,m.dark,0,.012,.287,.077,.079,.137,.017)
 box(g,m.rubber,0,.038,.285,.081,.036,.148,.014)
 for(let s of [-1,1]){
  box(g,m.black,s*.037,.011,.03,.003,.028,.17,.001)
  box(g,m.frame,s*.038,-.007,.011,.004,.009,.231,.001)
  box(g,m.bronze,s*.038,-.031,-.044,.006,.047,.104,.003)
  box(g,m.dark,s*.038,-.023,.087,.005,.03,.057)
  box(g,m.steel,s*.04,.022,.034,.003,.002,.156,0)
  for(let z of [-.114,-.076,.12])screw(g,m,s*.038,-.014,z,s)
  for(let j=0;j<5;j++)box(g,m.graphite,s*.038,.013,-.076-j*.009,.002,.021,.004,0).rotation.x=-.37
  box(g,m.black,s*.037,.018,.149,.048,.015,.029,.004)
  for(let j=0;j<5;j++)box(g,m.frame,s*(.029+.006*j),.018,.164,.003,.011,.002,0)
 }
 box(bolt,m.steel,0,.011,.009,.079,.02,.109,.003)
 cyl(bolt,m.graphite,-.049,.011,.056,.008,.027,'x')
 cyl(bolt,m.dark,-.064,.011,.056,.011,.012,'x',10)
 box(bolt,m.black,.04,.011,.031,.002,.015,.051)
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
 label(g,'R L M   /   0 7',-.0456,-.045,-.045,.077,.014,true)
 // Segmented rail, ventilated handguard and muzzle assembly.
 cyl(g,m.black,0,.011,-.245,.025,.23)
 cyl(g,m.graphite,0,.01,-.239,.044,.202,'z',8)
 for(const s of [-1,1]){
  box(g,m.bronze,.039*s,.01,-.236,.008,.044,.195,.004)
  for(let j=0;j<6;j++){
   const z=-.16-j*.03
   box(g,m.dark,s*.043,.012,z,.003,.017,.026,.001)
   box(g,m.black,s*.044,.013,z,.003,.012,.022,.001)
   box(g,m.frame,s*.029,.038,z,.022,.009,.024,.002).rotation.z=-s*.72
  }
  for(let z of [-.15,-.323])screw(g,m,s*.043,-.004,z,s)
 }
 box(g,m.dark,0,.052,-.091,.044,.014,.475)
 for(let j=0;j<29;j++){
  const z=.141-j*.0163
  box(g,m.frame,0,.061,z,.049,.009,.011,.001)
  box(g,m.steel,0,.0655,z+.004,.044,.0006,.0006,0)
 }
 cyl(g,m.frame,0,.01,-.367,.016,.098)
 cyl(g,m.dark,0,.01,-.36,.024,.013)
 cyl(g,m.black,0,.01,-.439,.027,.099,'z',28)
 for(let j=0;j<6;j++)cyl(g,j===1?m.steel:m.frame,0,.01,-.398-j*.014,.028,.006,'z',28)
 for(const s of [-1,1])box(g,m.dark,.012*s,.077,-.31,.006,.036,.012)
 box(g,m.red,0,.079,-.31,.004,.019,.004)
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
 cyl(mag,m.brass,0,-.04,-.04,.008,.05)
 cyl(mag,m.copper,0,-.04,-.074,.008,.022,'z',14,.001)
 // Open-window reflex optic. Axis is 0.133 above the center of the receiver.
 const sight=group(g,0,.066,.041)
 box(sight,m.black,0,.006,0,.076,.017,.101,.005)
 box(sight,m.frame,0,.017,0,.083,.018,.096,.004)
 box(sight,m.dark,0,.026,.003,.086,.02,.091,.007)
 for(const s of [-1,1]){
  box(sight,m.graphite,s*.038,.057,0,.013,.067,.049,.004)
  box(sight,m.black,s*.038,.055,.024,.011,.058,.006)
  box(sight,m.steel,s*.033,.056,.027,.001,.051,.002,0)
  box(sight,m.graphite,s*.03,.089,0,.013,.031,.049,.003).rotation.z=s*.78
  screw(sight,m,s*.043,.017,.031,s)
  screw(sight,m,s*.043,.017,-.031,s)
 }
 box(sight,m.graphite,0,.098,0,.052,.012,.049,.004)
 box(sight,m.black,0,.092,.024,.041,.003,.003)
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
 batch(g);batch(mag);batch(bolt)
 return {mag,bolt,port,muzzle:group(root,0,.01,-.49),lens:group(root,0,.133,.041)}
}
