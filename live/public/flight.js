// Balance values in game milliseconds. A size band is deliberately coarse.
// A tracked sleeve, hand or printed badge is not a reliable depth reference.
const durations={p17:[56,88,135],r7:[42,67,108],v9:[50,82,124]}
export function visualBand(headHeight){
 if(!(headHeight>0&&headHeight<=1))return 1
 return headHeight>=.22?0:headHeight<.106?2:1
}
export function flightTime(gun,band){
 if(!Number.isInteger(band)||band<0||band>2)return null
 return durations[gun.id][band]
}
// Keep one pending ray per launch. Subsequent recoil and aim changes cannot
// steer earlier shots. Only scene motion changes their projection.
export function flights(arrive,clock=()=>performance.now(),later=setTimeout,cancel=clearTimeout){
 const active=new Set()
 function launch(ray,delay,data){
  const shot={x:ray.x,y:ray.y,data,due:clock()+delay}
  active.add(shot)
  function finish(){
   if(!active.has(shot))return
   const dt=clock()-shot.due
   if(dt<0){shot.timer=later(finish,Math.ceil(-dt));return}
   active.delete(shot)
   if(dt<=260)arrive(shot)
  }
  shot.finish=finish
  shot.timer=later(finish,delay)
  return shot
 }
 function flush(){
  // Handle due samples before a costly WebGL frame can delay the timer.
  const t=clock()
  for(const shot of active)if(shot.due<=t){cancel(shot.timer);shot.finish()}
 }
 return {launch,flush,move(dx,dy){for(const a of active){a.x-=dx;a.y-=dy}},
  clear(){for(const a of active)cancel(a.timer);active.clear()}}
}
