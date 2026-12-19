import {profile,advance,eligible,stock,startReload,collect,pulse} from './weapons.js'
// Coordinates use viewport height so aim and target size match on different phones.
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
export function range(start, random = Math.random, weapon = "r7", friend = false) {
 const gun=profile(weapon)
 const state = {
  ...stock(), start, end: start + 60000, hits: 0, shots: 0, score: 0, streak: 0, best: 0,
  weapon:gun.id, ammo: gun.capacity, reload: 0, due: 0, last: -Infinity, aimX: 0, aimY: 0, index: 0
 }
 let born = start, x = 0, y = 0, phase = 0, lastHit = null
 function next(t) {
  state.index++
  born = t + 230
  x = (random() - .5) * .86
  y = (random() - .5) * .38
  phase = random() * 2 * Math.PI
 }
 function aim(dx, dy) {
  state.aimX = clamp(state.aimX + dx,-.56,.56)
  state.aimY = clamp(state.aimY + dy,-.32,.32)
 }
 function tick(t) {
  if(state.reload && t >= state.reload){state.ammo = gun.capacity; state.reload = 0}
  if(friend || t < born || t >= state.end)return null
  const progress = (t-start)/60000, age = t-born
  if(age > 4800 - progress*1800){state.streak=0;next(t);return null}
  const a = phase + age*(.001 + .0018*progress)
  const dx = x + Math.sin(a)*.093 - state.aimX
  const dy = y + Math.sin(2*a)*.033 - state.aimY
  const r = .088 - .025*progress
  return {dx, dy, r, remaining: 1-age/(4800-progress*1800), distance: Math.hypot(dx,dy)}
 }
 function reload(t) {
  if(t>=state.end||t<state.start||state.throwAt&&t<state.throwAt+pulse.lock)return false
  return startReload(state,gun,t)
 }
 function spend(t,blast=false) {
  tick(t)
  if(t<state.start||t>=state.end)return false
  if(blast){
   if(!state.blastAt||t<state.blastAt||t>state.blastAt+900)return false
   state.blastAt=0
  }else{
   if(!eligible(state,t,gun.interval)||state.reload||!state.ammo||state.throwAt&&t<state.throwAt+pulse.lock)return false
   advance(state,t,gun.interval);state.ammo--
   if(!state.ammo)reload(t)
  }
  state.shots++
  return true
 }
 function fire(t,offset={x:0,y:0},onPlayer,blast=false) {
  if(friend&&typeof onPlayer!=='boolean'||!spend(t,blast))return null
  return resolve(t,offset,onPlayer,state.index,blast)
 }
 function resolve(t,offset,onPlayer,index,blast=false) {
  const target=tick(t)
  if(t<state.start||t>=state.end||index!==state.index)return {points:0}
  if(friend){
   if(!onPlayer){state.streak=0;return {points:0}}
   state.hits++;state.streak++;state.best=Math.max(state.best,state.streak)
   state.score+=100
   return {points:100}
  }
  // A plate falling should never interrupt the fire clock.
  if(!target)return {points:0}
  const distance=Math.hypot(target.dx-offset.x,target.dy-offset.y)
  const center=distance<=target.r*.38
  if(distance>target.r+(blast?pulse.radius:0)){state.streak=0;return {points:0}}
  state.hits++;state.streak++
  state.best=Math.max(state.best,state.streak)
  const points=(center?150:100)+10*Math.min(5,state.streak-1)
  lastHit={x:target.dx+state.aimX,y:target.dy+state.aimY,r:target.r,t}
  state.score+=points;next(t)
  return {points,center}
 }
 function shift(delta) {
  born+=delta
  if(lastHit)lastHit.t+=delta
  for(const k of ['start','end','last','due','reload','throwAt','blastAt','restock'])if(state[k]||k==='start')state[k]+=delta
 }
 function falling(t){
  if(!lastHit||t<lastHit.t||t>=lastHit.t+225)return null
  return {dx:lastHit.x-state.aimX,dy:lastHit.y-state.aimY,r:lastHit.r,fall:(t-lastHit.t)/225}
 }
 function launch(t){
  if(t<state.start||t>=state.end||state.reload||state.throwAt&&t<state.throwAt+pulse.cooldown)return false
  state.throwAt=t;state.blastAt=t+pulse.fuse
  return true
 }
 return {state,friend,aim,tick,reload,spend,resolve,fire,shift,falling,launch,
  pickup:t=>t>=state.start&&t<state.end&&collect(state,gun,t)}

}

export function drawPlate(ctx,target,w,h,mesh=false) {
 if(!target)return false
 const {dx,dy,r,remaining,distance}=target
 const x=w/2+dx*h,y=h/2+dy*h,size=r*h
 ctx.save()
 if(x<0||x>w||y<0||y>h){
  const angle=Math.atan2(dy,dx)
  ctx.translate(w/2+Math.cos(angle)*h*.28,h/2+Math.sin(angle)*h*.28)
  ctx.rotate(angle)
  ctx.fillStyle='#ff7237';ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-5,8);ctx.lineTo(-5,-8);ctx.fill()
 }else{
  ctx.translate(x,y)
  ctx.scale(size,size)
  if(!mesh){
   ctx.shadowColor='#0009';ctx.shadowBlur=8
   for(const [radius,color] of [[1,'#10151e'],[.91,'#fff3dc'],[.76,'#172634'],[.52,'#fff3dc'],[.38,'#ff5b1c'],[.08,'#ffe8ce']]){
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill()
    ctx.shadowBlur=0
   }
  }
  ctx.lineWidth=.064;ctx.strokeStyle=remaining>.25?'#54ecc7':'#ff7032'
  ctx.beginPath();ctx.arc(0,0,1.11,-Math.PI/2,Math.PI*(2*remaining-.5));ctx.stroke()
 }
 ctx.restore()
 return distance<=r
}
