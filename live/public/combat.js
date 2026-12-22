// Each confirmed hit belongs to the shooter who caused it. Multiple
// shooters damaging the same player must never share the floating total.
export function damageCounter(){
 let current=null
 function clear(){current=null}
 function record(impact,now){
  if(!impact||impact.damage<=0||now-impact.t>1000||current&&impact.seq<=current.seq)return false
  const combine=current&&current.target===impact.target&&impact.t-current.t<730
  current={...impact,total:(combine?current.total:0)+impact.damage,shown:now}
  return true
 }
 function read(t){
  if(!current)return null
  const age=Math.max(0,t-current.shown)
  if(age>730)return null
  return {amount:current.total,age,target:current.target}
 }
 return {clear,record,read}
}

export function drawAmount(ctx,w,h,result){
 if(!result)return
 const {age,amount}=result
 const size=Math.max(20,Math.min(42,h*.067))*(1+.25*Math.exp(-age/70))
 ctx.save()
 ctx.font='bold '+size+'px Barlow, sans-serif'
 ctx.textAlign='center';ctx.lineJoin='round'
 ctx.globalAlpha=Math.min(1,(730-age)/220)
 const x=w/2+h*.066,y=h*(.447-.048*Math.min(1,age/460))
 ctx.strokeStyle='#090c15db';ctx.lineWidth=3
 ctx.shadowColor='#000a';ctx.shadowBlur=4
 ctx.strokeText(amount,x,y)
 ctx.fillStyle='white';ctx.shadowBlur=0;ctx.fillText(amount,x,y)
 if(result.name){
  ctx.font='bold '+Math.max(12,h*.03)+'px Barlow, sans-serif'
  ctx.fillStyle='#ffdb99'
  ctx.strokeText(result.name,x,y+15,84)
  ctx.fillText(result.name,x,y+15,84)
 }
 ctx.restore()
}

// Short-lived visual anchors use the same optical flow as plates. A drop
// stays within reach even if visual motion drifts or the phone has no gyro.
export function combatMotion(){
 let drop=null,lock=0,flight=null,claimed=0
 function clear(){drop=flight=null;lock=claimed=0}
 function move(dx,dy){
  if(drop){
   drop.x=Math.min(.5,Math.max(-.5,drop.x-dx))
   drop.y=Math.min(.29,Math.max(-.29,drop.y-dy))
  }
  if(flight){flight.x-=dx;flight.y-=dy}
 }
 function supply(available,t){
  if(!available||t<claimed){drop=null;lock=0;return null}
  if(!drop)drop={x:(Math.floor(t/1000)%2?1:-1)*.36,y:-.18}
  if(Math.hypot(drop.x,drop.y)<.078){if(!lock)lock=t}
  else lock=0
  return {...drop,hold:lock?Math.min(1,(t-lock)/380):0}
 }
 function claim(t){drop=null;lock=0;claimed=t+950}
 function launch(t){flight={at:t,x:0,y:0,spent:false}}
 function travel(t,throwAt,fuse){
  if(!throwAt||t<throwAt||t-throwAt>fuse+670){flight=null;return null}
  if(flight?.at!==throwAt)launch(throwAt)
  return {...flight,age:t-throwAt}
 }
 function spend(){if(flight)flight.spent=true}
 function shift(delta){if(flight)flight.at+=delta;lock=0}
 return {clear,move,supply,claim,travel,spend,shift}
}

export function drawPulse(g,w,h,flight,fuse){
 const {x,y,age}=flight
 if(age<245)return
 const elapsed=age-fuse
 g.save()
 g.translate(w/2,h/2);g.scale(h,h)
 if(elapsed<0){
  const f=Math.min(1,(age-245)/1040),arc=Math.sin(f*Math.PI)
  const u=x*f-.14*(1-f),v=y*f+.08*(1-f)-.26*arc
  g.translate(u,v);g.rotate(f*10)
  const k=.049*(1-f)**2+.012
  g.fillStyle='#223448';g.strokeStyle='#d6fdff';g.lineWidth=.002
  g.beginPath();g.roundRect(-k*.7,-k,k*1.4,k*2,k*.48);g.fill();g.stroke()
  g.fillStyle='#55eaff';g.fillRect(-k*.67,-k*.25,k*1.34,k*.55)
  g.beginPath();g.arc(0,0,k*1.7,0,Math.PI*2*(1-age/fuse))
  g.strokeStyle='#74f7ff';g.lineWidth=.004;g.stroke()
 }else{
  const t=elapsed/670
  g.translate(x,y)
  g.globalAlpha=1-t
  const glow=g.createRadialGradient(0,0,0,0,0,.15+.12*t)
  glow.addColorStop(0,'#fff8ce');glow.addColorStop(.28,'#ff9c46ad');glow.addColorStop(1,'#ff550000')
  g.fillStyle=glow;g.fillRect(-.3,-.3,.6,.6)
  for(let i=0;i<26;i++){
   const a=i*2.4,d=(.03+.16*t)*(1+.37*Math.cos(i*7))
   const u=Math.cos(a)*d,v=Math.sin(a)*d*.54-.095*t
   const cloud=g.createRadialGradient(u,v,0,u,v,.035+.09*t)
   cloud.addColorStop(0,i%3?'#483932ab':'#dfc9a4aa');cloud.addColorStop(1,'#766c5600')
   g.fillStyle=cloud;g.fillRect(u-.14,v-.14,.28,.28)
  }
  g.strokeStyle='#fff0bb';g.lineWidth=.003
  g.beginPath();g.ellipse(0,0,.04+.32*t,.01+.05*t,0,0,Math.PI*2);g.stroke()
 }
 g.restore()
}
