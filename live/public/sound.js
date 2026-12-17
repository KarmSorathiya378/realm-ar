// The entire sound bank is served by the game. Decode once after a user gesture.
const clips={
 rifle0:[0,1.20],rifle1:[1.25,1.20],rifle2:[2.50,1.20],
 reload:[3.75,1.35],brass:[5.20,.68],plate:[5.95,.86],armor:[6.90,.45]
}

export function soundBank(){
 let ctx,master,samples,loading=false,muted=false,round=0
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
  active.clear()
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
 function play(key,gain=1,{delay=0,rate=1,pan=0,cutoff=0,skip=0}={}){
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
  volume.gain.value=gain
  output.connect(volume).connect(master)
  track(source)
  source.start(ctx.currentTime+delay,offset+skip,length-skip)
 }
 function shot(remote=false,position=0){
  play('rifle'+round++%3,remote ? .43 : .78,{
   rate:.975+Math.random()*.05,pan:remote?position:.05,cutoff:remote?2650:0
  })
  if(!remote)play('brass',.16,{pan:.72,delay:.35+Math.random()*.12,rate:.92+Math.random()*.16})
 }
 function tone(f=500,end=220,d=.12,v=.06){
  if(muted||!ctx||!master||document.hidden)return
  const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime
  o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+d)
  g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d)
  o.connect(g);g.connect(master);track(o);o.start(t);o.stop(t+d)
 }
 return {unlock,stop,play,shot,toggle,tone}
}
