import {Renderer,software,Scene,Camera,Group,Basic,Metal,Mesh,Box,Ring,Cylinder,Sun,Flash,Sky,Vec} from './engine.js'
export function rig(canvas){
 const gpu=canvas.getContext('webgl2',{alpha:true,antialias:true})
 const renderer=gpu?new Renderer({canvas,alpha:true,antialias:true}):software(canvas)
 const scene=new Scene(),cam=new Camera(53,1,.01,5)
 const iron='#35383c',black='#15171a',rubber='#222323',steel='#62635e',olive='#635f4e',cloth='#3b3d34',leather='#3b3531',amber='!#ff813a'
 const materials=new Map()
 function group(parent,x=0,y=0,z=0){
  const g=new Group();parent.add(g);g.position.set(x,y,z);return g
 }
 function part(parent,shape,color,x,y,z){
  if(!materials.has(color)){
   const soft=[cloth,leather,olive,rubber].includes(color)
   const paint=color[0]==='!'?new Basic({color:color.slice(1)}):new Metal({color,metalness:soft?.07:.62,roughness:soft?.91:.46})
   if(gpu&&color[0]!=='!'){
    paint.onBeforeCompile=shader=>{
     shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\nfloat grain=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5453);diffuseColor.rgb *= 0.90+grain*0.2;')
    }
   }
   materials.set(color,paint)
  }
  const m=new Mesh(shape,materials.get(color));parent.add(m);m.position.set(x,y,z);return m
 }
 const box=(g,c,x,y,z,w,h,d,r=.003)=>part(g,new Box(w,h,d,1,r),c,x,y,z)
 function tube(g,c,x,y,z,r1,r2,len,segments=14){
  const o=part(g,new Cylinder(r1,r2,len,segments),c,x,y,z);o.rotation.x=Math.PI/2;return o
 }
 const root=group(scene),receiver=group(root),bolt=group(root),mag=group(root),left=group(root),right=group(root,.012,-.08,.096)
 // Layered receiver and recessed side plates
 box(receiver,black,0,-.019,.025,.091,.071,.298,.01)
 box(receiver,iron,0,.018,.017,.087,.064,.306,.012)
 tube(receiver,black,0,.016,.18,.036,.039,.064)
 tube(receiver,iron,0,.016,.211,.035,.035,.012)
 box(receiver,black,0,.016,.219,.049,.045,.013,.01)
 box(receiver,steel,0,.016,.225,.03,.006,.005)
 box(receiver,rubber,0,.051,-.029,.054,.011,.34)
 for(let j=0;j<19;j++)box(receiver,j%3===0?iron:black,0,.06,.124-j*.017,.053,.01,.011,.001)
 for(const s of [-1,1]){
  box(receiver,black,s*.044,.011,.03,.007,.034,.197)
  box(receiver,steel,s*.047,-.005,.06,.005,.004,.132)
  box(receiver,iron,s*.049,-.023,-.034,.009,.02,.105)
  for(let z of [-.093,.006,.117]){
   const screw=tube(receiver,steel,s*.047,-.018,z,.006,.006,.008,8)
   screw.rotation.y=Math.PI/2
  }
 }
 box(bolt,steel,-.051,.017,.036,.01,.014,.083)
 box(bolt,black,-.058,.017,.068,.02,.019,.015)
 // Fore-end, heat shroud, sight and amber alignment dots
 tube(receiver,black,0,.009,-.221,.042,.032,.216,10)
 for(let j=0;j<9;j++)tube(receiver,j===8?steel:iron,0,.009,-.144-j*.021,.042-j*.0008,.042-j*.0008,.014,10)
 tube(receiver,iron,0,.01,-.346,.021,.019,.105)
 tube(receiver,black,0,.01,-.411,.028,.028,.082)
 for(let j=0;j<4;j++)tube(receiver,steel,0,.01,-.386-j*.014,.0285,.0285,.003)
 box(receiver,iron,0,.055,-.287,.024,.088,.021)
 box(receiver,amber,0,.096,-.273,.008,.009,.006)
 box(receiver,iron,0,.071,.064,.073,.019,.055)
 for(let s of [-1,1]){
  box(receiver,black,s*.031,.094,.06,.014,.043,.037)
  box(receiver,amber,s*.031,.095,.08,.005,.005,.002)
 }
 box(receiver,black,0,.114,.06,.072,.009,.033)
 box(receiver,rubber,0,-.095,.1,.055,.137,.065,.01).rotation.x=-.26
 box(receiver,iron,0,-.054,-.051,.081,.038,.107)
 box(mag,black,0,-.131,-.051,.06,.158,.081,.008)
 for(let i=0;i<3;i++)box(mag,iron,-.03,-.137,-.079+i*.027,.006,.109,.009)
 box(mag,iron,0,-.202,-.05,.07,.016,.091)
 box(mag,olive,0,-.178,-.05,.064,.022,.084)
 // Individually curved fingers, knuckle guards and wrist straps
 function glove(g,side){
  box(g,leather,0,0,0,.085,.085,.125,.031)
  box(g,rubber,side*.032,0,.012,.037,.074,.089,.017)
  for(let j=0;j<4;j++){
   const z=-.048+j*.026,len=[.071,.077,.075,.061][j]
   const joint=group(g,side*.029,-.016,z)
   joint.rotation.z=side*(.08+j*.045)
   box(joint,leather,0,.019,0,.032,.064,.026,.012)
   box(joint,black,side*.012,.028,0,.014,.032,.021,.007)
   box(joint,leather,-side*.025,-.01,0,len,.028,.024,.011)
   box(joint,rubber,-side*.054,.001,0,.021,.034,.023,.009).rotation.z=side*.35
  }
  const thumb=group(g,-side*.021,.036,.012)
  thumb.rotation.y=side*.54;thumb.rotation.x=-.22
  box(thumb,leather,0,0,0,.038,.036,.095,.016)
  box(thumb,rubber,0,.011,-.036,.032,.024,.034,.011)
  tube(g,black,0,0,.066,.05,.045,.034)
 }
 glove(left,-1);glove(right,1)
 function arm(){
  const g=group(scene)
  tube(g,cloth,0,0,.235,.083,.051,.37)
  tube(g,black,0,0,.078,.058,.056,.036)
  tube(g,olive,0,0,.112,.065,.062,.043)
  for(let i=0;i<6;i++)tube(g,i%2?cloth:olive,0,0,.144+i*.034,.067+i*.003,.061+i*.003,.025).rotation.y=Math.sin(i)*.04
  box(g,black,0,.059,.105,.07,.018,.056,.008)
  box(g,iron,0,.07,.105,.051,.006,.038)
  return g
 }
 const l=arm(),r=arm(),v=new Vec()
 const main=new Sun(0xfff1dc,3.6),rim=new Sun(0xc7daff,3)
 main.position.set(-1,2,1);rim.position.set(1,1,-1)
 const light=new Flash(0xff9130,0,1);light.position.set(0,.024,-.46);root.add(light)
 scene.add(main,rim,new Sky(0xe6f2ff,0xb09983,1.7))
 function follow(g,h,s){h.getWorldPosition(v);g.position.copy(v);g.lookAt(s*.42,-.48,-.04)}
 function blend(x,a,b){const f=Math.min(1,Math.max(0,(x-a)/(b-a)));return f*f*(3-2*f)}
 let size=''
 return(w,h,t,kick,p,sway)=>{
  if(size!==w+'x'+h){
   size=w+'x'+h;cam.aspect=w/h;cam.updateProjectionMatrix()
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.55));renderer.setSize(w,h,false)
  }
  const tilt=blend(p,0,.22)-blend(p,.76,1)
  const reach=blend(p,.04,.23)-blend(p,.74,.97)
  const swap=blend(p,.24,.44)-blend(p,.49,.69)
  const rack=blend(p,.7,.78)-blend(p,.79,.85)
  root.position.set(.169+Math.sin(t*2)*.002+.021*sway-.06*tilt,-.213+Math.sin(t*2.3)*.003+.014*kick+.102*tilt,-.622+.032*kick-.04*tilt)
  root.rotation.set(.12+kick*.081+.17*tilt,.24-.5*tilt,-.028+tilt*(-1.06)+sway*.048)
  left.position.set(-.048-.014*reach-.072*swap,-.054-.095*reach-.245*swap+.155*rack,-.196+.148*reach+.045*swap+.086*rack)
  left.rotation.set(-.1+swap*.35,-.22+.1*reach,.18+.43*reach)
  mag.position.set(-.067*swap,-.25*swap,.052*swap);mag.rotation.z=-.12*swap
  bolt.position.z=.035*kick+.07*rack;light.intensity=kick*1.35
  follow(l,left,-1);follow(r,right,1);renderer.render(scene,cam)
 }
}
