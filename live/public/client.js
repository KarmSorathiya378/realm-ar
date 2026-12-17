import {qr,jsQR} from './engine.js';import {rig} from './view.js'
const $=id=>document.getElementById(id)
const paths={arrow:'M4 12h16m-6-6 6 6-6 6',play:'M6 3v18l14-9Z',users:'M11 11a4 4 0 1 0-1 0Z M2 21v-2q0-5 8-5t8 5v2 M17 3q6 4 0 8 M19 15q4 1 3 6',code:'M2 9V2h7v7ZM15 9V2h7v7ZM2 22v-7h7v7ZM15 15h3v3h4v4h-5m-3-1v1',sound:'M2 9h5l6-5v16l-6-5H2Z M16 8q4 4 0 8 M19 5q7 7 0 14',mute:'M2 9h5l6-5v16l-6-5H2Z M16 9l6 6m0-6-6 6',shield:'M12 2 3 6v7q2 6 9 9 7-3 9-9V6Z',reload:'M21 12a9 9 0 1 1-3-7l3 3 M21 2v6h-6',fire:'M12 4a8 8 0 1 1-.01 0M12 1v6m0 10v6M1 12h6m10 0h6M12 11v2'}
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
let room,solo=false,me,clock=0,busy=false,epoch=0,seq=0,queue=[],lastPoll=0,playing=false,paused=false,held=false,render,stream,camMode=true
let bots=[],nextAttack,elapsed,aimX=0,aimY=0,drag,hit,flash,noticeUntil,shotTime,reloadAt,sway=0,targets=[],sparks=[],lastHP,lastAmmo,lastCountdown,qrTarget,lastScan=0
let nickname=localStorage.realmName||'',online=true
const now=()=>Date.now()+clock
function popup(title,body,back=leave){
 panel.innerHTML='<div class=row><div class=eyebrow>REALM &nbsp; / &nbsp; AR</div><button id=close aria-label=Close>×</button></div><h2>'+title+'</h2>'+body+'<div id=error role=alert></div>'
 $('close').onclick=back;panel.oncancel=e=>{e.preventDefault();back()}
 if(!panel.open)panel.showModal()
 panel.scrollTop=0
}
function message(s,ms=1450){$('notice').textContent=s;noticeUntil=now()+ms}
function error(s){if(panel.open)$('error').textContent=s;else message(s)}
function leave(){
 epoch++;held=playing=paused=busy=false;queue=[];lastPoll=0
 drop();attempts=0;online=true
 stream?.getTracks().forEach(t=>t.stop());stream=null;cam.srcObject=null;game.hidden=true;$('home').hidden=false;panel.close()
 room=null;solo=false;camMode=true;clock=0;qrTarget=null;drag=null;seq=0
 if(location.search)history.replaceState({},'',location.pathname)
}
$('help').onclick=()=>popup('Field guide','<p>Play seated or standing still in a clear space. Use landscape for a wider view. Camera frames stay on your device.</p><p>Turn the phone or drag to line up a rival. Hold the crosshair button to fire. Tap the circular arrow to reload or the shield for 2.3 seconds of cover.</p><p>In multiplayer, the left control moves your avatar. Each rival has a different suit. In Badge mode, scan the printed QR badges instead. Use only game markers with consenting players.</p><button id=ok class=hot>Got it</button>')||($('ok').onclick=leave)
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
  const ws=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws/'+activeCode)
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
 if(!room||solo)return
 const old=room;room=r;clock=r.t-Date.now();me=r.players.find(a=>a.id===r.me)
 if(!me)return leave()
 if(r.done&&!old.done)results()
 else if(!r.start&&old.start){seq=0;queue=[];lobby()}
 else if(!r.start)updateLobby()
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

function card(data){let q=qr(0,'M');q.addData(data);q.make();return q.createSvgTag(6,24)}
function form(op,code=''){
 popup(op==='create'?'Create room':'Join room','<label>Call sign<input maxlength=12 id=name placeholder="Optional"></label>'+(op==='create'?'<label>Match type<select id=mode><option value=duel>Arena duel · respawns</option><option value=royale>Last standing · one life</option><option value=tags>Badge duel · printed QR tags</option></select></label>':'<label>Room code<input id=code maxlength=6 autocapitalize=characters placeholder="6 characters"></label>')+'<p>2–4 players · 90 seconds · camera optional except in Badge duel.</p><button class=hot id=go>Continue →</button>')
 $('name').value=nickname
 if($('code'))$('code').value=code
 $('go').onclick=async()=>{
  let token=epoch
  nickname=localStorage.realmName=$('name').value.replace(/[^a-z0-9 _-]/gi,'')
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
 popup(room.code,'<div id=members></div><p id=rule></p><button id=share>Invite players</button>'+(room.mode==='tags'?'<button id=tag>My printable badge</button>':'')+'<button id=ready class=hot>Enable camera</button><button id=simReady>Play without camera</button><button hidden id=start class=hot>Start match</button><p id=wait></p>')
 $('share').onclick=()=>{
  const url=location.origin+'/?join='+room.code
  panel.dataset.view='share'
  popup('Invite '+room.code,'<div id=invite>'+card(url)+'</div><button id=copy>Copy invite link</button>',lobby)
  $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(url);$('copy').textContent='Copied'}catch{error(url)}}
 }
 if($('tag'))$('tag').onclick=()=>{
  panel.dataset.view='badge'
  popup(me.id,'<div id=badge>'+card('R'+room.code+me.id)+'</div><p>Print large or display on another device. Place this marker in your play area, facing the other players. Keep the whole square visible.</p><button id=print>Print</button>',lobby)
  $('print').onclick=()=>window.print()
 }
 $('ready').onclick=()=>enable(false);$('simReady').onclick=()=>enable(true)
 $('start').onclick=()=>send('start')
 updateLobby()
}
function updateLobby(){
 if(!$('members'))return
 let key=room.players.map(a=>a.id+a.name+a.ready).join()+!!stream+camMode
 if(lobbyKey===key)return
 lobbyKey=key
 $('members').innerHTML=room.players.map((a,i)=>'<div class=split>'+a.name+(a.id===me.id?' (you)':'')+'<span>'+(a.ready?'READY · ':'')+(i?'':'HOST · ')+a.id+'</span></div>').join('')
 $('rule').textContent={duel:'Arena duel · Move left or right with the thumb pad. Most eliminations wins.',royale:'Last standing · One life each. Survive or lead on points.',tags:'Badge duel · Each player needs their own printed badge.'}[room.mode]
 const host=room.players[0].id===me.id
 $('ready').hidden=!!stream||!camMode
 $('simReady').hidden=$('ready').hidden||room.mode==='tags'
 $('start').hidden=!host||room.players.length<2||!room.players.every(a=>a.ready)
 $('wait').textContent=room.players.length<2?'Waiting for a friend…':host?'Start when everyone is ready.':'Waiting for the host to start…'
}
$('practice').onclick=()=>{
 solo=true
 popup('Solo practice','<p>Clear as many rivals as you can in 60 seconds. Stay still and turn your phone or drag to aim. Hold fire, reload and shield against incoming pulses.</p><p>Your camera stays on this device.</p><button id=live class=hot>Play with camera</button><button id=offline>Play without camera</button>')
 $('live').onclick=()=>enable(false);$('offline').onclick=()=>enable(true)
}
let sensor=null,base=null
window.addEventListener('deviceorientation',e=>{
 if(e.alpha===null||e.beta===null||e.gamma===null)return
 const [a,b,g]=[e.alpha,e.beta,e.gamma].map(n=>n*Math.PI/180)
 const x=-Math.cos(a)*Math.sin(g)-Math.sin(a)*Math.sin(b)*Math.cos(g)
 const y=-Math.sin(a)*Math.sin(g)+Math.cos(a)*Math.sin(b)*Math.cos(g)
 sensor=[Math.atan2(x,y),Math.asin(-Math.cos(b)*Math.cos(g))]
 base??=sensor
})
function resetAim(){aimX=aimY=0;base=sensor}
$('center').onclick=resetAim
async function enable(sim){
 const token=epoch
 unlock();camMode=!sim;if(!window.DeviceOrientationEvent?.requestPermission)landscape()
 try{
  if(!sim){
   if(window.DeviceOrientationEvent?.requestPermission)await DeviceOrientationEvent.requestPermission().catch(()=>{})
   if(!navigator.mediaDevices?.getUserMedia)throw Error()
   if(!stream)stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})
   if(token!==epoch){stream.getTracks().forEach(t=>t.stop());stream=null;return}
   cam.srcObject=stream;await cam.play()
  }
  if(token!==epoch)return
  if(solo||room.start)begin();else{send('ready');lobby()}
 }catch{
  if(token!==epoch)return
  stream?.getTracks().forEach(t=>t.stop());stream=null
  popup('Camera paused','<p>Allow camera access in your browser and open the link directly in Chrome or Safari.</p><button id=retry>Retry camera</button>'+(room?.mode==='tags'?'':'<button id=fallback class=hot>Play without camera</button>'))
  $('retry').onclick=()=>enable(false);if($('fallback'))$('fallback').onclick=()=>enable(true)
 }
}
function begin(){
 offsets.clear();localX=strafe=lastDirection=0;stick.hidden=room?.mode==='tags'
 stick.firstElementChild.style.transform='translate(-50%,-50%)'
 if(solo){
  clock=0;const start=now()+2400
  me={name:'You',id:'You',score:0,hp:100,ammo:16,reload:0,next:0,shield:0}
  room={players:[me],start,end:start+60000,mode:'solo'}
  nextAttack=start+4500;bots=[0,1,2].map((i)=>({id:'D'+i,name:['Echo','Rift','Volt'][i],hp:60,shield:0,respawn:0}))
 }
 if(render===undefined){try{render=rig($('gl'))}catch{render=null}}
 panel.close();$('home').hidden=true;game.hidden=false;$('sim').hidden=camMode
 $('center').hidden=room.mode==='tags'
 lastHP=100;lastAmmo=16;playing=true;paused=false;held=false;hit=flash=shotTime=reloadAt=noticeUntil=lastCountdown=0;targets=[];sparks=[];resetAim();resize()
 message(room.mode==='tags'?'FRAME A RIVAL BADGE':'TURN OR DRAG TO AIM',4000)
}
function results(){
 playing=held=paused=false;queue=[]
 const record=solo&&me.score>best
 if(record){best=me.score;localStorage.realmBest=best;$('record').textContent='PERSONAL BEST  /  '+best+' KO'}
 const ranked=[...room.players].sort((a,b)=>room.mode==='royale'?b.hp-a.hp||b.score-a.score:b.score-a.score||b.hp-a.hp)
 let title=solo?(record?'New record':'Time up'):ranked.length<2?'Rival left':ranked[0].score===ranked[1].score&&ranked[0].hp===ranked[1].hp?'Draw':ranked[0].id===me.id?'Victory':'Round over'
 popup(title,ranked.map((a,i)=>'<div class=split>'+(i+1)+' &nbsp; '+a.name+'<span>'+a.score+' KOs · '+a.hp+' HP</span></div>').join('')+(solo||room.players[0].id===me.id?'<button id=again class=hot>'+(solo?'Play again':'Reopen lobby')+'</button>':'<p>Waiting for host to reopen lobby…</p>')+'<button id=quit>Leave</button>')
 if($('again'))$('again').onclick=()=>solo?begin():send('reset')
 $('quit').onclick=leave;tone(370,710,.38)
}
$('exit').onclick=()=>{
 held=false;paused=true
 popup('Match menu','<p>Match time continues while this menu is open.</p><button id=resume class=hot>Resume</button><button id=quit>Leave match</button>',resume)
 function resume(){panel.close();paused=false}
 $('resume').onclick=resume;$('quit').onclick=leave
}
let best=Number(localStorage.realmBest)||0
if(best)$('record').textContent='PERSONAL BEST  /  '+best+' KO'
$('fullscreen').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{popup('Full screen','<p>Open in your phone browser, then rotate to landscape. On iOS, add REALM to the Home Screen for an immersive view.</p>')}
}
const invite=new URLSearchParams(location.search).get('join')
if(invite)form('join',invite)
let w,h,cx,cy,scale
function resize(){
 w=innerWidth;h=innerHeight;cx=w/2;cy=h/2;scale=Math.min(w,h)
 const ratio=Math.min(devicePixelRatio,1.6)
 fx.width=w*ratio;fx.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0)
}
window.addEventListener('resize',resize)
const scan=document.createElement('canvas'),sc=scan.getContext('2d',{willReadFrequently:true})
function track(t){
 if(!cam.videoWidth||t-lastScan<130)return
 lastScan=t
 const ratio=Math.min(1,600/Math.max(cam.videoWidth,cam.videoHeight))
 scan.width=cam.videoWidth*ratio;scan.height=cam.videoHeight*ratio
 sc.drawImage(cam,0,0,scan.width,scan.height)
 const tag=jsQR(sc.getImageData(0,0,scan.width,scan.height).data,scan.width,scan.height,{inversionAttempts:'dontInvert'})
 const a=room.players.find(p=>p!==me&&tag?.data==='R'+room.code+p.id)
 if(!a)return
 const {topLeftCorner:l,bottomRightCorner:r}=tag.location
 const k=Math.max(w/scan.width,h/scan.height)
 qrTarget={id:a.id,x:cx+(l.x+r.x-scan.width)*k/2,y:cy+(l.y+r.y-scan.height)*k/2,r:Math.max(24,Math.hypot(l.x-r.x,l.y-r.y)*k*.38),t}
}
function ready(){return playing&&!paused&&me.hp>0&&now()>=room.start&&now()<room.end}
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
 animateReload()
 if(solo)me.reload=reloadAt+1350;else send('reload')
}
function shield(){
 if(!ready()||me.next>now())return
 if(solo){me.shield=now()+2300;me.next=now()+10000}else send('shield')
 tone(180,800,.42,.09)
}
function hurt(){
 $('damage').style.transition='none';$('damage').style.opacity=1
 setTimeout(()=>{$('damage').style.transition='opacity .5s';$('damage').style.opacity=0},70)
 tone(130,35,.24,.21,0,'triangle');navigator.vibrate?.(30)
}
function shoot(t){
 if(!online||!ready()||reloadAt||me.reload||t-shotTime<185||!me.ammo||(!solo&&queue.length>=3))return
 shotTime=t;flash=t
 const enemy=targets.find(a=>a.inside)?.player
 impact(.035,.19);tone(158,36,.19,.28,0,'triangle');tone(72,30,.21,.17);navigator.vibrate?.(10)
 if(solo){
  me.ammo--
  if(enemy){enemy.hp-=20;if(!enemy.hp){enemy.respawn=t+1300;me.score++;message('+1   RIVAL DOWN',690)}}
  if(!me.ammo){animateReload();me.reload=t+1350}
 }else send('fire',enemy?.id)
 if(enemy&&enemy.shield<=t){
  hit=t;tone(1050,1320,.09,.045,.065)
  for(let i=0;i<12;i++)sparks.push({t,x:Math.random()*2-1,y:Math.random()*2-1})
 }
}
$('shield').onpointerdown=shield;$('reload').onpointerdown=reload
$('fire').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);held=true;shoot(now())}
$('fire').onlostpointercapture=()=>held=false
game.onpointerdown=e=>{
 if(e.target.closest('button'))return
 drag={id:e.pointerId,x:e.clientX,y:e.clientY};game.setPointerCapture(e.pointerId)
}
game.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return
 aimX+=(e.clientX-drag.x)/scale;aimY+=(e.clientY-drag.y)/scale
 sway=Math.max(-1,Math.min(1,(e.clientX-drag.x)*.055));drag.x=e.clientX;drag.y=e.clientY
}
window.addEventListener('pointerup',e=>{if(drag?.id===e.pointerId)drag=null})
window.addEventListener('blur',()=>{drag=null;held=false})
window.addEventListener('keydown',e=>{
 if(!playing||paused||e.repeat)return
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
const figures=new Image()
figures.src='/players.webp'
const layer=$('opponents'),art=layer.getContext('2d')
const tones=['#ff752e','#7cdeff','#ffd459','#d798ff']
const suits=['Nova','Echo','Rift','Volt']
const cuts=[[4,360],[366,364],[750,408],[1165,371]]
const offsets=new Map()
let strafe=0,lastDirection=0,localX=0,previousFrame=0
const stick=$('stick')
function move(value){
 strafe=value
 stick.firstElementChild.style.transform='translate(calc(-50% + '+value*53+'%),-50%)'
 if(ready()&&!solo&&room.mode!=='tags'&&value!==lastDirection){
  send('step',value);lastDirection=value
 }
}
function steer(e){
 const box=stick.getBoundingClientRect(),pos=(e.clientX-box.left)/box.width-.5
 move(Math.abs(pos)<.09?0:Math.sign(pos))
}
stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);steer(e)}
stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))steer(e)}
stick.onlostpointercapture=()=>move(0)
addEventListener('keydown',e=>{if(ready()&&!e.repeat&&['KeyA','KeyD'].includes(e.code))move(e.code==='KeyA'?-1:1)})
addEventListener('keyup',e=>{if(['KeyA','KeyD'].includes(e.code))move(0)})
addEventListener('blur',()=>move(0))
function renderPlayers(t,dx,dy){
 const dt=Math.min(.09,Math.max(0,(t-previousFrame)/1000));previousFrame=t
 if(layer.width!==fx.width||layer.height!==fx.height){layer.width=fx.width;layer.height=fx.height}
 art.setTransform(layer.width/w,0,0,layer.height/h,0,0);art.clearRect(0,0,w,h)
 if(solo)localX=Math.min(.4,Math.max(-.4,localX+strafe*.64*dt))
 else if(ready()&&lastDirection!==strafe)move(strafe)
 const from=solo?localX:position(me,t)
 const enemies=solo?bots:room.players.filter(a=>a.id!==me.id)
 targets=[]
 if(room.mode==='tags')track(t)
 for(let i=0;i<enemies.length;i++){
  const p=enemies[i]
  if(!p.hp)continue
  const skin=solo?i+1:suits.indexOf(p.id),tint=tones[skin]
  const tags=room.mode==='tags'
  let x,y,r
  if(tags){
   if(qrTarget?.id!==p.id||t-qrTarget.t>290)continue
   ;({x,y,r}=qrTarget)
  }else{
   const phase=(t-room.start)/1000+i*1.8
   const slot=solo?[0,-1,1][i]:i-(enemies.length-1)/2
   const desired=solo?Math.sin(phase*.96)*.17:position(p,t)
   const offset=(offsets.get(p.id)??desired)
   const smoothed=offset+(desired-offset)*Math.min(1,dt*18)
   offsets.set(p.id,smoothed)
   const spacing=Math.min(.51,Math.max(.30,w/scale*.5-.305))
   x=cx+scale*(dx+slot*spacing+smoothed-from*.68)
   y=cy+scale*(dy+.055+Math.cos(phase*2.8)*.004)
   r=scale*(slot===0?.245:.212)
  }
  const inside=tags?Math.hypot(x-cx,y-cy)<=r:Math.abs(y-cy)<r&&Math.abs(x-cx)<r*(cy-y<-.66*r?.17:.29)
  targets.push({x,y,r,inside,player:p})
  if(x<0||x>w||y<0||y>h){
   const k=Math.min((cx-20)/Math.abs(x-cx),(cy-58)/Math.abs(y-cy))
   art.save();art.translate(cx+(x-cx)*k,cy+(y-cy)*k);art.rotate(Math.atan2(y-cy,x-cx));art.fillStyle=tint;art.beginPath();art.moveTo(8,0);art.lineTo(-6,-7);art.lineTo(-6,7);art.fill();art.restore();continue
  }
  art.save();art.translate(x,y)
  if(!tags){
   const [sx,sw]=cuts[skin]
   art.fillStyle='#06080a66';art.beginPath();art.ellipse(0,r*.997,r*.47,r*.068,0,0,Math.PI*2);art.fill()
   const bw=sw*r/495
   if(figures.naturalWidth){
    art.drawImage(figures,sx,0,sw,1010,-bw/2,-r,bw,2.04*r)
   }else{art.fillStyle=tint;art.fillRect(-r*.19,-r*.65,.38*r,r*1.48)}
   if(p.shield>t){
    art.strokeStyle='#85e6ff';art.lineWidth=2;art.fillStyle='#44bfff21';art.beginPath();art.ellipse(0,0,r*.56,r*1.08,0,0,2*Math.PI);art.fill();art.stroke()
   }
   if(p.last&&t-p.last>=0&&t-p.last<145){
    const glow=art.createRadialGradient(r*.055,-r*.54,0,r*.055,-r*.54,r*.26)
    glow.addColorStop(0,'white');glow.addColorStop(.28,tint);glow.addColorStop(1,'transparent')
    art.fillStyle=glow;art.fillRect(-r*.3,-r*.85,.65*r,.63*r)
   }
  }else{
   art.strokeStyle=tint;art.lineWidth=2;art.strokeRect(-r,-r,r*2,r*2)
  }
  art.translate(Math.max(58-x,Math.min(w-x-58,0)),0);art.fillStyle='#090c12df';art.fillRect(-54,-r-29,108,23)
  art.fillStyle=tint;art.fillRect(-54,-r-29,4,23)
  art.fillStyle='#fff';art.font='16px Barlow';art.textAlign='center'
  art.fillText(p.reload>t?'RELOADING':p.name,0,-r-12,96)
  art.fillStyle=p.shield>t?'#8feeff':tint;art.fillRect(-54,-r-6,108*p.hp/(solo?60:100),3)
  art.restore()
 }
}
function position(p,t){
 return Math.max(-.4,Math.min(.4,(p.x||0)+(p.dir||0)*.00064*Math.max(0,t-(p.moved||t))))
}
async function landscape(){
 if(!matchMedia('(pointer:coarse)').matches)return
 try{if(!document.fullscreenElement&&document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()}catch{}
 try{await screen.orientation.lock('landscape')}catch{}
}
$('rotateStart').onclick=landscape
window.addEventListener('orientationchange',()=>{held=false;move(0);setTimeout(()=>{resetAim();resize()},320)})

function draw(t){
 ctx.clearRect(0,0,w,h)
 const d=t-shotTime,kick=Math.max(0,1-d/155)**2
 if(reloadAt&&t-reloadAt>=1350)reloadAt=0
 const progress=reloadAt?Math.max(0,(t-reloadAt)/1350):0
 sway*=.89
 let dx=aimX,dy=aimY
 if(sensor&&base){
  const diff=sensor[0]-base[0]
  dx-=Math.atan2(Math.sin(diff),Math.cos(diff))*.93
  dy+=(sensor[1]-base[1])*.93
 }
 renderPlayers(t,dx,dy)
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
 if(solo){
  if(t>=room.end)return results()
  if(me.reload&&t>=me.reload){me.ammo=16;me.reload=0}
  if(t>=nextAttack){
   nextAttack=t+Math.max(2200,4200-me.score*80)
   const shooter=bots.find(p=>p.hp);if(shooter)shooter.last=t
   if(me.shield<=t&&bots.some(a=>a.hp)&&me.hp){me.hp-=20;hurt();if(!me.hp)me.respawn=t+2200}
  }
  for(let p of [...bots,me])if(!p.hp&&p.respawn<=t){p.hp=p===me?100:60;p.respawn=0}
 }
 if(paused)return
 draw(t)
 if(held&&online)shoot(t)
 const sec=Math.ceil((room.end-Math.max(t,room.start))/1000),pre=Math.ceil((room.start-t)/1000)
 if(pre>0&&pre!==lastCountdown){tone();lastCountdown=pre}
 $('score').textContent=Math.floor(Math.max(0,sec)/60)+':'+String(Math.max(0,sec)%60).padStart(2,'0')+'   /   '+me.score+' KO'
 $('info').textContent=(!online&&!solo?'RECONNECTING':(solo?'PRACTICE':room.code+' · '+me.id.toUpperCase()))+'   /   '+(camMode?'CAMERA':'SIM')
 $('health').textContent='✚ '+me.hp
 $('ammo').textContent=reloadAt||me.reload?'RELOADING':me.ammo+' / 16'
 const cd=Math.ceil((me.next-t)/1000)
 if(cd>0)$('shield').textContent=cd+'s';else if(!$('shield').firstElementChild)$('shield').innerHTML=icon('shield')
 if(!online&&!solo)$('notice').textContent='RECONNECTING'
 else if(pre>0)$('notice').textContent=pre
 else if(Number($('notice').textContent))message(room.mode==='tags'?'FRAME A RIVAL BADGE':'TURN OR DRAG TO AIM',1300)
 else if(!me.hp)$('notice').textContent=room.mode==='royale'?'ELIMINATED · SPECTATING':'RESPAWNING'
 else if(solo&&nextAttack-t<850&&me.shield<=t)$('notice').textContent='INCOMING PULSE'
 else if(t>noticeUntil||Number($('notice').textContent))$('notice').textContent=room.mode==='tags'&&!targets.length?'FIND A RIVAL BADGE':''
}
frame()
