import {trajectory} from './flight.js'
const TAU=2*Math.PI
const rnd=(min,max)=>min+Math.random()*(max-min)
function glow(g,x,y,r,color,edge){
 const grad=g.createRadialGradient(x,y,0,x,y,r)
 grad.addColorStop(0,color);grad.addColorStop(.32,edge);grad.addColorStop(1,'rgba(83,54,31,0)')
 g.fillStyle=grad;g.fillRect(x-r,y-r,r*2,r*2)
}
function streak(g,x,y,u,v,width,head,tail){
 const grad=g.createLinearGradient(x,y,u,v)
 grad.addColorStop(0,tail);grad.addColorStop(1,head)
 g.lineCap='round';g.strokeStyle=grad;g.lineWidth=width
 g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
}
// Composite gas pockets into a turbulent flash with a bright core. Each event
// gets a fixed particle distribution so its texture holds together as it fades.
function flare(g,x,y,r,e,d){
 const fade=1-d/46
 const scale=r*(.78+.49*(1-fade))
 const angle=Math.atan2(e.ty-y,e.tx-x)
 g.save()
 g.translate(x,y);g.rotate(angle)
 g.globalCompositeOperation='lighter'
 g.globalAlpha=fade*fade*(1-.73*e.aim)
 glow(g,0,0,r*1.8,'#ffd78b98','#fb68242f')
 g.scale(scale,scale)
 g.drawImage(e.flame,-.65,-.87,2.02,1.74)
 g.restore()
}
function flameSprite(){
 const sprite=document.createElement('canvas')
 sprite.width=164;sprite.height=148
 const c=sprite.getContext('2d')
 c.globalCompositeOperation='lighter'
 for(let i=0;i<54;i++){
  const a=rnd(-1,1)*.32+[-1.27,0,.18,1.12,0][i%5]
  const l=Math.random()**1.55*(Math.abs(a)<.5?85:60)
  const x=51+Math.cos(a)*l,y=74+Math.sin(a)*l
  const radius=rnd(7,22)*(1.05-l/120)
  glow(c,x,y,radius,'#ffa64478','#ff5a193a')
 }
 glow(c,53,74,29,'#fffffc','#ffdf9a')
 for(let i=0;i<9;i++){
  const a=rnd(-1.6,1.6),l=rnd(20,68)
  streak(c,48+Math.cos(a)*l,74+Math.sin(a)*l,54,74,rnd(.6,1.7),'#fff7cfad','#ee561500')
 }
 return sprite
}

export function effects(){
 const events=[],flames=Array.from({length:7},flameSprite)
 const fog=document.createElement('canvas')
 fog.width=fog.height=96
 glow(fog.getContext('2d'),48,48,48,'#d8d9dc','#b3b9bf9a')
 let panX=0,panY=0,remoteAt=-Infinity,remoteFlame=null,remoteSeat
 function clear(){events.length=0;panX=panY=0;remoteAt=-Infinity}
 function opponentShot(t,seat){
  remoteSeat=seat
  remoteAt=t;remoteFlame=flames[Math.floor(Math.random()*flames.length)]
 }
 function opponent(g,t,person,w,h){
  if(!person?.hands||person.target!==remoteSeat||t-remoteAt>79||t<remoteAt)return
  const {x,y}=person.hands,r=Math.max(9,Math.min(35,person.width*w*.23))
  g.save()
  g.translate(x*w,y*h)
  g.globalCompositeOperation='lighter'
  g.globalAlpha=.91*(1-(t-remoteAt)/79)
  g.drawImage(remoteFlame,-.65*r,-.87*r,2.02*r,1.74*r)
  g.restore()
 }
 function move(x,y){panX+=x;panY+=y}
 function confirm(id,kind,t){
  const e=events.find(a=>a.id===id)
  if(!e||e.impact)return
  e.kind=kind;e.impact=t
  e.debris=Array.from({length:kind==='player'?7:17},()=>{
   const a=rnd(0,TAU),v=rnd(.44,1.5)
   return {dx:Math.cos(a)*v,dy:Math.sin(a)*v-.12,life:rnd(110,315)}
  })
 }
 function fire(id,aim,ray,weapon,delay,at){
  events.push({id,aim,angle:rnd(0,TAU),born:null,at,delay,panX,panY,debris:[],
   flame:flames[Math.floor(Math.random()*flames.length)],rx:ray.x,ry:ray.y,
   size:rnd(.065,.086)*(weapon==='p17' ? .72 : weapon==='v9' ? .79 : 1)})
 }
 function draw(g,t,w,h,muzzle){
  const cx=w/2,cy=h/2
  for(let i=events.length-1;i>=0;i--){
   const e=events[i]
   if(e.born===null){
    e.born=t;e.x=muzzle.x;e.y=muzzle.y;e.tx=cx+e.rx*h;e.ty=cy+e.ry*h
   }
   const d=t-e.born
   const travel=Math.max(0,t-e.at)
   if(e.impact?t-e.impact>550:travel>1000){events.splice(i,1);continue}
   const dx=(e.panX-panX)*h,dy=(e.panY-panY)*h
   const x=e.x+dx,y=e.y+dy
   const origin={x:x/h,y:y/h},ray={x:(e.tx+dx)/h,y:(e.ty+dy)/h}
   const end=trajectory(origin,ray,e.delay,e.delay)
   const tx=end.x*h,ty=end.y*h
   const scale=h/440
   if(d<46&&travel<e.delay+32)flare(g,x,y,h*e.size,e,d)
   g.save()
   if(travel<e.delay){
    // A fast travelling, tapering streak. Keep the sight window clear.
    const phase=travel/e.delay
    const tail=trajectory(origin,ray,travel-22,e.delay),tip=trajectory(origin,ray,travel,e.delay)
    const x1=tail.x*h,y1=tail.y*h,x2=tip.x*h,y2=tip.y*h
    g.globalCompositeOperation='lighter';g.globalAlpha=(1-phase*.7)*(1-.72*e.aim)
    streak(g,x1,y1,x2,y2,4*scale,'#ff992689','#ee550000')
    streak(g,x1,y1,x2,y2,1.55*scale,'#fff8ce','#ffac4300')
    glow(g,x2,y2,5*scale,'#fffbad','#ffaa5830')
   }
   const age=t-e.impact
   if(e.debris.length&&age>=0&&age<320){
    const icy=e.kind==='shield',soft=e.kind==='player'
    // Confirmation stays with this shot, even while the next shot kicks
    // the sight or a different opponent crosses the center.
    if(age<195){
     const size=Math.max(.83,scale),gap=(6+6*Math.exp(-age/40))*size
     g.save()
     g.globalAlpha=Math.min(1,(195-age)/80)
     g.translate(tx,ty);g.rotate(Math.PI/4)
     for(let k=0;k<4;k++){
      g.rotate(Math.PI/2)
      streak(g,gap,0,gap+9*size,0,4*size,'#101820bd','#101820bd')
      streak(g,gap,0,gap+9*size,0,2.3*size,icy?'#63eaff':'#ffbe67','#ffffff')
     }
     g.restore()
    }
    g.globalCompositeOperation='screen'
    if(age<85){
     g.globalAlpha=(1-age/85)*.86
     glow(g,tx,ty,h*(.048+age*.00035),'#fff9ec',icy?'#56d6ff90':'#ffae3666')
    }
    for(const p of e.debris){
     if(age>=p.life)continue
     const u=age*.001,v=Math.max(0,u-.017)
     const len=h*(soft ? .28 : .58)
     if(!soft){
      // Short glints off tumbling metal on plates and shields.
      g.save()
      g.translate(tx+u*p.dx*len,ty+(p.dy*u+2*u*u)*len)
      g.rotate(e.angle+p.dx*age*.028)
      g.globalAlpha=(1-age/p.life)*Math.abs(Math.cos(p.dy*age*.06))
      g.fillStyle=icy?'#9ff9ff':'#fff2bb'
      g.fillRect(-2*scale,-scale,5*scale,2*scale)
      g.restore()
     }
     g.globalAlpha=(1-age/p.life)**1.3
     streak(g,tx+v*p.dx*len,ty+(p.dy*v+2*v*v)*len,tx+u*p.dx*len,ty+(p.dy*u+2*u*u)*len,
      scale*1.6,icy?'#75edff':soft?'#ffefe1':'#fff2a3',icy?'#a9ebff00':'#f7954700')
    }
   }
   if(d>18&&d<345){
    g.globalCompositeOperation='source-over'
    g.globalAlpha=.16*(1-d/345)**1.6*(1-.67*e.aim)
    for(let k=0;k<3;k++){
     const rx=x+(Math.sin(e.angle+k+d*.009)*.012+d*.00004)*h
     const ry=y-h*(.008*k+d*.00028)
     const r=h*(.021+d*.00011)
     g.drawImage(fog,rx-r,ry-r,r*2,r*2)
    }
   }
   g.restore()
  }
 }
 return {fire,confirm,move,draw,clear,opponentShot,opponent}
}
