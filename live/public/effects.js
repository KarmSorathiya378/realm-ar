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
function flare(g,x,y,size,angle,opacity){
 g.save()
 g.translate(x,y);g.rotate(angle);g.scale(size,size)
 g.globalCompositeOperation='lighter';g.globalAlpha=opacity
 glow(g,0,0,1.8,'#ffd478','#ff601340')
 for(let i=0;i<7;i++){
  g.rotate(TAU/7)
  const len=i%3===0?1.24:.58+.12*Math.sin(angle+i)
  const fire=g.createLinearGradient(0,0,len,0)
  fire.addColorStop(0,'#fffce9');fire.addColorStop(.25,'#ffca69c5')
  fire.addColorStop(.62,'#ff692647');fire.addColorStop(1,'#e9530900')
  g.fillStyle=fire
  g.beginPath();g.moveTo(0,-.2);g.quadraticCurveTo(.25,-.077,len,.07)
  g.quadraticCurveTo(.35,.075,0,.2);g.fill()
 }
 glow(g,0,0,.42,'#ffffff','#fff2b9ed')
 g.restore()
}

export function effects(){
 const events=[]
 let panX=0,panY=0
 function clear(){events.length=0;panX=panY=0}
 function move(x,y){panX+=x;panY+=y}
 function fire(kind,aim){
  const metal=kind==='plate'||kind==='shield'
  const debris=Array.from({length:metal?17:kind==='player'?7:0},()=>{
   const a=rnd(0,TAU),v=rnd(.44,1.5)
   return {dx:Math.cos(a)*v,dy:Math.sin(a)*v-.12,life:rnd(110,315)}
  })
  events.push({kind,aim,angle:rnd(0,TAU),born:null,panX,panY,debris})
 }
 function draw(g,t,w,h,muzzle){
  const cx=w/2,cy=h/2
  for(let i=events.length-1;i>=0;i--){
   const e=events[i]
   if(e.born===null){
    e.born=t;e.x=muzzle.x;e.y=muzzle.y
   }
   const d=t-e.born
   if(d>590){events.splice(i,1);continue}
   const dx=(e.panX-panX)*h,dy=(e.panY-panY)*h
   const x=e.x+dx,y=e.y+dy,tx=cx+dx,ty=cy+dy
   const scale=h/440
   if(d<63)flare(g,x,y,h*(.095-e.aim*.047)*(1-d/110),e.angle+d*.003,(1-d/63)**1.6*(1-.68*e.aim))
   g.save()
   if(d<82){
    // A fast travelling, tapering streak. Keep the sight window clear.
    const u=1-(1-Math.min(1,(d+12)/74))**2,v=Math.max(0,u-.49*(1-d/82))
    const x1=x+(tx-x)*v,y1=y+(ty-y)*v,x2=x+(tx-x)*u,y2=y+(ty-y)*u
    g.globalCompositeOperation='lighter';g.globalAlpha=(1-d/82)*(1-.65*e.aim)
    streak(g,x1,y1,x2,y2,4*scale,'#ff992689','#ee550000')
    streak(g,x1,y1,x2,y2,1.55*scale,'#fff8ce','#ffac4300')
    glow(g,x2,y2,5*scale,'#fffbad','#ffaa5830')
   }
   const age=d-42
   if(e.debris.length&&age>=0&&age<320){
    const icy=e.kind==='shield',soft=e.kind==='player'
    g.globalCompositeOperation='screen'
    if(age<85){
     g.globalAlpha=(1-age/85)*.86
     glow(g,tx,ty,h*(.048+age*.00035),'#fff9ec',icy?'#56d6ff90':'#ffae3666')
    }
    for(const p of e.debris){
     if(age>=p.life)continue
     const u=age*.001,v=Math.max(0,u-.017)
     const len=h*(soft ? .28 : .58)
     g.globalAlpha=(1-age/p.life)**1.3
     streak(g,tx+v*p.dx*len,ty+(p.dy*v+2*v*v)*len,tx+u*p.dx*len,ty+(p.dy*u+2*u*u)*len,
      scale*1.6,icy?'#75edff':soft?'#ffefe1':'#fff2a3',icy?'#a9ebff00':'#f7954700')
    }
   }
   if(d>18&&d<555){
    g.globalCompositeOperation='source-over'
    g.globalAlpha=.22*(1-d/555)**1.8*(1-.67*e.aim)
    for(let k=0;k<4;k++){
     const rx=x+(Math.sin(e.angle+k+d*.009)*.012+d*.00004)*h
     const ry=y-h*(.008*k+d*.00028)
     glow(g,rx,ry,h*(.021+d*.00011),'#d8d9dc','#b3b9bf9a')
    }
   }
   g.restore()
  }
 }
 return {fire,move,draw,clear}
}
