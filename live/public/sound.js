// The entire sound bank is served by the game. Decode once after a user gesture.
const clips={
 rifle0:[0,1.20],rifle1:[1.25,1.20],rifle2:[2.50,1.20],
 reload:[3.75,1.35],brass:[5.20,.68],plate:[5.95,.86],armor:[6.90,.45]
}

export function soundBank(){
 let ctx,master,samples,loading=false,muted=false,round=0
 const tails=[null,null]
 const active=new Set()
 const download=()=>fetch('/foley.wav').then(r=>{
  if(!r.ok)throw Error('Could not load audio')
  return r.arrayBuffer()
 }).catch(()=>null)
 let bytes=download()
 function unlock(){
  try{
   if(!ctx){
    ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'})
    master=ctx.createGain()
    const compressor=ctx.createDynamicsCompressor()
    compressor.threshold.value=-9;compressor.ratio.value=5
    compressor.attack.value=.002;compressor.release.value=.16
    master.connect(compressor).connect(ctx.destination)
   }
   ctx.resume().catch(()=>{})
   if(!loading&&!samples){
    loading=true
    bytes.then(data=>data?ctx.decodeAudioData(data):Promise.reject())
     .then(buffer=>{samples=buffer;bytes=null})
     .catch(()=>{bytes=download()})
     .finally(()=>{loading=false})
   }
  }catch{}
 }
 function stop(){
  for(const node of active){try{node.stop()}catch{}}
  active.clear();tails.fill(null)
 }
 function toggle(){
  unlock()
  muted=!muted
  if(muted)stop()
  return muted
 }
 function track(node){
  active.add(node)
  node.onended=()=>active.delete(node)
 }
 function play(key,gain=1,{delay=0,rate=1,pan=0,cutoff=0,skip=0,duration=Infinity,channel=-1}={}){
  if(!ctx||!master||muted||document.hidden)return
  if(!samples){
   // Avoid a silent first tap on slow networks. Never queue a late gunshot.
   if(key.startsWith('rifle'))tone(126,38,.13,gain*.23)
   return
  }
  const [offset,length]=clips[key]
  if(skip>=length||skip<0)return
  const source=ctx.createBufferSource()
  source.buffer=samples;source.playbackRate.value=rate
  let output=source
  if(cutoff){
   const eq=ctx.createBiquadFilter()
   eq.type='lowpass';eq.frequency.value=cutoff
   output=output.connect(eq)
  }
  if(pan&&ctx.createStereoPanner){
   const p=ctx.createStereoPanner()
   p.pan.value=Math.max(-1,Math.min(1,pan))
   output=output.connect(p)
  }
  const volume=ctx.createGain()
  const at=ctx.currentTime+delay
  volume.gain.setValueAtTime(gain,at)
  if(channel!==-1){
   const old=tails[channel]
   if(old&&at-old.at<.215){
    // Duck only the previous tail, preserving the attack and final decay.
    old.gain.setTargetAtTime(old.level*.16,at,.024)
    old.node.stop(at+.19)
   }
   tails[channel]={at,gain:volume.gain,level:gain,node:source}
  }
  const size=Math.min(duration,length-skip)
  if(size<length-skip){
   volume.gain.setValueAtTime(gain,at+Math.max(0,size/rate-.016))
   volume.gain.linearRampToValueAtTime(0,at+size/rate)
  }
  output.connect(volume).connect(master)
  track(source)
  source.start(at,offset+skip,size)
 }
 function shot(remote=false,position=0,id='r7'){
  const smg=id==='v9',pistol=id==='p17'
  play('rifle'+round++%3,remote ? .35 : pistol ? .72 : smg ? .59 : .73,{
   duration:pistol?.44:Infinity,rate:(pistol?1.105:smg?1.21:.965)+Math.random()*.052,pan:remote?position:.05,cutoff:remote?2650:0,channel:remote?1:0
  })
  if(!remote){
   const delay=pistol?.061:smg?.034:.047
   play('reload',pistol?.28:smg?.13:.18,{skip:1.01,duration:pistol?.115:.084,delay,
    rate:(pistol?1.19:smg?1.35:1.06)+Math.random()*.05,pan:.16})
  }
  if(!remote&&(!smg||round%2))play('brass',.095,{pan:.66,delay:.39+Math.random()*.09,rate:(smg?1.08:.88)+Math.random()*.17})
 }
 // Keep metallic transients at natural pitch. Stretch the gaps between them.
 function reload(duration,empty,elapsed=0,pistol=false){
  const beats=pistol?[[0,.156,.19],[.28,.285,.21],[.6,.56,.12],[.73,.697,.23]]:[[0,.03,.26],[.30,.225,.19],[.52,.39,.14],[.68,.59,.28]]
  if(empty)beats.push([1,pistol?.823:.79,.28])
  for(const [offset,fraction,len] of beats){
   const start=duration*fraction/1000-elapsed/1000
   if(start+len<=0)continue
   const skipped=Math.max(0,-start)
   play('reload',.78,{delay:Math.max(0,start),skip:offset+skipped,duration:len-skipped})
  }
 }
 function tone(f=500,end=220,d=.12,v=.06){
  if(muted||!ctx||!master||document.hidden)return
  const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime
  o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+d)
  g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d)
  o.connect(g);g.connect(master);track(o);o.start(t);o.stop(t+d)
 }
 return {unlock,stop,play,shot,reload,toggle,tone}
}
