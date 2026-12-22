import {cueState,matchingProtocol,handCue,canLink,host,teamNames,validTime,maxMinutes,modeTitle,enemies,teamStats,ranking,winner,timeLabel,roomCode,lobbyHint} from './rules.js'
import {supplyStation} from './supply.js'
import {onBadge} from './badge.js'
import {damageCounter,drawAmount,combatMotion,drawPulse} from './combat.js'
import {pulse,canCollect,fullHealth,profile,weapons,trigger,recoil,reloadTime} from './weapons.js'
import {locationWatch} from './proximity.js'
import {flights,visualBand,flightTime,trajectory} from './flight.js'
import {observeScene} from './scene.js'
import {onTorso} from './pose.mjs'
import {effects} from './effects.js'
import {soundBank} from './sound.js'
import {range,drawPlate} from './range.js'
import {createTracker,canTag,playersAt} from './tracker.js'
import {rig} from './view.js'
const $=id=>document.getElementById(id)
const paths={rounds:'M7 18V7L10 2L13 7V18ZM6 21H14M16 9L18 5L20 9V18H16M15 21H21',aim:'M4 9V5h4m8 0h4v4m0 6v4h-4m-8 0H4v-4 M12 7a5 5 0 1 1-.01 0 M12 11v2',cross:'M5 5L19 19M19 5L5 19',pause:'M8 5V19 M16 5V19',arrow:'M4 12h16m-6-6 6 6-6 6',play:'M6 3v18l14-9Z',users:'M11 11a4 4 0 1 0-1 0Z M2 21v-2q0-5 8-5t8 5v2 M17 3q6 4 0 8 M19 15q4 1 3 6',code:'M4 4h16v16H4z M8 12h8 M12 8l4 4-4 4',sound:'M2 9h5l6-5v16l-6-5H2Z M16 8q4 4 0 8 M19 5q7 7 0 14',mute:'M2 9h5l6-5v16l-6-5H2Z M16 9l6 6m0-6-6 6',shield:'M12 2 3 6v7q2 6 9 9 7-3 9-9V6Z',reload:'M21 12a9 9 0 1 1-3-7l3 3 M21 2v6h-6',fire:'M12 4a8 8 0 1 1-.01 0M12 1v6m0 10v6M1 12h6m10 0h6M12 11v2'}
const icon=id=>'<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(b=>b.innerHTML=icon(b.dataset.icon))
for(let id of ['sound','shield','reload'])$(id).innerHTML=icon(id)
let station=null
const damage=damageCounter(),motion=combatMotion()
const sound=soundBank(),scene=observeScene(),fxShots=effects()
const {tone,unlock}=sound
$('sound').onclick=()=>{$('sound').innerHTML=icon(sound.toggle()?'mute':'sound');tone()}
const panel=$('panel'),cam=$('cam'),game=$('game'),fx=$('fx'),ctx=fx.getContext('2d')
let cameraReady=false,drill=null,drag=null,pausedAt=0,gyro=false,startedFullscreen=false
const layer=$('rangeLayer'),plates=layer.getContext('2d')
let pairing=null
let room,preview=false,me,clock=0,epoch=0,seq=0,playing=false,paused=false,held=false,render,stream,tracker
let hit,hitSeat,noticeUntil,reloadAt,sway=0,targets=[],lastHP,lastCountdown
const spray=recoil(),inFlight=flights(arrive)
let outdoor=false,lastLocationStatus=''
const proximity=locationWatch(sample=>{
 if(socket?.readyState===1)send(sample?'fix':'forget',undefined,sample?.age,sample||{})
},status=>{
 if(status!==lastLocationStatus&&playing&&!paused)message(status,1600)
 lastLocationStatus=status
})
function outdoorSetting(){
 return '<label class="outdoor"><input type="checkbox" id="outdoor" '+(outdoor?'checked':'')+'><span><b>Outdoor check</b> · Optional. While playing, send your approximate location to the server to reject distant matches. Expires in 8s. Hidden from players.</span></label>'
}
function bindOutdoor(){
 $('outdoor').onchange=e=>{
  outdoor=e.target.checked;proximity.reset();lastLocationStatus=''
 }
}
function updateOutdoor(){
 if(outdoor&&online&&!document.hidden&&!drill&&ready()&&hasCamera()&&w>=h)proximity.start()
 else proximity.stop()
}
const triggerClock=trigger(shoot)
let reloadDuration=0,emptyReload=false,automatic=true,fireInput=null,scopeInput=null
let gun=weapons.p17,unconfirmed=[],aimSince=0,lastHaptic=-Infinity
const labels={}
function display(id,value){
 if(labels[id]===value)return
 labels[id]=value
 $(id).textContent=value
}
const arsenal=Object.values(weapons)
function chooseWeapon(next){
 gun=next
 const id=gun.id
 $('weaponIndex').textContent='0'+(arsenal.indexOf(gun)+1)+' / 0'+arsenal.length
 $('showcase').src='/'+id+'.webp'
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('showcase').animate([
  {transform:'translateX(6%) scale(.96)',opacity:.2},{transform:'none',opacity:1}
 ],{duration:240,easing:'ease-out'})
 $('showcase').alt=gun.name+' '+gun.type
 $('steppers').innerHTML=arsenal.map(g=>'<i class="'+(g===gun?'selected':'')+'"></i>').join('')
 $('className').textContent=gun.type
 $('modelName').textContent=gun.name
 $('power').textContent=gun.damage
 $('rounds').textContent=gun.capacity
 $('rate').textContent=Math.round(60000/gun.interval)
 for(const v of arsenal)$(v.id)?.setAttribute('aria-pressed',String(v===gun))
 try{localStorage.realmGun=id}catch{}
}
try{if(localStorage.realmGun)gun=profile(localStorage.realmGun)}catch{}
chooseWeapon(gun)
function cycle(step){
 chooseWeapon(arsenal[(arsenal.indexOf(gun)+step+arsenal.length)%arsenal.length])
}
$('previous').onclick=()=>cycle(-1)
$('next').onclick=()=>cycle(1)
let swipe
$('showcase').onpointerdown=e=>{swipe=e.clientX;e.target.setPointerCapture(e.pointerId)}
$('showcase').onpointerup=e=>{if(Math.abs(e.clientX-swipe)>35)cycle(e.clientX<swipe?1:-1)}
function renderer(){
 if(render===undefined){
  try{render=rig($('gl'))}catch{render=null;console.warn('3D view unavailable')}
 }
 return render
}
$('inspect').onclick=()=>{
 popup(gun.name+'  /  '+gun.type,'<canvas id="turntable" tabindex="0" aria-label="Rotate with touch or arrow keys"></canvas><small class="inspectHint">Drag to rotate · Double tap to reset</small>',()=>panel.close())
 const view=$('turntable')
 if(!renderer()){
  view.outerHTML='<img class="fallback" src="/'+gun.id+'.webp" alt="'+gun.name+'">'
  panel.querySelector('.inspectHint').textContent='3D preview requires WebGL 2'
  return
 }
 let yaw=-.32,tilt=.15,drag=null,frame=0,tap=0
 function draw(){
  frame=0
  if(!view.isConnected||!panel.open||playing)return
  const k=Math.min(2,Math.max(1.35,devicePixelRatio),1250/view.clientWidth)
  const width=Math.max(1,Math.round(view.clientWidth*k)),height=Math.max(1,Math.round(view.clientHeight*k))
  if(view.width!==width||view.height!==height){view.width=width;view.height=height}
  render.inspect(gun.id,view,yaw,tilt)
 }
 function queue(){if(!frame)frame=requestAnimationFrame(draw)}
 view.onpointerdown=e=>{
  if(drag)return
  drag={x:e.clientX,y:e.clientY,yaw,tilt,id:e.pointerId}
  view.setPointerCapture(e.pointerId)
 }
 view.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  yaw=drag.yaw+(e.clientX-drag.x)*.012
  tilt=drag.tilt+(e.clientY-drag.y)*.012
  queue()
 }
 view.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return
  if(Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<6){
   if(tap&&performance.now()-tap<380){yaw=-.32;tilt=.15;queue()}
   tap=performance.now()
  }
  drag=null
 }
 view.onlostpointercapture=()=>{drag=null}
 view.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return
  e.preventDefault()
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')yaw+=e.key==='ArrowLeft'?-.14:.14
  else tilt+=e.key==='ArrowUp'?-.14:.14
  queue()
 }
 const observer=new ResizeObserver(queue)
 observer.observe(view)
 panel.addEventListener('close',()=>observer.disconnect(),{once:true})
 queue()
}
function loadout(){
 return '<div class="loadout arsenal" role=group aria-label="Choose weapon">'+arsenal.map(g=>
  '<button type=button id="'+g.id+'" aria-pressed="'+(gun===g)+'"><img alt="" src="/'+g.id+'.webp"><b>'+g.name+' '+g.type+'</b><small>'+Math.round(60000/g.interval)+' RPM</small></button>'
 ).join('')+'</div>'
}
function setupLoadout(){
 for(const g of arsenal)$(g.id).onclick=()=>chooseWeapon(g)
}
function lockLoadout(value){
 for(const g of arsenal)if($(g.id))$(g.id).disabled=value
}
function ammoLeft(){return Math.max(0,me.ammo-(drill?0:unconfirmed.length))}
function release(){
 held=false;fireInput=null;triggerClock.release()
 $('fire').classList.remove('pressed')
}
function mode(){
 $('fireMode').textContent=automatic?'AUTO':'SINGLE'
 $('weapon').setAttribute('aria-label',automatic?'Automatic fire. Switch to single':'Single fire. Switch to automatic')
}
$('weapon').onclick=()=>{
 if(!playing||preview||paused||reloadAt)return
 release();automatic=!automatic;mode();message(automatic?'AUTO':'SINGLE',520)
}
let ads=0,aiming=false,lastFrame=0,pitch=0,shotVisual=0,pendingShot=false
function aim(value){
 aiming=!!(value&&render)
 $('aim').setAttribute('aria-pressed',String(aiming))
}
function toggleAim(){if(playing&&!preview&&!paused&&!reloadAt&&me.hp>0&&!throwing(now()))aim(!aiming)}
$('aim').onpointerdown=e=>{
 if(scopeInput!==null||!playing||paused||reloadAt)return
 scopeInput=e.pointerId;aimSince=performance.now()
 e.currentTarget.setPointerCapture(e.pointerId)
 toggleAim()
}
$('aim').onlostpointercapture=e=>{
 if(e.pointerId===scopeInput){
  if(performance.now()-aimSince>245)aim(false)
  scopeInput=null
 }
}
$('aim').onclick=e=>{if(e.detail===0)toggleAim()}
function clearEffects(){
 inFlight.clear()
 station?.reset()
 release();triggerClock.reset();spray.clear();damage.clear();scopeInput=null
 scene.reset();fxShots.clear();render?.clear();aim(false)
 ads=sway=pitch=lastFrame=shotVisual=0;pendingShot=false
}
// A congested 3D renderer may draw less often than the pose worker can
// process frames. Keep sampling independently while preserving its one-job cap.
let posePulse
function startSampling(){
 clearInterval(posePulse)
 if(tracker)posePulse=setInterval(()=>{
  if(playing&&!paused&&me.hp&&!document.hidden&&w>=h&&performance.now()-lastFrame>=70&&hasCamera()){
   tracker?.sample(cam,w,h)
  }
 },85)
}
function stopCamera(){
 proximity.reset();outdoor=false;lastLocationStatus=''
 station?.stop();station=null
 clearInterval(posePulse)
 clearEffects();sound.stop()
 cameraReady=false;tracker?.stop();tracker=null
 stream?.getTracks().forEach(t=>t.stop());stream=null;cam.pause();cam.srcObject=null
 targets=[];held=false
}
let nickname='',online=true
try{nickname=localStorage.realmName||''}catch{}
const now=()=>Date.now()+clock
function popup(title,body,back=leave){
 panel.innerHTML='<div class=row><div class=eyebrow>REALM &nbsp; / &nbsp; AR</div><button type=button id=close aria-label=Close>'+icon('cross')+'</button></div><h2>'+title+'</h2>'+body+'<div id=error role=alert></div>'
 $('close').onclick=e=>{e.preventDefault();e.stopPropagation();back()};panel.oncancel=e=>{e.preventDefault();back()}
 // Fullscreen may have placed the root above an already open dialog.
 if(panel.open)panel.close()
 panel.showModal()
 panel.scrollTop=0
}
function message(s,ms=1450){$('notice').textContent=s;noticeUntil=now()+ms}
function error(s){if(panel.open)$('error').textContent=s;else message(s)}
function leave(){
 endPairing();clearCombat();epoch++;held=playing=paused=false
 drop();attempts=0;online=true;stopCamera()
 drill=drag=null;gyro=false;layer.hidden=true
 game.classList.remove('training','preview','waiting')
 try{screen.orientation.unlock()}catch{}
 if(startedFullscreen&&document.fullscreenElement)document.exitFullscreen().catch(()=>{})
 startedFullscreen=false
 game.hidden=true;$('home').hidden=false;panel.close();panel.replaceChildren()
 room=null;preview=false;clock=0;seq=0
 if(location.search)history.replaceState({},'',location.pathname)
}
const consent='Use a private space with everyone’s consent. Face and body tracking runs on your phone. Camera images and face measurements stay on this phone and clear after play.'
const badgeConsent='Wear your assigned badge with the complete square visible. Camera frames stay on your phone. Play in a clear, private space.'
$('help').onclick=()=>{
 popup('How to play',
  '<p>Play in landscape with everyone’s consent. One host creates a room. Everyone else joins with its six-character code. Enable the camera on every phone. Each player sees their own view.</p>'+
  '<p><b>Hand signal</b> · After Start, show both signs in order to each camera with the same hand. Repeat if lost.</p>'+
  '<p><b>Face + body</b> · Link one player at a time. Keep phones below chin level and follow the tilt cue. <b>Badges</b> · Show your assigned square on your turn. Aim inside the printed pattern.</p>'+
  '<p>Camera frames stay on the device. Keep the same visible opponent under the shot until it lands. Amber TRACK follows a visible detail. Allies are blue. Only confirmed damage shows a number.</p>'+
  '<p>Hold Fire or tap Auto to switch to single shots. Tap Aim for sights, the circular arrow to reload, or the blue magazine to restock. Pause opens the standings.</p>'+
  '<button id=ok class=hot>Got it</button>')
 $('ok').onclick=leave
}
let socket=null,session='',retryTimer=0,attempts=0,activeCode=''
function drop(){
 clearTimeout(retryTimer)
 if(socket){
  const old=socket;socket=null
  if(old.readyState===1)old.send(JSON.stringify({op:'leave'}))
  old.close()
 }
}
function send(op,target,age,extra={}){
 if(online&&socket?.readyState===1){
  const id=++seq
  const matching=op==='ready'?matchingProtocol(room?.tracking):undefined
  socket.send(JSON.stringify({...extra,op,target,seq:id,age,matching,roster:room?.roster,round:room?.start}))
  return id
 }
 else message('RECONNECTING')
}
async function rpc(body){
 if(!window.isSecureContext||!crypto.randomUUID)throw Error('Open this game over HTTPS in a current phone browser.')
 activeCode=body.op==='create'?Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[x%31]).join(''):roomCode(body.code)
 if(!activeCode)throw Error('Enter six letters or digits 2–9 from the host’s screen.')
 session=crypto.randomUUID()
 const token=epoch
 for(let n=0;;n++){
  try{return await connect(body)}
  catch(e){
   if(!e.retry||n>=4||token!==epoch)throw e
   await new Promise(ok=>setTimeout(ok,300*(n+1)))
   if(token!==epoch)throw Error('Cancelled')
  }
 }
}
function connect(body){
 return new Promise((resolve,reject)=>{
  const ws=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/ws?room='+activeCode)
  let accepted=false,watchdog
  const timer=setTimeout(()=>{if(!accepted)ws.close()},8500)
  ws.onopen=()=>{if(socket===ws)ws.send(JSON.stringify({...body,key:session}))}
  ws.onmessage=e=>{
   if(socket!==ws)return
   clearTimeout(watchdog)
   watchdog=setTimeout(()=>{
    if(socket!==ws||!accepted)return
    socket=null;ws.close();reconnect()
   },16000)
   const r=JSON.parse(e.data)
   if(r.outside){message('Outside play area · check location');return}
   if(r.error){
    if(!accepted){
     clearTimeout(timer);socket=null;ws.close()
     const err=Error(r.retry?'Room unavailable. Check the code or ask the host to open a new room.':r.error)
     err.retry=!!r.retry;reject(err)
    }
    else if(r.error==='Session expired'){leave();popup('Session expired','<p>Join the room again from the lobby.</p>')}
    else error(r.error)
    return
   }
   r.code=activeCode;r.key=session;online=true;attempts=0
   if(!accepted){accepted=true;clearTimeout(timer);resolve(r);return}
   receive(r)
  }
  ws.onclose=e=>{
   clearTimeout(timer);clearTimeout(watchdog)
   if(socket!==ws)return
   if(!accepted){reject(Error('Could not reach the arena'));return}
   if(e.code===1000&&e.reason==='Left'){leave();return}
   reconnect()
  }
 })
}
function reconnect(){
 online=false;release();proximity.stop();inFlight.clear();unconfirmed=[];message('RECONNECTING')
 tracker?.clear();targets=[]
 if(room&&!room.start&&!room.linking)updateLobby()
 const token=epoch
 if(++attempts>9){leave();popup('Disconnected','<p>Session expired. Join a new room.</p>');return}
 retryTimer=setTimeout(async()=>{
  if(token!==epoch)return
  try{
   const r=await connect({op:'join',resume:true})
   if(token!==epoch)return
   receive(r)
   // Permission can finish while offline, or the ready packet can be lost.
   if(room&&cameraReady&&!r.start&&!r.linking&&!me.ready)send('ready')
  }catch(e){
   if(token!==epoch)return
   if(e.message==='Session expired'){leave();popup('Session expired','<p>Join the room again from the lobby.</p>');return}
   reconnect()
  }
 },Math.min(2500,400*attempts))
}
function receive(r){
 if(!room||preview||drill)return
 const old=room;room=r;clock=r.t-Date.now();me=r.players.find(a=>a.id===r.me)
 if(!me)return leave()
 unconfirmed=unconfirmed.filter(id=>id>me.seq&&id!==r.rejected)
 if(r.done){
  if(!old.done||r.players[0]?.id!==old.players[0]?.id)results()
  return
 }
 if(!r.start){
  if(old.start){seq=0;playing=paused=false;stopCamera();clearCombat();game.hidden=true;$('home').hidden=false;lobby();return}
  if(r.linking){
   if(pairing&&old.roster!==r.roster){endPairing();tracker?.forget()}
   if(cameraReady&&!pairing)startPairing('group')
   return
  }
  if(pairing){endPairing();tracker?.forget();game.classList.add('waiting');lobby()}
  else updateLobby()
  return
 }
 if(!old.start)begin()
 if(playing){
  for(const rival of r.players)if(rival!==me&&rival.shot>(old.players.find(q=>q.id===rival.id)?.shot||0)){
   if(!paused){
    const tracked=targets.find(o=>o.player?.id===rival.id)
    sound.shot(true,tracked?.pan||0,rival.weapon)
    if(tracked?.expires>=performance.now())fxShots.opponentShot(performance.now(),rival.id)
   }
  }
  const before=old.players.find(q=>q.id===me.id)
  if(before&&me.hp&&before.hp&&before.restock!==me.restock&&me.restock&&!paused)gotMagazine()
  for(const q of r.players){
   if(q.id!==me.id&&q.throwAt&&q.throwAt!==old.players.find(v=>v.id===q.id)?.throwAt&&!paused){
    sound.play('rifle1',.3,{rate:.56,cutoff:1200,delay:Math.max(0,(q.throwAt+pulse.fuse-r.t)/1000)})
   }
  }
  if(!paused&&me.blocked&&me.blocked!==before?.blocked){
   fxShots.confirm(me.blocked,'shield',performance.now())
   message('SHIELD BLOCK',480)
   sound.play('plate',.32,{rate:1.27})
  }
  const impact=me.impact
  if(!paused&&impact&&impact.seq!==before?.impact?.seq&&damage.record(impact,r.t)){
   hit=r.t;hitSeat=impact.target
   fxShots.confirm(impact.shot,'player',performance.now())
   sound.play('armor',.46)
  }
  if(lastHP>me.hp)hurt()
  if(!me.hp&&lastHP){proximity.stop();inFlight.clear();station?.reset();motion.clear();damage.clear();tracker?.clear();targets=[];release();unconfirmed=[];aim(false);reloadAt=0}
  if(paused&&panel.querySelector('.board'))panel.querySelector('.board').outerHTML=board(room)
  if(me.reload&&!reloadAt&&me.reload>r.t&&me.hp)animateReload(!me.ammo,me.reload)
  if(!me.reload&&reloadAt&&me.ammo===gun.capacity&&!unconfirmed.length)reloadAt=0
  const prior=old.players.find(a=>a.id===me.id)
  if(prior&&me.score>prior.score){message(me.streak>1?me.streak+'× STREAK':'RIVAL DOWN',880);tone(770,1340,.26)}
  lastHP=me.hp
 }
}

function settings(r={}){
 return '<div class=ruleset><label>Battle<select id=teams><option value=0>Free for all</option><option value=1 '+(r.teams?'selected':'')+'>Teams · 3v3 max</option></select></label><label>Lives<select id=mode><option value=duel>Respawns</option><option value=royale '+(r.mode==='royale'?'selected':'')+'>One life</option></select></label><label>Minutes<input type=number inputmode=numeric id=minutes min=1 max='+maxMinutes+' step=1 value='+(r.minutes||3)+'></label><label>Resupply<select id=restock><option value=local>Personal</option><option value=station '+(r.station?'selected':'')+'>Printed station</option></select></label></div>'
}
function readSettings(){
 const minutes=$('minutes').valueAsNumber
 if(!validTime(minutes)){error('Enter 1 to '+maxMinutes+' whole minutes.');$('minutes').focus();return null}
 return {minutes,station:$('restock').value==='station',teams:$('teams').value==='1',mode:$('mode').value}
}
function form(op,code=''){
 const create=op==='create'
 const trackingField='<label>Player detection<select id=tracking><option value=hands>Hand signal · no face</option><option value=face>Face + body</option><option value=badges>Player badges</option></select></label>'
 popup(create?'Create room':'Join room','<div class="roomFields"><label>Call sign<input maxlength=12 id=name placeholder="Optional"></label>'+(create?trackingField:'<label>Room code<input id=code maxlength=6 autocapitalize=characters placeholder="6 characters"></label>')+'</div>'+(create?settings():'<p>Enter the code shown on the host’s screen.</p>')+loadout()+'<button class=hot id=go>'+(create?'Open lobby':'Join room')+' →</button>')
 setupLoadout()
 $('name').value=nickname
 if($('code')){
  $('code').maxLength=12
  $('code').value=code
  $('code').oninput=e=>{e.target.value=e.target.value.toUpperCase().replace(/[\s-]/g,'')}
  $('code').onkeydown=e=>{if(e.key==='Enter')$('go').click()}
 }
 $('go').onclick=async()=>{
  const config=create?readSettings():{}
  if(!config)return
  let token=epoch
  nickname=$('name').value.replace(/[^a-z0-9 _-]/gi,'')
  try{localStorage.realmName=nickname}catch{}
  $('go').disabled=true;lockLoadout(true)
  $('go').textContent=create?'Creating room…':'Joining room…'
  $('error').textContent=''
  try{
   const r=await rpc({op,name:nickname,weapon:gun.id,...config,tracking:$('tracking')?.value,code:$('code')?.value.trim().toUpperCase()})
   if(epoch!==token)return
   room=r;clock=r.t-Date.now();me=r.players.find(p=>p.id===r.me);lobby()
  }catch(e){if(token===epoch){error(e.message);$('go').textContent='Try again';$('go').disabled=false;lockLoadout(false)}}
 }
}
$('create').onclick=()=>form('create');$('join').onclick=()=>form('join')
let lobbyKey='',editing=false
function lobby(){
 editing=false;lobbyKey=''
 const badgeSheet=room.tracking==='badges'?'<a class=badgeSheet href="/badges.html" target="_blank" rel="noopener">Print badges</a>':''
 popup(room.code,'<div id=roomSummary></div><div class=roster id=members></div><p id=rule></p>'+outdoorSetting()+'<div class=actions><button id=share>Copy invite</button><button id=configure>Rules</button>'+badgeSheet+'<button id=ready class=hot>Agree &amp; enable camera</button><button id=link class=hot hidden>Link players</button></div><small id=wait></small>')
 bindOutdoor()
 $('share').onclick=async()=>{
  const url=location.origin+'/?join='+room.code
  try{await navigator.clipboard.writeText(url);$('share').textContent='Copied ✓'}
  catch{error('Share the room code '+room.code)}
 }
 $('configure').onclick=()=>{
  editing=true
  popup('Match rules',settings(room)+'<p>One life ends when only one player or team remains.'+(room.temporary?' This room uses temporary storage. Longer matches may disconnect.':'')+'</p><button id=saveRules class=hot>Save rules</button>',lobby)
  $('saveRules').onclick=()=>{
   const next=readSettings()
   if(next&&send('settings',null,null,next))lobby()
  }
 }
 $('ready').onclick=enable
 $('link').onclick=()=>send(room.tracking==='hands'?'start':'link')
 updateLobby()
}
function updateLobby(){
 if(editing||!$('members'))return
 const mine=host(room)
 const badges=room.tracking==='badges',hands=room.tracking==='hands'
 const key=JSON.stringify([room.temporary,room.station,room.players.map(a=>[a.id,a.name,a.ready,a.team]),cameraReady,room.mode,room.teams,room.minutes,online,badges,hands])
 if(lobbyKey===key)return
 lobbyKey=key
 $('roomSummary').textContent=modeTitle(room)+'  /  '+room.minutes+' MIN  /  '+room.players.length+' OF 6'
 $('members').innerHTML=room.players.map((a,i)=>{
  const movable=room.teams&&(mine||me.id===a.id&&room.players.filter(p=>p.team!==a.team).length<3)
  const tag=room.teams?teamNames[a.team]:profile(a.weapon).name
  const badge=badges&&a.name!==a.id?'<span class=badgeLabel>'+a.id+'</span>':''
  return '<div class="seat '+(room.teams?'side'+a.team:'')+'"><strong>'+(i===0?'★ ':'')+a.name+(a.id===me.id?' · YOU':'')+'</strong>'+badge+'<small class="'+(a.ready?'lit':'')+'">'+(a.ready?'✓':'…')+'</small>'+(movable?'<button data-move="'+a.id+'" aria-label="Switch '+a.name+' team">'+tag+' ⇄</button>':'<b>'+tag+'</b>')+'</div>'
 }).join('')
 let swapping
 for(const b of $('members').querySelectorAll('[data-move]'))b.onclick=()=>{
  const selected=room.players.find(p=>p.id===b.dataset.move)
  if(swapping){
   if(selected.team!==swapping.team)send('team',selected.id,null,{swap:swapping.id})
   swapping=null;lobbyKey='';updateLobby()
  }else if(mine&&room.players.filter(p=>p.team!==selected.team).length===3){
   swapping=selected
   b.style.outline='2px solid #ff9a66'
   $('wait').textContent='Select someone on the other team to swap with '+selected.name+'. Tap again to cancel.'
  }else send('team',selected.id)
 }
 const instructions=hands?'Show '+handCue(me.id)+' to each camera. Hold each sign for 1 second with the same hand. Repeat if lost. Frames stay on this phone. Play privately with consent.':badges?'Your badge is '+me.id+'. '+badgeConsent:consent
 $('rule').textContent=instructions+(room.temporary?' Temporary room · joins can fail across servers.':'')
 if(room.station){
  const link=document.createElement('a')
  link.textContent=' Print one shared supply station'
  link.href='/station.html';link.target='_blank';link.rel='noopener';link.className='printStation'
  $('rule').append(link)
 }
 $('link').textContent=hands?'Start match':badges?'Link badges':'Link players'
 $('ready').hidden=cameraReady
 $('configure').disabled=!online
 $('configure').hidden=!mine
 $('link').hidden=!mine||!cameraReady
 $('link').disabled=!online||!canLink(room)
 $('wait').textContent=lobbyHint(room,online,cameraReady)
}
$('train').onclick=practiceMenu
function practiceMenu(){
 popup('Solo practice','<div class="loadout practiceMode"><button id=platesMode aria-pressed=true>Plates</button><button id=friendMode aria-pressed=false>Friend</button></div><p id=practiceHint></p>'+loadout()+'<button id=backyard class=hot>Start camera practice</button>')
 setupLoadout()
 function select(friend){
  $('platesMode').setAttribute('aria-pressed',String(!friend))
  $('friendMode').setAttribute('aria-pressed',String(friend))
  $('practiceHint').textContent=friend?'60 seconds · '+consent:'60 seconds · Moving plates only. Turn or drag to aim.'
  $('backyard').textContent=friend?'Agree & start face matching':'Start camera practice'
 }
 $('platesMode').onclick=()=>select(false)
 $('friendMode').onclick=()=>select(true)
 select(false)
 $('backyard').onclick=startRange
}
function hasCamera(){
 const track=stream?.getVideoTracks()[0]
 return track?.readyState==='live'&&!track.muted&&!cam.paused&&cam.readyState>=2
}
async function startRange(){
 const ticket=++epoch
 const friend=drill?.friend??($('friendMode')?.getAttribute('aria-pressed')==='true')
 let loading=false
 unlock()
 if(!stream||stream.getVideoTracks()[0]?.readyState!=='live'){
  stopCamera()
  lockLoadout(true)
  for(const id of ['backyard','platesMode','friendMode'])$(id)?.setAttribute('disabled','')
  try{
   const motion=window.DeviceMotionEvent
   gyro=!friend&&!!motion
   if(!friend&&motion?.requestPermission){
    gyro=false
    try{motion.requestPermission().then(v=>{if(ticket===epoch)gyro=v==='granted'}).catch(()=>{})}catch{}
   }
   landscape()
   if(friend)startTracking(true)
   const input=await openCamera()
   if(epoch!==ticket){input.getTracks().forEach(track=>track.stop());return}
   stream=input;cam.hidden=false;cam.srcObject=stream;game.hidden=false;game.classList.add('waiting')
   await cam.play()
   if(epoch!==ticket)return
   if(friend){
    loading=true
    $('backyard').textContent='Loading face model…'
    await tracker.loaded
    if(epoch!==ticket)return
   }
  }catch{
   if(epoch!==ticket)return
   stopCamera();game.hidden=true;gyro=false
   drill=null;playing=paused=false;$('home').hidden=false
   practiceMenu();if(friend)$('friendMode').click()
   error(loading?'Could not load player tracking. Check your connection and retry.':'Allow rear camera access in your browser, then try again.')
   return
  }
 }
 tracker?.clear()
 if(friend){startPairing('friend');return}
 drill=range(Date.now()+2500,Math.random,gun.id,false)
 begin()
}
function pauseRange(){
 if(!playing||paused||!drill)return
 pausedAt=now();held=false;drag=null;paused=true;tracker?.clear();targets=[];sound.stop();clearEffects()
 async function resume(){
  unlock()
  if(!hasCamera()){
   if(!stream||stream.getVideoTracks()[0]?.readyState!=='live'){
    stopCamera();game.hidden=true;$('home').hidden=false;playing=paused=false;drill=null
    practiceMenu();error('Camera disconnected. Start practice again to reconnect.')
    return
   }
   try{await cam.play()}catch{}
   if(!paused||!drill)return
   if(!hasCamera()){error('Camera paused. Return to the browser and tap Resume.');return}
  }
  const delta=now()-pausedAt
  motion.shift(delta);drill.shift(delta);room.start=me.start;room.end=me.end
  if(reloadAt)reloadAt+=delta
  if(reloadAt)sound.reload(reloadDuration,emptyReload,now()-reloadAt,gun.id==='p17')
  paused=false;panel.close()
 }
 popup('Paused','<button id=resume class=hot>Resume</button><button id=restart>Restart</button><button id=quit>Exit practice</button>',resume)
 $('resume').onclick=resume;$('restart').onclick=startRange;$('quit').onclick=leave
}
function finishRange(){
 clearInterval(posePulse);tracker?.forget()
 playing=held=paused=false;drag=null;sound.stop();clearEffects()
 const accuracy=me.shots?Math.round(100*me.hits/me.shots):0
 let record=me.score
 try{
  const key=drill.friend?'realmFriendBest':'realmBest'
  record=Math.max(me.score,Number(localStorage[key])||0)
  localStorage[key]=String(record)
 }catch{}
 popup(me.score+' points','<div class=split>Hits<span>'+me.hits+' / '+me.shots+'</span></div><div class=split>Accuracy<span>'+accuracy+'%</span></div><div class=split>Best streak<span>'+me.best+'</span></div><div class=split>Personal best<span>'+record+'</span></div><button id=restart class=hot>Play again</button><button id=quit>Home</button>')
 $('restart').onclick=startRange;$('quit').onclick=leave
 tone(370,810,.32)
}
$('resetAim').onclick=()=>{if(drill){me.aimX=me.aimY=0;inFlight.clear();scene.reset();fxShots.clear()}}
fx.onpointerdown=e=>{
 if(!playing||!drill||drill.friend||paused||drag)return
 fx.setPointerCapture(e.pointerId)
 drag={id:e.pointerId,x:e.clientX,y:e.clientY}
}
fx.onpointermove=e=>{
 if(!drill||!drag||e.pointerId!==drag.id)return
 const dx=(drag.x-e.clientX)/h,dy=(drag.y-e.clientY)/h
 const gain=1-ads*.42
 drill.aim(dx*gain,dy*gain);motion.move(dx*gain,dy*gain);fxShots.move(dx*gain,dy*gain);inFlight.move(dx*gain,dy*gain);nudge(dx,dy)
 drag.x=e.clientX;drag.y=e.clientY
}
fx.onlostpointercapture=()=>drag=null
window.addEventListener('devicemotion',e=>{
 if(!playing||!drill||!stream||!gyro||paused||drag||!e.rotationRate)return
 const {gamma=0,beta=0}=e.rotationRate
 const sign=(screen.orientation?.angle??window.orientation)===270||window.orientation===-90?-1:1
 const dt=Math.min(60,e.interval||16)/1000
 const step=v=>Math.abs(v)>1.2?v*dt/50:0
 scene.rotate(-sign*step(beta),sign*step(gamma))
})
function nudge(dx,dy){
 sway=Math.max(-1,Math.min(1,sway*.57+dx*8))
 pitch=Math.max(-1,Math.min(1,pitch*.57+dy*8))
}
function renderRange(t){
 const q=drill.tick(t)
 const inside=drawPlate(plates,q,w,h,!!render)
 targets=q?[{inside}]:[]
 $('info').hidden=t>=room.start
 if(!$('info').hidden)$('info').textContent='Turn or drag to aim · Hold Fire'
 return q||drill.falling(t)
}
const openCamera=()=>navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false})
$('practice').onclick=()=>{
 preview=true
 popup('Camera check','<p>Check your rear camera and body detection. This preview has no face matching or scoring. Choose Solo practice → Friend to test automatic matching.</p><button id=live class=hot>Enable camera</button>')
 $('live').onclick=enable
}
// Fetch and initialize the local models while the camera permission is
// being handled. Never submit a camera frame until the player opts in.
function startTracking(match,badges=false,hands=false){
 tracker?.stop()
 tracker=createTracker(match,badges,hands)
 // Camera permission may still be pending when a download fails.
 tracker.loaded.catch(()=>{})
}
async function enable(){
 const token=epoch
 unlock();landscape()
 let step='camera'
 if($('ready'))$('ready').disabled=true
 if($('live'))$('live').disabled=true
 if($('retry'))$('retry').disabled=true
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error()
  const badges=!preview&&room.tracking==='badges'
  const hands=!preview&&room.tracking==='hands'
  startTracking(!preview,badges,hands)
  const device=await openCamera()
  if(token!==epoch){device.getTracks().forEach(t=>t.stop());return}
  stream=device;cam.hidden=false;cam.srcObject=device
  step='model'
  if($('ready'))$('ready').textContent=hands?'Loading hand tracking…':badges?'Opening badge scanner…':'Loading face model…'
  if($('live'))$('live').textContent='Loading tracking…'
  await tracker.loaded
  if(token!==epoch)return
  // On iOS an offscreen video can be suspended. Keep the preview visible behind the lobby.
  game.hidden=false;game.classList.add('waiting')
  step='camera';await cam.play()
  if(token!==epoch)return
  cameraReady=true
  if(preview||room.start)begin();else{send('ready');lobby()}
 }catch(e){
  if(token!==epoch)return
  stopCamera();game.hidden=true
  popup(step==='model'?'Tracking paused':'Camera paused','<p>'+(step==='model'?'The camera model could not start. Check your connection and retry.':'Allow camera access and open the link in Chrome or Safari.')+'</p><button id=retry class=hot>Retry</button>')
  $('retry').onclick=enable
 }
}
function startPairing(kind){
 clearInterval(posePulse);clearEffects()
 playing=paused=false;targets=[];drill=null
 tracker.forget()
 pairing={kind,pending:0,focus:null,tilt:kind==='friend'?(Math.random()<.5?-1:1):0}
 panel.close();panel.replaceChildren();$('home').hidden=true;game.hidden=false
 game.classList.remove('waiting','training');game.classList.add('pairMode')
 $('pairing').hidden=false
 resize();pairFrame()
}
function endPairing(){
 pairing=null;$('pairing').hidden=true;game.classList.remove('pairMode')
}
$('cancelPair').onclick=leave
$('start').onclick=()=>{if(pairing?.kind==='group'&&host(room)&&!room.focus)send('start')}
$('rescan').onclick=()=>{if(pairing?.kind==='group'&&host(room))send('back')}
$('retryPair').onclick=()=>{
 if(stream)cam.play().catch(()=>{})
 tracker?.retry()
}
function pairFrame(){
 const group=pairing.kind==='group'
 const badges=group&&room.tracking==='badges'
 const current=group?room.focus:'Friend'
 const mine=group&&host(room)
 const actor=group&&current===me.id
 const tilt=group?room.tilt:pairing.tilt
 const index=group?room.players.findIndex(p=>p.id===current):0
 const name=group?room.players[index]?.name:'your friend'
 const count=group?room.players.length:1
 const locked=current&&tracker.linked(current)
 if(pairing.focus!==current){
  pairing.focus=current;pairing.pending=pairing.cue=pairing.until=0;pairing.phase=null
  if(!current||actor||locked)tracker.wait()
  else tracker.enroll(current,tilt)
  tone(380,550,.09)
 }
 const retryCamera=!hasCamera()||document.hidden
 if(locked&&!group&&!retryCamera&&w>=h){
  drill=range(Date.now()+2500,Math.random,gun.id,true)
  begin();return
 }
 const time=performance.now()
 if(group&&locked&&!me.links.includes(current)&&online&&!retryCamera&&(!pairing.pending||time-pairing.pending>2400)){
  pairing.pending=time;send('pair',current)
 }
 const shouldScan=!!current&&!actor&&!locked
 const a=retryCamera?{status:'paused'}:!shouldScan||h>w?{}:tracker.sample(cam,w,h)
 const progress=group&&!badges?cueState(room):null
 const step=a.status==='return'?2:a.status==='tilt'?1:0
 if(group&&!badges&&shouldScan&&online&&step>me.cue&&(step>pairing.cue||time>=pairing.until)){
  send('cue',current,null,{step})
  pairing.cue=step;pairing.until=time+1800
 }
 const retry=a.status==='failed'||a.status==='paused'
 $('pairing').classList.toggle('acquired',!!locked||!current)
 $('pairing').classList.toggle('locked',!shouldScan)
 $('linkMeter').style.setProperty('--done',a.progress||0)
 $('retryPair').hidden=!retry
 $('rescan').hidden=!mine
 $('rescan').disabled=!online
 $('start').hidden=!mine||!!current||retry
 $('start').disabled=!online
 const seen=group?room.players.filter(p=>p.links.includes(current)).length:0
 const side=tilt===1?'LEFT':'RIGHT'
 display('pairName',group?(current?'LINK '+(index+1)+' / '+count+' · '+name:'SQUAD READY'):'FRIEND PRACTICE')
 display('pairStatus',!current?'LINKED':actor?seen+' / '+(count-1):locked?'LOCKED':a.progress?'SCANNING':'SEARCHING')
 $('poseCue').hidden=!actor
 let prompt='Center '+name+' in the guide'
 let note=group?'Keep the phone level and their face centered.':'Ask them to look at the camera and keep their head still.'
 if(a.status==='multiple')prompt='Keep just one face in the guide'
 if(a.status==='duplicate')prompt='Already linked · center '+name
 if(a.status==='level')prompt='Start with head upright'
 if(a.status==='closer')prompt='Move closer in good light'
 if(a.status==='confirm')prompt='Hold still…'
 if(a.status==='tilt'){
  prompt=group?(progress.phase==='center'?'Centered · waiting for cameras':'Waiting for '+name+' to tilt '+side):'Ask your friend to tilt '+side
  if(!group)note='Tilt about 15° toward their '+side.toLowerCase()+' shoulder and hold.'
 }
 if(a.status==='return'){prompt='Now straighten up';note='Keep the face centered to finish linking.'}
 if(a.status==='slow'||a.status==='restarting')prompt='Adjusting tracking…'
 if(badges&&current&&!locked){
  if(actor){
   display('poseCue',current)
   prompt='Show your '+current+' badge'
   note='Point the badge toward the other phones until it links.'
  }else{
   prompt=a.status==='multiple'?'Two copies in view · show just one':'Center the '+current+' badge'
   note='Keep the entire square visible and move closer if the pattern is small.'
  }
 }else if(actor){
  if(pairing.phase!==progress.phase){
   pairing.phase=progress.phase;pairing.since=time;tone(440,660,.07)
  }
  const center=progress.phase==='center',turn=progress.phase==='tilt'
  const repeat=!center&&time-pairing.since>2300
  display('poseCue',center?'HOLD STILL':turn?(side==='LEFT'?'↶  LEFT':'RIGHT  ↷'):'STRAIGHTEN')
  display('pairStatus',(center?progress.ready:turn?progress.turned:seen)+' / '+progress.count)
  prompt=center?'Look at the cameras':turn?'Tilt your head '+side:'Look straight ahead'
  note=center?'Stay upright. Keep your phone below your chin.':repeat?'A camera missed the movement. Repeat the tilt and straighten.':turn?'Tilt about 15° toward your '+side.toLowerCase()+' shoulder and hold.':'Hold still for the final check.'
 }else if(locked){
  prompt='Linked to '+name
  note='Waiting for the other cameras.'
 }else if(!current){
  prompt='All players linked'
  note=mine?'Spread out, then start the match.':'Waiting for the host to start.'
 }
 if(retry){prompt='Tracking paused';note='Tap Retry to resume the camera.'}
 if(!online)prompt='Reconnecting…'
 display('direction',prompt);display('pairNote',note)
}
function clearCombat(){
 station?.stop();station=null
 motion.clear();$('supply').hidden=$('stationHint').hidden=true
 game.classList.remove('down','protected')
 $('elimination').hidden=$('feed').hidden=true
}
function begin(){
 if(!stream||!drill&&!tracker)return
 endPairing();clearCombat()
 const hands=!preview&&!drill&&room?.tracking==='hands'
 if(!preview&&tracker)tracker.play(hands?me.links:[])
 $('handCue').hidden=!hands
 $('handCue').textContent=hands?'Show  ·  '+handCue(me.id):''
 if(drill){
  clock=0;me=Object.assign(drill.state,{hp:fullHealth,next:0,shield:0})
  room={players:[me],start:me.start,end:me.end,mode:'range'}
 }else if(preview){
  clock=0
  me={name:'You',hp:fullHealth,ammo:gun.capacity,score:0}
  room={players:[me],start:now(),end:Infinity,mode:'check'}
 }
 if(!preview)renderer()
 clearEffects()
 if(!preview&&!drill&&room.station)station=supplyStation()
 gun=profile(me.weapon||gun.id)
 render?.equip(gun.id)
 automatic=true;mode();unconfirmed=[]
 $('magazine').style.setProperty('--round',100/gun.capacity+'%')
 $('game').dataset.weapon=gun.id
 $('capacity').textContent='/'+gun.capacity
 $('damage').style.opacity='0'
 hitSeat=null
 $('ammoCue').hidden=true
 $('weaponName').textContent=gun.name
 $('aim').hidden=!render
 panel.close();$('home').hidden=true;game.hidden=false
 game.classList.remove('waiting');game.classList.toggle('preview',preview)
 game.classList.toggle('training',!!drill)
 $('resetAim').hidden=!!drill?.friend
 layer.hidden=preview;cam.hidden=false
 trackingState='';$('info').hidden=true
 $('exit').innerHTML=icon(preview?'cross':'pause')
 $('exit').setAttribute('aria-label',preview?'Close camera':'Pause')
 lastHP=me.hp;playing=true;paused=false;held=false;hit=reloadAt=noticeUntil=lastCountdown=0;targets=[];resize()
 startSampling()
 $('notice').textContent='';labels.score=undefined;display('score',preview?'CAMERA CHECK':'')
}
function board(r){
 return '<div class=board>'+[...(r.final||r.players)].sort(ranking(r)).map((p,i)=>
  '<div class="entry '+(p.id===me.id?'self ':'')+(r.teams?'side'+p.team:'')+'"><b>'+(i+1)+'</b><strong>'+p.name+(p.id===me.id?' · YOU':'')+'</strong><small>'+(r.teams?teamNames[p.team]:profile(p.weapon).name)+'</small><div>'+p.score+' KO</div><div>'+p.deaths+' D</div><em>'+(p.hp?p.hp+' HP':p.respawn?'DOWN':'OUT')+'</em></div>'
 ).join('')+'</div>'
}
function results(){
 endPairing();playing=held=paused=false;stopCamera()
 game.classList.add('waiting');game.hidden=true;$('home').hidden=false
 const win=winner(room)
 const name=room.teams?win:(room.final||room.players).find(q=>q.id===win)?.name
 const won=room.teams?teamNames[me.team]===win:me.id===win
 const title=!win?'Draw':won?'Victory':name+' wins'
 popup(title,board(room)+'<div class=actions>'+(host(room)?'<button id=again class=hot>Reopen lobby</button>':'<small>Waiting for host</small>')+'<button id=quit>Leave</button></div>')
 if($('again'))$('again').onclick=()=>send('reset')
 $('quit').onclick=leave;tone(won?420:320,won?870:180,.32)
}
function matchMenu(){
 if(!playing||drill||preview)return
 const resume=()=>{panel.close();paused=false}
 proximity.stop();held=false;paused=true;tracker?.clear();targets=[];clearEffects();sound.stop()
 popup('Standings',board(room)+outdoorSetting()+'<div class=actions><button id=resume class=hot>Resume</button><button id=restartTracking>Restart tracking</button><button id=quit>Leave match</button></div>',resume)
 bindOutdoor()
 $('restartTracking').onclick=()=>{resume();restartTracking()}
 $('resume').onclick=resume;$('quit').onclick=leave
}
$('exit').onclick=()=>{
 if(preview)return leave()
 if(drill){pauseRange();return}
 matchMenu()
}
$('showBoard').onclick=matchMenu
function combatUI(t,sec){
 const out=!me.hp
 const alive=room.players.filter(q=>q.hp).length
 const teams=room.teams?teamStats(room):[]
 const stats=room.mode==='royale'?'   ·   '+alive+' ALIVE':'   ·   '+me.score+' KO'
 display('score',timeLabel(sec)+(room.teams?'   ·   '+teams[0].score+' – '+teams[1].score:stats))
 game.classList.toggle('down',out)
 $('elimination').hidden=!out
 if(out){
  display('deathTitle',me.respawn?'DOWN':'ELIMINATED')
  display('killer',me.by?'Tagged by '+me.by:'')
  display('revive',me.respawn?'Back in '+Math.max(1,Math.ceil((me.respawn-t)/1000))+'s':alive+' still playing')
 }
 const kill=room.kill
 $('feed').hidden=!kill||t-kill.t>2400||out
 if(!$('feed').hidden)display('feed',kill.from+'   ›   '+kill.to)
}
$('fullscreen').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{popup('Full screen','<p>Open in your phone browser, then rotate to landscape. On iOS, add REALM to the Home Screen for an immersive view.</p>')}
}
const invite=new URLSearchParams(location.search).get('join')
if(invite)form('join',invite)
else if(location.search==='?check=1')$('practice').click()
let w,h,cx,cy,scale
function resize(){
 drag=null;scene.reset();fxShots.clear();inFlight.clear()
 tracker?.clear();release();targets=[]
 w=innerWidth;h=innerHeight;cx=w/2;cy=h/2;scale=Math.min(w,h)
 const ratio=Math.min(devicePixelRatio,1.6)
 layer.width=w*ratio;layer.height=h*ratio;plates.setTransform(ratio,0,0,ratio,0,0)
 fx.width=w*ratio;fx.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0)
}
window.addEventListener('resize',resize)
function ready(){return playing&&!preview&&!paused&&me.hp>0&&now()>=room.start&&now()<room.end}
function animateReload(empty,end=0){
 emptyReload=empty;reloadDuration=reloadTime(gun,empty?0:1)
 reloadAt=end?end-reloadDuration:now()
 aim(false);spray.clear()
 if(!paused)sound.reload(reloadDuration,empty,Math.max(0,now()-reloadAt),gun.id==='p17')
}
function reload(){
 if(!ready()||ammoLeft()===gun.capacity||reloadAt||me.reload||throwing(now()))return
 if(!me.spares){message(station?'Find the supply station':'Collect the blue magazine',960);return}
 if(drill&&!drill.reload(now()))return
 if(!drill&&!send('reload'))return
 animateReload(false)
}
function throwing(t){return !!me.throwAt&&t-me.throwAt<pulse.lock}
function launch(){
 const t=now()
 if(!ready()||reloadAt||me.reload||!hasCamera()||me.throwAt&&t-me.throwAt<pulse.cooldown)return
 if(!(drill?drill.launch(t):send('throw')))return
 release();aim(false)
 sound.play('reload',.37,{skip:.26,duration:.16,rate:1.18})
}
$('pulse').onclick=launch
function collectMagazine(){
 const t=now()
 if(!ready()||!canCollect(me,t)||$('supply').hidden||!hasCamera())return
 const age=station?.age(performance.now())
 if(station&&(age==null||room.restockAt>t))return
 if(!(drill?drill.pickup(t):send('collect',null,age)))return
 station?.reset()
 motion.claim(t);$('supply').hidden=true
 if(drill){
  if(me.reload&&!reloadAt)animateReload(true)
  gotMagazine()
 }
}
function gotMagazine(){
 tone(820,1350,.19)
 message('+1 MAGAZINE',670)
}
$('supply').onclick=collectMagazine
function specials(t,active){
 const ms=me.throwAt?me.throwAt+pulse.cooldown-t:0
 $('pulse').disabled=ms>0||!!reloadAt
 const label=ms>0?String(Math.ceil(ms/1000)):'1'
 const badge=$('pulse').querySelector('small')
 if(badge.textContent!==label)badge.textContent=label
 const available=active&&t>=room.start&&canCollect(me,t)&&!reloadAt
 const cooling=station&&room.restockAt>t
 const drop=station?available&&!cooling&&hasCamera()?station.read(cam,w,h,performance.now()):null:motion.supply(available,t)
 if(station){
  const hint=$('stationHint')
  hint.hidden=!available||!!drop
  if(!hint.hidden)display('stationHint',station.failed?'Station unavailable':cooling?'Resupply in '+Math.ceil((room.restockAt-t)/1000)+'s':'Find the supply station')
 }else $('stationHint').hidden=true
 const pickup=$('supply')
 pickup.hidden=!drop
 if(drop){
  pickup.style.left=cx+drop.x*h+'px'
  pickup.style.top=cy+drop.y*h+'px'
  pickup.style.setProperty('--progress',drop.hold*360+'deg')
  if(drop.hold===1)collectMagazine()
 }
 const flight=motion.travel(t,me.throwAt,pulse.fuse)
 if(!flight||!active)return 0
 drawPulse(plates,w,h,flight,pulse.fuse)
 if(flight.age>=pulse.fuse&&!flight.spent&&me.blastAt){
  motion.spend()
  sound.play('rifle1',.65,{rate:.54,cutoff:1550})
  const {x,y}=flight
  // Recheck visibility at impact. A previous sighting can never authorize
  // damage to a hidden player. Only one linked opponent may be tagged.
  const tx=.5+x*h/w,ty=.5+y
  const tag=hasCamera()&&tx>0&&tx<1&&ty>0&&ty<1?tracker?.tag(cam,w,h,tx,ty):null
  if(drill){
   const result=drill.fire(t,{x,y},!!tag,true)
   if(result?.points){
    damage.record({damage:result.points,seq:++practiceHits,target:me.index,t},t)
    hit=t
   }
  }else{
   const rival=room.players.find(q=>q.id===tag?.target)
   if(rival?.hp&&enemies(room,me,rival))send('burst',rival.id,tag.age)
   else send('burst')
  }
 }
 return Math.min(1,flight.age/pulse.lock)
}
function shield(){
 if(drill||!ready()||me.next>now())return
 send('shield')
 tone(180,800,.42,.09)
}
let clearHurt
function hurt(){
 const overlay=$('damage')
 clearTimeout(clearHurt)
 overlay.style.transition='none';overlay.style.opacity=Math.min(.98,.57+.48*(1-me.hp/fullHealth))
 clearHurt=setTimeout(()=>{overlay.style.transition='opacity .58s';overlay.style.opacity='0'},90)
 sound.play('armor',.69);navigator.vibrate?.(30)
}
function arrive(shot){
 if(!ready()||!online||document.hidden||w<h||!hasCamera())return
 const {delay,due,data}=shot
 const {id,target,index,launch,round,roster}=data
 const {x,y}=trajectory({x:0,y:0},shot,delay,delay)
 const tx=.5+x*h/w,ty=.5+y
 if(drill){
  const verified=!!target&&tracker?.tag(cam,w,h,tx,ty)?.target===target
  const t=now(),result=drill.resolve(t,{x,y},verified,index)
  if(result.points){
   hit=t
   const kind=drill.friend?'player':'plate'
   fxShots.confirm(id,kind,performance.now())
   damage.record({damage:result.points,seq:++practiceHits,target:me.index,t},t)
   sound.play(drill.friend?'armor':'plate',drill.friend ? .43 : .32)
  }
  return
 }
 tracker?.impact(cam,w,h,tx,ty,due,launch,age=>{
  if(!ready()||!online||document.hidden||!hasCamera()||room.start!==round||room.roster!==roster)return
  const rival=room.players.find(q=>q.id===target)
  if(rival?.hp&&enemies(room,me,rival))send('impact',target,age,{shot:id})
 })
}
let practiceHits=0
function shoot(stamp){
 const t=now()
 if(!held||!online||document.hidden||innerHeight>innerWidth||!ready()||!hasCamera()){
  if(!playing||paused||document.hidden||!online||!me.hp)release()
  return false
 }
 if(drill)drill.tick(t)
 if(me.reload||reloadAt||!ammoLeft()||throwing(t))return false
 updateScene()
 const sight=ads*ads*(3-2*ads)
 const ray=spray.sample(stamp,sight)
 // Sample the exact pre-recoil ray, then spend ammunition at launch.
 const tag=(!drill||drill.friend)?tracker?.tag(cam,w,h,.5+ray.x*h/w,.5+ray.y):null
 const rival=drill?null:room.players.find(q=>q.id===tag?.target)
 const target=tag&&(drill||enemies(room,me,rival)&&rival.hp&&me.paired&&rival.paired)?tag.target:undefined
 const band=visualBand(target?tag.headHeight:undefined)
 const delay=flightTime(gun,band)
 let id
 if(drill){
  if(!drill.spend(t))return false
  id=me.shots
 }else{
  id=send('fire',target,target?tag.age:undefined,{band})
  if(!id)return false
  unconfirmed.push(id)
 }
 const at=performance.now()
 if(target||drill)inFlight.launch(ray,delay,{id,target,index:me.index,launch:tag,round:room.start,roster:room.roster},updateScene)
 spray.tap(stamp,gun)
 pendingShot=true
 fxShots.fire(id,sight,ray,gun.id,delay,at)
 sound.shot(false,0,gun.id)
 if(stamp-lastHaptic>=112){
  lastHaptic=stamp;navigator.vibrate?.(gun.id==='v9'?5:8)
 }
 if(drill&&me.reload)animateReload(true)
 return true
}
function pullTrigger(source){
 if(fireInput!==null||!playing||paused||preview||!me.hp||!online)return
 fireInput=source;held=true
 triggerClock.press(gun.interval,automatic)
}
$('shield').onpointerdown=shield;$('reload').onpointerdown=reload
{
 const button=$('fire')
 button.onpointerdown=e=>{
  if(e.button!==0||fireInput!==null)return
  e.preventDefault();button.setPointerCapture(e.pointerId)
  button.classList.add('pressed');pullTrigger(e.pointerId)
 }
 button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
  button.classList.remove('pressed')
  if(e.pointerId===fireInput)release()
 }
}
window.addEventListener('pagehide',()=>{inFlight.clear();tracker?.clear();release();proximity.stop()})
window.addEventListener('blur',()=>{inFlight.clear();release();tracker?.clear();targets=[]})
document.addEventListener('visibilitychange',()=>{
 release();tracker?.clear();targets=[]
 if(document.hidden){inFlight.clear();proximity.stop();sound.stop();scene.reset();if(drill)pauseRange()}
 if(!document.hidden&&stream)cam.play().catch(()=>{})
})
let restoring=false
async function restartTracking(){
 if(restoring||!tracker||!playing)return
 const active=tracker
 restoring=true
 inFlight.clear();release();targets=[];active.restart()
 try{
  const track=stream?.getVideoTracks()[0]
  if(!track||track.readyState!=='live'||track.muted){
   const replacement=await openCamera()
   if(active!==tracker){replacement.getTracks().forEach(t=>t.stop());return}
   stream?.getTracks().forEach(t=>t.stop())
   stream=replacement;cam.srcObject=stream
  }else if(!cam.paused){
   // Reattach a stalled but still live mobile feed.
   cam.srcObject=null;cam.srcObject=stream
  }
  await cam.play()
 }catch{
  if(active===tracker)message('Camera unavailable · check permission')
 }finally{restoring=false}
}
$('info').onclick=()=>{if($('info').dataset.action==='retry')restartTracking()}
window.addEventListener('keydown',e=>{
 if(!playing||paused||e.repeat)return
 if(e.code==='Escape'){$('exit').click();return}
 if(e.code==='Space'){e.preventDefault();pullTrigger('key')}
 if(e.code==='KeyQ')toggleAim()
 if(e.code==='KeyB')$('weapon').click()
 if(e.code==='KeyR')reload()
 if(e.code==='KeyS')shield()
 if(e.code==='KeyG')launch()
})
window.addEventListener('keyup',e=>{if(e.code==='Space'&&fireInput==='key')release()})
function line(x,y,u,v,color,width=2){
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()
}
function circle(x,y,r,color,width=0){
 ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=ctx.strokeStyle=color
 if(width){ctx.lineWidth=width;ctx.stroke()}else ctx.fill()
}
function targetFor(a,p,ray){
 const x=.5+ray.x*h/w,y=.5+ray.y
 return {player:p,inside:a.corners?onBadge(a.corners,x,y):onTorso(a,x,y),expires:a.expires,pan:(a.x-.5)*1.7}
}
// Avoid flashing instructions over the camera for a single dropped frame.
let trackingSince=0,trackingState=''
function showTracking(status){
 const info=$('info')
 if(status!==trackingState){
  trackingState=status
  trackingSince=performance.now()
 }
 const settling=['search','confirm','slow','different','closer','unverified'].includes(status)
 if(status==='single'||(settling&&performance.now()-trackingSince<300)){
  info.hidden=true
  return
 }
 const text={
  respawn:'Waiting for respawn',
  signal:'Hand seen · waiting for player signal',
  nextSign:'First sign seen · waiting for second',
  conflict:'Overlapping hands · move apart',
  search:room?.tracking==='hands'?'Aim at a player’s hand signal':preview?'Show one player in the camera':drill?'Looking for your friend':room?.tracking==='badges'?'Find an opponent’s badge':'Bring their face into view',
  confirm:'Finding player…',
  unverified:'Person in view · show face',
  closer:'Move closer to identify',
  different:'Face not matched · look toward camera',
  multiple:preview?'Keep one person in view':room?.tracking==='badges'?'Duplicate badges in view':'Unclear match · move apart',
  slow:'Tracking slow · tap to restart',
  restarting:'Resuming tracking…',
  paused:'Camera paused · tap to resume',
  failed:'Tap to restart tracking'
 }[status]
 if(info.textContent!==text)info.textContent=text
 info.dataset.action=['paused','failed','slow'].includes(status)?'retry':''
 info.hidden=false
}
function renderPlayers(t,ray){
 targets=[]
 if(h>w){release();tracker?.clear();return}
 const sample=tracker?.sample(cam,w,h)||{status:'failed'}
 const overlaps=ray?playersAt(sample,.5+ray.x*h/w,.5+ray.y):[]
 if(overlaps.length>1){showTracking('multiple');return}
 const underSight=overlaps[0]
 const a=underSight&&underSight!==sample&&underSight.move?
  {...underSight,x:underSight.x+underSight.move.x,hipX:underSight.hipX+underSight.move.x,
   y:underSight.y+underSight.move.y,bottom:underSight.bottom+underSight.move.y}:underSight||sample
 const local=preview||drill?.friend
 const p=local?null:room.players.find(q=>q.id===a.target)
 const ally=p&&!enemies(room,me,p)
 const blocked=!local&&a.matched&&(!p||!p.hp)
 const status=blocked?'search':canTag(a,performance.now())&&(preview||a.matched)?'single':a.status==='single'?'search':a.status
 showTracking(status)
 if(status!=='single')return
 const x=a.x*w,y=a.y*h,bottom=a.bottom*h
 const tagX=Math.min(w-62,Math.max(62,x))
 // Keep the name clear of the sight and the rising damage counter,
 // even when the only visible detail is a hand close to the reticle.
 const labelY=Math.max(58,y-13)
 const central=Math.abs(tagX-w*.5-h*.066)<50+h*.08
 const tagY=central&&labelY>h*.29&&labelY<h*.55+20?h*.29:labelY
 const color=ally?'#74baff':p?.shield>t?'#72ebff':!preview&&t-hit<150&&(drill||hitSeat===p?.id)?'#ff9f52':a.follow?'#ffce78':'#41e3af'
 ctx.save()
 // Bracket just the measured region. Avoid covering the player's movement.
 const length=Math.min(13,Math.max(4,a.width*w*.21),(bottom-y)*.42)
 ctx.shadowColor='#071614';ctx.shadowBlur=3
 ctx.globalAlpha=preview?1:.65
 for(const s of [-1,1]){
  for(const top of [true,false]){
   const bx=(top?a.x:a.hipX)*w+s*(top?a.width:a.hipWidth)*w*.59
   const by=top?y:bottom
   line(bx-s*length,by,bx,by,color,2)
   line(bx,by,bx,by+(top?length:-length),color,2)
  }
 }
 ctx.shadowBlur=0;ctx.globalAlpha=1
 // Move the label to the side if it would overlap the tracked pixels.
 const crowded=y<tagY+8
 const tx=crowded?Math.min(w-62,Math.max(62,x+(x>w*.5?-1:1)*(a.width*w*.59+69))):tagX
 ctx.translate(tx,tagY)
 ctx.fillStyle='#080c10cb'
 ctx.beginPath();ctx.moveTo(-48,-19);ctx.lineTo(42,-19);ctx.lineTo(48,-13);ctx.lineTo(48,1);ctx.lineTo(-48,1);ctx.fill()
 ctx.fillStyle=color;ctx.fillRect(-48,-19,2,20)
 ctx.font='bold 14px Barlow';ctx.textAlign='center';ctx.fillStyle='white'
 const name=preview?(a.partial?'PARTIAL VIEW':'PERSON IN VIEW'):drill?.friend?'FRIEND':ally?'ALLY · '+p.name:p.name
 const mode=p?.shield>t?' · SHIELD':a.hand&&!a.body?' · HAND':a.follow?' · TRACK':a.faceOnly?' · FACE ONLY':''
 ctx.fillText(name.toUpperCase()+mode,0,-4,87)
 ctx.fillStyle=color;if(!local)ctx.fillRect(-48,1,96*p.hp/fullHealth,2)
 ctx.restore()
 if(preview)return
 if(!local)fxShots.opponent(ctx,performance.now(),a,w,h)
 targets=[targetFor(a,p,ray)]
 if(ally||!underSight)targets[0].inside=false
}
async function landscape(){
 if(!matchMedia('(pointer:coarse)').matches)return
 try{if(!document.fullscreenElement&&document.documentElement.requestFullscreen){
  const requested=epoch
  await document.documentElement.requestFullscreen()
  if(requested!==epoch){await document.exitFullscreen();return}
  startedFullscreen=true
  if(panel.open){panel.close();panel.showModal()}
 }}catch{}
 try{await screen.orientation.lock('landscape')}catch{}
}
$('rotateStart').onclick=landscape
window.addEventListener('orientationchange',()=>{release();setTimeout(resize,320)})

function updateScene(){
 const step=scene.read(cam,w,h,performance.now())
 if(!step)return
 const {dx,dy}=step
 if(drill&&!drill.friend&&!drag)drill.aim(dx,dy)
 fxShots.move(dx,dy);inFlight.move(dx,dy);motion.move(dx,dy);nudge(dx,dy)
}
function draw(t){
 ctx.clearRect(0,0,w,h)
 const stamp=performance.now()
 const dt=Math.min(80,Math.max(0,stamp-lastFrame))
 lastFrame=stamp
 if(reloadAt&&t-reloadAt>=reloadDuration)reloadAt=0
 const progress=reloadAt?Math.max(0,(t-reloadAt)/reloadDuration):0
 if(reloadAt)$('reload').style.setProperty('--reload',progress*360+'deg')
 $('reload').classList.toggle('busy',!!reloadAt)
 if(preview){renderPlayers(t);return}
 plates.clearRect(0,0,w,h)
 const active=me.hp>0
 $('gl').hidden=!active||!render
 if(!active)aim(false)
 const fade=Math.exp(-dt/108)
 sway*=fade;pitch*=fade
 updateScene()
 inFlight.flush()
 const destination=aiming&&!reloadAt?1:0
 ads+=Math.sign(destination-ads)*Math.min(Math.abs(destination-ads),dt/(aiming?gun.raise:115))
 const sight=ads*ads*(3-2*ads)
 const ray=spray.sample(stamp,sight)
 if(drill?.friend)drill.tick(t)
 const plate=drill&&!drill.friend?renderRange(t):null
 if(drill&&plate&&targets.length)targets[0].inside=Math.hypot(plate.dx-ray.x,plate.dy-ray.y)<=plate.r
 if(tracker&&active)renderPlayers(t,ray)
 else if(!active)$('info').hidden=true
 if(pendingShot){shotVisual=stamp-6;pendingShot=false}
 const toss=specials(t,active)
 const pose=active&&render?render(w,h,stamp,shotVisual,progress,sway,sight,scene.light,pitch,plate,ray,emptyReload,toss,!ammoLeft()):null
 if(active){
  const origin=pose?.muzzle||{x:cx+scale*.06,y:cy+scale*.13}
  // Behind the optic the barrel is occluded. Keep the flash beneath the lens housing.
  if(sight>.65)origin.y=Math.min(origin.y,cy+(gun.id==='p17'?.025:.059)*h)
  fxShots.draw(sight>.65?plates:ctx,stamp,w,h,origin)
 }
 if(!active)return
 const color=targets.some(a=>a.inside)?'#ff7138':'#fff'
 const kick=ray.bloom
 ctx.save();ctx.translate(ray.x*h,ray.y*h)
 ctx.shadowColor='#000';ctx.shadowBlur=3
 if(!reloadAt){
  for(let i=0;i<4;i++){
   ctx.save();ctx.translate(cx,cy);ctx.rotate(i*Math.PI/2)
   ctx.globalAlpha=(1-sight)*.88
   line(5+kick*6,0,10+kick*6,0,color,1.55)
   ctx.restore()
  }
  if(sight>.88&&gun.id!=='p17'){
   ctx.shadowColor='#ff2b0a';ctx.shadowBlur=8
   circle(cx,cy,3.5,'#ff33166b');circle(cx,cy,1.9,'#ff3214');circle(cx,cy,.85,'#fff2d7')
  }else circle(cx,cy,1.35,color)
 }
 ctx.restore()
 const confirmed=damage.read(t)
 if(confirmed&&!drill)confirmed.name=room.players.find(q=>q.id===confirmed.target)?.name
 drawAmount(ctx,w,h,confirmed)
 game.classList.toggle('protected',me.shield>t)
}
function frame(){
 requestAnimationFrame(frame)
 if(pairing){pairFrame();return}
 if(!playing)return
 const t=now()
 if(outdoor)updateOutdoor()
 if(paused)return
 if(drill&&t>=room.end){finishRange();return}
 if(drill&&(h>w||!hasCamera())){pauseRange();return}
 draw(t)
 if(preview)return
 const sec=Math.ceil((room.end-Math.max(t,room.start))/1000),pre=Math.ceil((room.start-t)/1000)
 if(pre>0&&pre!==lastCountdown){tone();lastCountdown=pre}
 if(drill)display('score',timeLabel(Math.max(0,sec))+'   /   '+me.score+' PTS')
 else combatUI(t,Math.max(0,sec))
 display('health',drill?me.hits+(me.hits===1?' HIT':' HITS'):String(me.hp))
 const fraction=drill?sec/60:me.hp/fullHealth
 $('hpFill').style.transform='scaleY('+Math.max(0,Math.min(1,fraction))+')'
 $('life').dataset.level=drill?'practice':fraction<.34?'critical':fraction<.8?'warn':''
 const count=ammoLeft(),remaining=reloadAt?Math.max(0,reloadDuration-(t-reloadAt)):0
 display('ammo',String(count))
 const low=count<=Math.ceil(gun.capacity*.24)
 $('magazine').dataset.level=!count?'critical':low?'warn':''
 $('magFill').style.transform='scaleY('+count/gun.capacity+')'
 display('spares','× '+me.spares)
 const cue=remaining?'RELOADING':count===0?(me.spares?'RELOAD':'NO AMMO'):low?'LOW AMMO':''
 display('ammoCue',cue)
 $('ammoCue').hidden=!cue
 $('ammoCue').classList.toggle('urgent',!count)
 const cd=Math.ceil((me.next-t)/1000)
 if(cd>0)$('shield').textContent=cd+'s';else if(!$('shield').firstElementChild)$('shield').innerHTML=icon('shield')
 if(!online&&!preview)$('notice').textContent='RECONNECTING'
 else if(pre>0)$('notice').textContent=pre
 else if(!me.hp)$('notice').textContent=''
 else if(t>noticeUntil&&$('notice').textContent)$('notice').textContent=''
}
frame()
