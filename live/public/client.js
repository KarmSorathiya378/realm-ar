import {range,drawPlate} from './range.js'
import {createTracker} from './tracker.js';import {rig} from './view.js'
const $=id=>document.getElementById(id)
const paths={cross:'M5 5L19 19M19 5L5 19',pause:'M8 5V19 M16 5V19',arrow:'M4 12h16m-6-6 6 6-6 6',play:'M6 3v18l14-9Z',users:'M11 11a4 4 0 1 0-1 0Z M2 21v-2q0-5 8-5t8 5v2 M17 3q6 4 0 8 M19 15q4 1 3 6',code:'M4 4h16v16H4z M8 12h8 M12 8l4 4-4 4',sound:'M2 9h5l6-5v16l-6-5H2Z M16 8q4 4 0 8 M19 5q7 7 0 14',mute:'M2 9h5l6-5v16l-6-5H2Z M16 9l6 6m0-6-6 6',shield:'M12 2 3 6v7q2 6 9 9 7-3 9-9V6Z',reload:'M21 12a9 9 0 1 1-3-7l3 3 M21 2v6h-6',fire:'M12 4a8 8 0 1 1-.01 0M12 1v6m0 10v6M1 12h6m10 0h6M12 11v2'}
const icon=id=>'<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(b=>b.innerHTML=icon(b.dataset.icon))
for(let id of ['sound','shield','reload','fire'])$(id).innerHTML=icon(id)
let audio,muted=false
function tone(f=500,end=220,d=.12,v=.06,delay=0,type='sine'){
 if(muted||!audio)return
 let o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+delay
 o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+d)
 g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d)
 o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+d)
}
function unlock(){try{audio??=new AudioContext();audio.resume()}catch{}}
$('sound').onclick=()=>{unlock();muted=!muted;$('sound').innerHTML=icon(muted?'mute':'sound');tone()}
const panel=$('panel'),cam=$('cam'),game=$('game'),fx=$('fx'),ctx=fx.getContext('2d')
let cameraReady=false,drill=null,drag=null,pausedAt=0,gyro=false,startedFullscreen=false
const layer=$('rangeLayer'),plates=layer.getContext('2d')
let room,preview=false,me,clock=0,epoch=0,seq=0,playing=false,paused=false,held=false,render,stream,tracker
let hit,flash,noticeUntil,shotTime,reloadAt,sway=0,targets=[],sparks=[],lastHP,lastAmmo,lastCountdown
function stopCamera(){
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
 if(!panel.open)panel.showModal()
 panel.scrollTop=0
}
function message(s,ms=1450){$('notice').textContent=s;noticeUntil=now()+ms}
function error(s){if(panel.open)$('error').textContent=s;else message(s)}
function leave(){
 epoch++;held=playing=paused=false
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
$('help').onclick=()=>popup('How to play','<p>Solo practice gives you 60 seconds to hit moving plates. Drag the scene to line up a shot. Tap Center to reset your aim.</p><p>For a live duel, play with one consenting friend in a clear space. Both phones need camera access. Share the invite link or room code and tap Enable camera.</p><p>Keep each other in view from shoulders to hips. A name bar follows the visible player. The game assumes the one person it sees is your rival. Keep bystanders out of view.</p><p>Tap fire to tag, the circular arrow to reload and the shield for cover. The camera stays on your phone.</p><button id=ok class=hot>Got it</button>')||($('ok').onclick=leave)
let socket=null,session='',retryTimer=0,attempts=0,activeCode=''
function drop(){
 clearTimeout(retryTimer)
 if(socket){
  const old=socket;socket=null
  if(old.readyState===1)old.send(JSON.stringify({op:'leave'}))
  old.close()
 }
}
function send(op,target){
 if(socket?.readyState===1)socket.send(JSON.stringify({op,target,seq:++seq}))
 else message('RECONNECTING')
}
function rpc(body){
 activeCode=body.op==='create'?Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[x%31]).join(''):body.code
 if(!/^[A-Z2-9]{6}$/.test(activeCode))return Promise.reject(Error('Enter a six-character code'))
 session=crypto.randomUUID()
 return connect(body)
}
function connect(body){
 return new Promise((resolve,reject)=>{
  const ws=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/ws?room='+activeCode)
  let accepted=false
  const timer=setTimeout(()=>{if(!accepted)ws.close()},8500)
  ws.onopen=()=>ws.send(JSON.stringify({...body,key:session}))
  ws.onmessage=e=>{
   if(socket!==ws)return
   const r=JSON.parse(e.data)
   if(r.error){
    if(!accepted){clearTimeout(timer);socket=null;ws.close();reject(Error(r.error))}
    else error(r.error)
    return
   }
   r.code=activeCode;r.key=session;online=true;attempts=0
   if(!accepted){accepted=true;clearTimeout(timer);resolve(r);return}
   receive(r)
  }
  ws.onclose=e=>{
   clearTimeout(timer)
   if(socket!==ws)return
   if(!accepted){reject(Error('Could not reach the arena'));return}
   if(e.code===1000){leave();return}
   reconnect()
  }
 })
}
function reconnect(){
 online=false;held=false;message('RECONNECTING')
 const token=epoch
 if(++attempts>6){leave();popup('Disconnected','<p>Session expired. Join a new room.</p>');return}
 retryTimer=setTimeout(async()=>{
  if(token!==epoch)return
  try{const r=await connect({op:'join',name:nickname});if(token===epoch)receive(r)}
  catch{if(token===epoch)reconnect()}
 },Math.min(2500,400*attempts))
}
function receive(r){
 if(!room||preview||drill)return
 const old=room;room=r;clock=r.t-Date.now();me=r.players.find(a=>a.id===r.me)
 if(!me)return leave()
 if(r.done&&!old.done)results()
 else if(!r.start&&old.start){seq=0;lobby()}
 else if(!r.start){updateLobby();if(cameraReady&&!me.ready&&game.classList.contains('waiting'))send('ready')}
 else if(!old.start)begin()
 if(playing){
  for(const rival of r.players)if(rival!==me&&rival.shot>(old.players.find(q=>q.id===rival.id)?.shot||0)){impact(.06,.065);tone(115,32,.17,.08)}
  if(lastHP>me.hp)hurt()
  if(lastAmmo>0&&me.reload&&!reloadAt)animateReload()
  const prior=old.players.find(a=>a.id===me.id)
  if(prior&&me.score>prior.score){message(me.streak>1?me.streak+'× STREAK':'RIVAL DOWN',880);tone(770,1340,.26)}
  lastHP=me.hp;lastAmmo=me.ammo
 }
}

function form(op,code=''){
 popup(op==='create'?'Create room':'Join room','<label>Call sign<input maxlength=12 id=name placeholder="Optional"></label>'+(op==='create'?'<label>Match type<select id=mode><option value=duel>Live duel · respawns</option><option value=royale>Last standing · one life</option></select></label>':'<label>Room code<input id=code maxlength=6 autocapitalize=characters placeholder="6 characters"></label>')+'<p>Two phones in the same space · 90 seconds · camera required.</p><button class=hot id=go>Continue →</button>')
 $('name').value=nickname
 if($('code'))$('code').value=code
 $('go').onclick=async()=>{
  let token=epoch
  nickname=$('name').value.replace(/[^a-z0-9 _-]/gi,'')
  try{localStorage.realmName=nickname}catch{}
  $('go').disabled=true
  try{
   const r=await rpc({op,name:nickname,mode:$('mode')?.value,code:$('code')?.value.trim().toUpperCase()})
   if(epoch!==token)return
   room=r;clock=r.t-Date.now();me=r.players.find(p=>p.id===r.me);lobby()
  }catch(e){if(token===epoch){error(e.message);$('go').disabled=false}}
 }
}
$('create').onclick=()=>form('create');$('join').onclick=()=>form('join')
let lobbyKey=''
function lobby(){
 lobbyKey='';panel.dataset.view='lobby'
 popup(room.code,'<div id=members></div><p id=rule></p><button id=share>Copy invite link</button><button id=ready class=hot>Enable camera</button><button hidden id=start class=hot>Start match</button><p id=wait></p>')
 $('share').onclick=async()=>{
  const url=location.origin+'/?join='+room.code
  try{await navigator.clipboard.writeText(url);$('share').textContent='Link copied'}
  catch{error('Share the room code '+room.code)}
 }
 $('ready').onclick=enable
 $('start').onclick=()=>send('start')
 updateLobby()
}
function updateLobby(){
 if(!$('members'))return
 let key=room.players.map(a=>a.id+a.name+a.ready).join()+cameraReady
 if(lobbyKey===key)return
 lobbyKey=key
 $('members').innerHTML=room.players.map((a,i)=>'<div class=split>'+a.name+(a.id===me.id?' (you)':'')+'<span>'+(a.ready?'READY · ':'')+(i?'':'HOST · ')+a.id+'</span></div>').join('')
 $('rule').textContent='Only play with your friend in view. Camera processing stays on this phone. The game detects a pose and cannot verify identity.'
 const host=room.players[0].id===me.id
 $('ready').hidden=cameraReady
 $('start').hidden=!host||room.players.length<2||!room.players.every(a=>a.ready)
 $('wait').textContent=room.players.length<2?'Waiting for a friend…':host?'Start when everyone is ready.':'Waiting for the host to start…'
}
$('train').onclick=practiceMenu
function practiceMenu(){
 popup('Solo practice','<p>60 seconds · moving targets · 16 rounds</p><p>Drag to aim, hold Fire to shoot. Center hits earn bonus points. Camera mode also supports turning your phone when motion is available.</p><button id=backyard class=hot>Camera practice</button><button id=indoor>Virtual range</button>')
 $('indoor').onclick=()=>startRange(false)
 $('backyard').onclick=()=>startRange(true)
}
async function startRange(camera){
 const ticket=++epoch
 unlock();landscape()
 if(camera&&!stream){
  $('backyard').disabled=true
  $('indoor').disabled=true
  try{
   const motion=window.DeviceMotionEvent
   gyro=!!motion
   if(motion?.requestPermission)Promise.resolve().then(()=>motion.requestPermission()).then(v=>{if(ticket===epoch)gyro=v==='granted'}).catch(()=>{if(ticket===epoch)gyro=false})
   const input=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false})
   if(epoch!==ticket){input.getTracks().forEach(track=>track.stop());return}
   stream=input;cam.hidden=false;cam.srcObject=stream;game.hidden=false;game.classList.add('waiting')
   await cam.play()
   if(epoch!==ticket)return
  }catch{
   if(epoch!==ticket)return
   stopCamera();game.hidden=true;gyro=false
   practiceMenu();error('Camera unavailable. Try the virtual range or allow camera access.')
   return
  }
 }
 drill=range(Date.now()+2500)
 begin()
}
function pauseRange(){
 if(!playing||paused||!drill)return
 pausedAt=now();held=false;drag=null;paused=true
 function resume(){
  const delta=now()-pausedAt
  drill.shift(delta);room.start=me.start;room.end=me.end
  if(reloadAt)reloadAt+=delta
  if(shotTime)shotTime+=delta
  paused=false;panel.close()
 }
 popup('Paused','<button id=resume class=hot>Resume</button><button id=restart>Restart</button><button id=quit>Exit practice</button>',resume)
 $('resume').onclick=resume;$('restart').onclick=()=>startRange(!!stream);$('quit').onclick=leave
}
function finishRange(){
 playing=held=paused=false;drag=null
 const accuracy=me.shots?Math.round(100*me.hits/me.shots):0
 let record=me.score
 try{
  record=Math.max(me.score,Number(localStorage.realmBest)||0)
  localStorage.realmBest=String(record)
 }catch{}
 popup(me.score+' points','<div class=split>Hits<span>'+me.hits+' / '+me.shots+'</span></div><div class=split>Accuracy<span>'+accuracy+'%</span></div><div class=split>Best streak<span>'+me.best+'</span></div><div class=split>Personal best<span>'+record+'</span></div><button id=restart class=hot>Play again</button><button id=quit>Home</button>')
 $('restart').onclick=()=>startRange(!!stream);$('quit').onclick=leave
 tone(370,810,.32)
}
$('resetAim').onclick=()=>{if(drill){me.aimX=me.aimY=0}}
fx.onpointerdown=e=>{
 if(!playing||!drill||paused||drag)return
 fx.setPointerCapture(e.pointerId)
 drag={id:e.pointerId,x:e.clientX,y:e.clientY}
}
fx.onpointermove=e=>{
 if(!drill||!drag||e.pointerId!==drag.id)return
 const dx=(drag.x-e.clientX)/h,dy=(drag.y-e.clientY)/h
 drill.aim(dx,dy);sway=Math.max(-1,Math.min(1,dx*14))
 drag.x=e.clientX;drag.y=e.clientY
}
fx.onlostpointercapture=()=>drag=null
window.addEventListener('devicemotion',e=>{
 if(!playing||!drill||!stream||!gyro||paused||drag||!e.rotationRate)return
 const {alpha=0,beta=0}=e.rotationRate
 const sign=(screen.orientation?.angle??window.orientation)===270||window.orientation===-90?-1:1
 const dt=Math.min(60,e.interval||16)/1000
 const step=v=>Math.abs(v)>1.2?v*dt/50:0
 drill.aim(-sign*step(beta),sign*step(alpha))
})
function renderRange(t){
 const q=drill.tick(t)
 plates.clearRect(0,0,w,h)
 if(!stream){
  const g=plates.createLinearGradient(0,0,0,h)
  g.addColorStop(0,'#101b2b');g.addColorStop(.57,'#2e4654');g.addColorStop(.58,'#1a2b38');g.addColorStop(1,'#091016')
  plates.fillStyle=g;plates.fillRect(0,0,w,h)
  plates.save()
  plates.translate(cx-me.aimX*h,cy-me.aimY*h)
  plates.lineWidth=1;plates.strokeStyle='#b7e2ff26'
  const unit=h/5
  plates.beginPath()
  for(let i=-15;i<=15;i++){
   plates.moveTo(i*unit,-h);plates.lineTo(i*unit,h)
   plates.moveTo(-2*w,i*unit);plates.lineTo(2*w,i*unit)
  }
  plates.stroke()
  for(let i=-5;i<=5;i++){
   plates.fillStyle='#d2f5ff33';plates.fillRect(i*unit-2,-2,4,4)
   plates.fillStyle='#ff864b';plates.fillRect(i*unit-9,-h*.34,18,3)
  }
  plates.restore()
 }
 const inside=drawPlate(plates,q,w,h)
 targets=q?[{inside}]:[]
 $('info').hidden=t>room.start+2700
 $('info').textContent='Drag to aim · Hold fire'
}
$('practice').onclick=()=>{
 preview=true
 popup('Camera check','<p>See a live preview with one consenting friend. Keep shoulders and hips visible. No room or printed marker needed.</p><button id=live class=hot>Enable camera</button>')
 $('live').onclick=enable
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
  const device=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false})
  if(token!==epoch){device.getTracks().forEach(t=>t.stop());return}
  stream=device;cam.hidden=false;cam.srcObject=device
  step='model'
  if($('ready'))$('ready').textContent='Loading tracking…'
  if($('live'))$('live').textContent='Loading tracking…'
  tracker=createTracker()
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
  popup(step==='model'?'Tracking paused':'Camera paused','<p>'+(step==='model'?'The local pose model could not start. Check your connection and retry.':'Allow camera access and open the link in Chrome or Safari.')+'</p><button id=retry class=hot>Retry</button>')
  $('retry').onclick=enable
 }
}
function begin(){
 if(!drill&&(!stream||!tracker))return
 if(drill){
  clock=0;me=Object.assign(drill.state,{hp:100,next:0,shield:0})
  room={players:[me],start:me.start,end:me.end,mode:'range'}
 }else if(preview){
  clock=0
  me={name:'You',hp:100,ammo:16,score:0}
  room={players:[me],start:now(),end:Infinity,mode:'check'}
 }
 if(!preview&&render===undefined){try{render=rig($('gl'))}catch{render=null}}
 panel.close();$('home').hidden=true;game.hidden=false
 game.classList.remove('waiting');game.classList.toggle('preview',preview)
 game.classList.toggle('training',!!drill)
 layer.hidden=!drill;cam.hidden=!!drill&&!stream
 $('info').hidden=true
 $('exit').innerHTML=icon(preview?'cross':'pause')
 $('exit').setAttribute('aria-label',preview?'Close camera':'Pause')
 lastHP=100;lastAmmo=16;playing=true;paused=false;held=false;hit=flash=shotTime=reloadAt=noticeUntil=lastCountdown=0;targets=[];sparks=[];resize()
 $('notice').textContent='';$('score').textContent=preview?'CAMERA CHECK':''
}
function results(){
 playing=held=paused=false
 game.classList.add('waiting')
 const ranked=[...room.players].sort((a,b)=>room.mode==='royale'?b.hp-a.hp||b.score-a.score:b.score-a.score||b.hp-a.hp)
 let title=ranked.length<2?'Rival left':ranked[0].score===ranked[1].score&&ranked[0].hp===ranked[1].hp?'Draw':ranked[0].id===me.id?'Victory':'Round over'
 popup(title,ranked.map((a,i)=>'<div class=split>'+(i+1)+' &nbsp; '+a.name+'<span>'+a.score+' KOs · '+a.hp+' HP</span></div>').join('')+(room.players[0].id===me.id?'<button id=again class=hot>'+ 'Reopen lobby' +'</button>':'<p>Waiting for host to reopen lobby…</p>')+'<button id=quit>Leave</button>')
 if($('again'))$('again').onclick=()=>send('reset')
 $('quit').onclick=leave;tone(370,710,.38)
}
$('exit').onclick=()=>{
 if(preview)return leave()
 if(drill){pauseRange();return}
 held=false;paused=true;tracker?.clear();targets=[]
 popup('Match menu','<p>Match time continues while this menu is open.</p><button id=resume class=hot>Resume</button><button id=quit>Leave match</button>',resume)
 function resume(){panel.close();paused=false}
 $('resume').onclick=resume;$('quit').onclick=leave
}
$('fullscreen').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{popup('Full screen','<p>Open in your phone browser, then rotate to landscape. On iOS, add REALM to the Home Screen for an immersive view.</p>')}
}
const invite=new URLSearchParams(location.search).get('join')
if(invite)form('join',invite)
let w,h,cx,cy,scale
function resize(){
 drag=null
 tracker?.clear();held=false;targets=[]
 w=innerWidth;h=innerHeight;cx=w/2;cy=h/2;scale=Math.min(w,h)
 const ratio=Math.min(devicePixelRatio,1.6)
 layer.width=w*ratio;layer.height=h*ratio;plates.setTransform(ratio,0,0,ratio,0,0)
 fx.width=w*ratio;fx.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0)
}
window.addEventListener('resize',resize)
function ready(){return playing&&!preview&&!paused&&me.hp>0&&now()>=room.start&&now()<room.end}
function impact(length,gain,delay=0){
 if(!audio||muted)return
 const b=audio.createBuffer(1,Math.floor(audio.sampleRate*length),audio.sampleRate),d=b.getChannelData(0)
 for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*gain*(1-i/d.length)**2
 const n=audio.createBufferSource();n.buffer=b;n.connect(audio.destination);n.start(audio.currentTime+delay)
}
function animateReload(){
 reloadAt=now()
 impact(.05,.1,.18);impact(.11,.07,.43);impact(.05,.19,.88);impact(.04,.09,1.09);tone(230,70,.1,.11,.88,'triangle')
}
function reload(){
 if(!ready()||me.ammo===16||reloadAt||me.reload)return
 if(drill&&!drill.reload(now()))return
 animateReload()
 if(!drill)send('reload')
}
function shield(){
 if(drill||!ready()||me.next>now())return
 send('shield')
 tone(180,800,.42,.09)
}
function hurt(){
 $('damage').style.transition='none';$('damage').style.opacity=1
 setTimeout(()=>{$('damage').style.transition='opacity .5s';$('damage').style.opacity=0},70)
 tone(130,35,.24,.21,0,'triangle');navigator.vibrate?.(30)
}
function shoot(t){
 if(!online||document.hidden||innerHeight>innerWidth||!ready()||reloadAt||me.reload||t-shotTime<185||!me.ammo)return
 if(!drill&&(cam.paused||!targets.length||performance.now()>targets[0].expires))return
 const result=drill?.fire(t)
 if(drill&&!result)return
 shotTime=t;flash=t
 const enemy=targets.find(a=>a.inside)?.player
 impact(.035,.19);tone(158,36,.19,.28,0,'triangle');tone(72,30,.21,.17);navigator.vibrate?.(10)
 if(drill){
  if(!me.ammo)animateReload()
  if(result.points)message((result.center?'BULLSEYE  ':'')+'+'+result.points,440)
 }else send('fire',enemy?.id)
 if(result?.points||enemy&&enemy.shield<=t){
  hit=t;tone(1050,1320,.09,.045,.065)
  for(let i=0;i<12;i++)sparks.push({t,x:Math.random()*2-1,y:Math.random()*2-1})
 }
}
$('shield').onpointerdown=shield;$('reload').onpointerdown=reload
$('fire').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);held=true;shoot(now())}
$('fire').onlostpointercapture=()=>held=false
window.addEventListener('blur',()=>{held=false;tracker?.clear();targets=[]})
document.addEventListener('visibilitychange',()=>{held=false;tracker?.clear();targets=[];if(document.hidden&&drill)pauseRange();if(!document.hidden&&stream)cam.play().catch(()=>{})})
$('info').onclick=()=>{if(stream)cam.play().catch(()=>{})}
window.addEventListener('keydown',e=>{
 if(!playing||paused||e.repeat)return
 if(e.code==='Escape'){$('exit').click();return}
 if(e.code==='Space'){e.preventDefault();held=true;shoot(now())}
 if(e.code==='KeyR')reload()
 if(e.code==='KeyS')shield()
})
window.addEventListener('keyup',e=>{if(e.code==='Space')held=false})
function line(x,y,u,v,color,width=2){
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()
}
function circle(x,y,r,color,width=0){
 ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=ctx.strokeStyle=color
 if(width){ctx.lineWidth=width;ctx.stroke()}else ctx.fill()
}
function renderPlayers(t){
 targets=[]
 if(h>w){held=false;tracker?.clear();return}
 const a=tracker?.sample(cam,w,h)||{status:'failed'}
 const p=preview?null:room.players.find(q=>q.id!==me.id)
 const blocked=!preview&&(!p||!p.hp)
 const text=blocked?'Waiting for respawn':({search:'Keep one player in view · shoulders to hips',confirm:'Checking pose…',multiple:'More than one person · tracking paused',slow:'Tracking is slow · close other apps',paused:'Camera paused · tap to resume',failed:'Tracking stopped · reopen camera'})[a.status]
 if(text){
  $('info').textContent=text
  $('info').hidden=false
  held=false
  return
 }
 $('info').hidden=true
 const x=a.x*w,y=a.y*h,bottom=a.bottom*h,half=Math.max(13,a.width*w*.59)
 const tagX=Math.min(w-62,Math.max(62,x))
 const tagY=Math.max(81,y-Math.min(105,(bottom-y)*.58))
 const color=p?.shield>t?'#72ebff':'#41e3af'
 ctx.save()
 ctx.translate(tagX,tagY)
 ctx.fillStyle='#101518da';ctx.fillRect(-58,-22,116,23)
 ctx.font='16px Barlow';ctx.textAlign='center';ctx.fillStyle='white'
 ctx.fillText(preview?'PERSON IN VIEW':p.name,0,-6,107)
 ctx.fillStyle=color;ctx.fillRect(-58,1,116*(preview?1:p.hp/100),3)
 ctx.restore()
 if(preview)return
 const inside=Math.abs(x-cx)<half&&cy>=y&&cy<=bottom
 targets=[{player:p,inside,expires:a.expires}]
}
async function landscape(){
 if(!matchMedia('(pointer:coarse)').matches)return
 try{if(!document.fullscreenElement&&document.documentElement.requestFullscreen){
  const requested=epoch
  await document.documentElement.requestFullscreen()
  if(requested!==epoch){await document.exitFullscreen();return}
  startedFullscreen=true
 }}catch{}
 try{await screen.orientation.lock('landscape')}catch{}
}
$('rotateStart').onclick=landscape
window.addEventListener('orientationchange',()=>{held=false;setTimeout(resize,320)})

function draw(t){
 ctx.clearRect(0,0,w,h)
 const d=t-shotTime,kick=Math.max(0,1-d/155)**2
 if(reloadAt&&t-reloadAt>=1350)reloadAt=0
 const progress=reloadAt?Math.max(0,(t-reloadAt)/1350):0
 sway*=.89
 if(drill)renderRange(t)
 else renderPlayers(t)
 if(preview)return
 const active=me.hp>0
 $('gl').hidden=!active
 if(active&&render)render(w,h,t/1000,kick,progress,sway)
 if(active&&!render){
  ctx.save();ctx.translate(cx+scale*.13,cy+scale*(.21-kick*.04));ctx.rotate(-.46+progress*1.5)
  for(const s of [-1,1]){line(s*.3*scale,.42*scale,s*.044*scale,0,'#252935',scale*.098);circle(s*.044*scale,0,scale*.048,'#4f5969')}
  line(0,.09*scale,0,-.104*scale,'#15181d',.122*scale);line(0,.06*scale,0,-.116*scale,'#a5a9aa',.081*scale)
  line(0,.03*scale,0,-.1*scale,'#30dffa',.012*scale);ctx.restore()
 }
 const color=targets.some(a=>a.inside)?'#ff7138':'#fff'
 ctx.shadowColor='#000';ctx.shadowBlur=4
 for(let i=0;i<4;i++){
  ctx.save();ctx.translate(cx,cy);ctx.rotate(i*Math.PI/2)
  line(7+kick*6,0,16+kick*6,0,color,2)
  if(t-hit<130){ctx.rotate(.785);line(9,0,21,0,'#ff5426',4)}
  ctx.restore()
 }
 circle(cx,cy,1.8,color);ctx.shadowBlur=0
 if(d<105&&d>=0){
  ctx.save();ctx.globalCompositeOperation='lighter';ctx.shadowColor='#ffab48';ctx.shadowBlur=15
  const x=cx+scale*.071,y=cy+scale*.15
  line(x,y,cx,cy,'#ffd06b',3);circle(x,y,15*(1-d/105),'#fff9dc');ctx.restore()
 }
 sparks=sparks.filter(s=>t-s.t<245&&t>=s.t)
 sparks.forEach(s=>{let u=(t-s.t)*.34;line(cx+s.x*u,cy+s.y*u,cx+s.x*(u+9),cy+s.y*(u+9),'#ffcf79')})
 if(me.shield>t){ctx.strokeStyle='#65eaff';ctx.lineWidth=12;ctx.strokeRect(0,0,w,h)}
}
function frame(){
 requestAnimationFrame(frame)
 if(!playing)return
 const t=now()
 if(paused)return
 if(drill&&t>=room.end){finishRange();return}
 if(drill&&h>w){pauseRange();return}
 draw(t)
 if(preview)return
 if(held&&online)shoot(t)
 const sec=Math.ceil((room.end-Math.max(t,room.start))/1000),pre=Math.ceil((room.start-t)/1000)
 if(pre>0&&pre!==lastCountdown){tone();lastCountdown=pre}
 $('score').textContent=Math.floor(Math.max(0,sec)/60)+':'+String(Math.max(0,sec)%60).padStart(2,'0')+'   /   '+me.score+(drill?' PTS':' KO')
 $('health').textContent=drill?me.hits+' HITS':'✚ '+me.hp
 $('ammo').textContent=reloadAt||me.reload?'RELOADING':me.ammo+' / 16'
 const cd=Math.ceil((me.next-t)/1000)
 if(cd>0)$('shield').textContent=cd+'s';else if(!$('shield').firstElementChild)$('shield').innerHTML=icon('shield')
 if(!online&&!preview)$('notice').textContent='RECONNECTING'
 else if(pre>0)$('notice').textContent=pre
 else if(!me.hp)$('notice').textContent=room.mode==='royale'?'ELIMINATED · SPECTATING':'RESPAWNING'
 else if(t>noticeUntil)$('notice').textContent=''
}
frame()
