// One definition for the renderer, local drill, input clock and game server.
// All times are milliseconds. These are game balancing values.
export const fullHealth=350
export const pulse={fuse:1950,lock:810,cooldown:15000,damage:92,radius:.135}
export const spareLimit=2,supplyDelay=3300
export function stock(){
 return {spares:spareLimit,restock:0,blastAt:0,throwAt:0}
}
export function canCollect(p,t){
 return p.spares<spareLimit&&t>=p.restock
}
export function startReload(p,gun,t){
 if(p.spares<=0||p.reload||p.ammo===gun.capacity)return false
 p.spares--
 p.reload=t+reloadTime(gun,p.ammo)
 return true
}
export function collect(p,gun,t){
 if(!canCollect(p,t))return false
 p.spares++;p.restock=t+supplyDelay
 if(!p.ammo&&!p.reload)startReload(p,gun,t)
 return true
}

export const weapons={
 p17:{id:'p17',name:'P17',type:'Pistol',interval:225,capacity:17,damage:23,empty:2140,tactical:1920,raise:150,impulse:1.12},
 r7:{id:'r7',name:'R7',type:'Rifle',interval:85,capacity:30,damage:20,empty:2100,tactical:1680,raise:162,impulse:1},
 v9:{id:'v9',name:'V9',type:'SMG',interval:67,capacity:30,damage:15,empty:1800,tactical:1480,raise:128,impulse:.71}
}
export const profile=id=>id==='p17'?weapons.p17:id==='v9'?weapons.v9:weapons.r7
export const reloadTime=(gun,ammo)=>ammo?gun.tactical:gun.empty

// Allow a slightly early arrival on the network, but charge every shot against
// a cumulative deadline. Idle time never accumulates credits for a burst.
export function eligible(p,t,interval){
 return !p.due||t>=p.due-interval*.48
}
export function advance(p,t,interval){
 p.due=(p.due&&t-p.due<=interval*.48?p.due:t)+interval
 p.last=t
}

// Run independently of rendering. Carry timer rounding into the next deadline,
// discard backlog after a stall, and only fire once per callback.
export function trigger(emit,clock=()=>performance.now(),later=setTimeout,cancel=clearTimeout){
 let token,deadline=-Infinity,active=false
 function release(){active=false;cancel(token)}
 function reset(){release();deadline=-Infinity}
 function press(interval,auto){
  if(active)return
  active=true
  function pulse(){
   if(!active)return
   const t=clock()
   if(t>=deadline){
    const success=emit(t)
    if(success){
     const late=t-deadline
     // Smooth ordinary jitter over two cycles. Never dump missed shots.
     deadline=t+interval-(late<interval ? Math.min(late,interval*.36) : 0)
    }
    else deadline=t+Math.min(24,interval)
    if(!auto||!active)return
   }
   token=later(pulse,Math.max(1,Math.ceil(deadline-clock())))
  }
  pulse()
 }
 return {press,release,reset}
}

// Recoil is in viewport-height units. A shared sample drives the reticle,
// game collision tests and effect endpoints. The camera itself never moves.
export function recoil(){
 let started=-Infinity,chain=0,horizontal=0,vertical=0,scale=1
 const drift=[.002,-.001,.002,.004,.003,-.003,-.004,.001,-.002,.003,-.001,.002]
 function sample(t,ads){
  const dt=Math.max(0,t-started)
  const fade=Math.exp(-Math.max(0,dt-53)/102)
  const punch=(1-Math.exp(-dt/5))*Math.exp(-dt/39)
  const returnWave=dt>58&&dt<600?Math.sin((dt-58)*.036)*Math.exp(-(dt-58)/53):0
  const k=scale*(1-.63*ads)
  const kick=(punch-.17*returnWave)*k
  return {
   x:horizontal*fade*k,
   y:-vertical*fade*k-.009*kick,
   kick,roll:(horizontal*2*fade+drift[chain%drift.length]*punch*4)*k,
   bloom:Math.min(1,(vertical*14+punch*.63)*k)
  }
 }
 function tap(t,gun){
  const dt=t-started
  const decay=Math.exp(-Math.max(0,dt-52)/106)
  if(dt>230)chain=0
  scale=gun.impulse
  horizontal=horizontal*decay+drift[chain%drift.length]
  vertical=Math.min(.048,vertical*decay+(chain===0 ? .009 : .013))
  chain++;started=t
 }
 return {sample,tap,clear(){started=-Infinity;chain=horizontal=vertical=0}}
}
