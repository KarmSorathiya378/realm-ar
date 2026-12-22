import {handMaxAge,handSigns} from './rules.js'
import {components,onPart} from './visible.js'
import {followPlayer,followWindow} from './continuity.js'

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const mix=(a,b,f)=>({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f})
const gap=360,returnWindow=1400,maxStep=1.7
const signals=new Set(['Thumb_Up','Victory','Closed_Fist'])

// Landmarks and appearance live only in the dedicated worker. Keep a small
// central texture sample for brief dropouts, never a reusable hand profile.
export function observeHand(frame,points,gesture,side){
 const {rgba,w,h}=frame
 if(points?.length!==21||points.some(p=>!Number.isFinite(p.x+p.y)))return
 const center=mix(points[0],points[9],.59)
 const span=Math.max(distance(points[0],points[9]),distance(points[5],points[17]))
 if(span<11||span>h*.85||center.x<span*.26||center.x>=w-span*.26||center.y<span*.26||center.y>=h-span*.26)return
 const patch=[],rgb=[0,0,0]
 for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
  const k=4*(Math.floor(center.y+dy*span*.056)*w+Math.floor(center.x+dx*span*.056))
  patch.push((rgba[k]+2*rgba[k+1]+rgba[k+2])*.25)
  for(let c=0;c<3;c++)rgb[c]+=rgba[k+c]/49
 }
 const sign=gesture?.score>=.55&&signals.has(gesture.categoryName)?gesture.categoryName:null
 return {...center,span,points,sign,side,patch,rgb}
}

function samePatch(a,b){
 let delta=0,error=0,lo=255,hi=0
 for(let i=0;i<49;i++){
  lo=Math.min(lo,a[i]);hi=Math.max(hi,a[i]);delta+=a[i]-b[i]
 }
 if(hi-lo<22||Math.abs(delta/49)>15)return false
 for(let i=0;i<49;i++)error+=Math.abs(a[i]-b[i]-delta/49)
 return error/49<7
}
function compatible(t,v,time){
 const prev=t.last,dt=time-t.time
 const scale=v.span/prev.span
 if(dt<=0||dt>returnWindow||scale<.6||scale>1.7||prev.side&&v.side&&prev.side!==v.side)return false
 const d=distance(prev,v)/Math.max(prev.span,v.span)
 const color=Math.max(...v.rgb.map((c,i)=>Math.abs(c-prev.rgb[i])))
 if(t.missing||dt>gap){
  if(!t.target&&t.first&&dt<=gap)return d<.7&&color<36
  return !!t.target&&d<.9&&scale>.78&&scale<1.3&&color<23&&samePatch(prev.patch,v.patch)
 }
 return d<Math.min(maxStep,.64+dt*.006)&&color<64
}

// Require two distinct, sustained poses on the same continuously visible
// hand. A single incidental thumbs-up cannot activate any roster slot.
function advance(t,v,time,ids){
 if(t.target)return
 if(time-t.armed>3700)t.first=null
 if(!v.sign||t.sign!==v.sign){
  t.sign=v.sign;t.since=time;t.count=1
  return
 }
 if(++t.count<2||time-t.since<180)return
 if(v.sign===t.first){t.armed=time;return}
 const hit=ids.find(id=>{
  const pair=handSigns(id)
  return pair&&pair[0]===t.first&&pair[1]===v.sign
 })
 if(hit){t.target=hit;return}
 t.first=ids.some(id=>handSigns(id)?.[0]===v.sign)?v.sign:null
 t.armed=time
}

export function handTracks(){
 let tracks=[],version,stamp=0
 return function update(views,time,generation,ids){
  if(generation!==version||time<=stamp)tracks=[]
  version=generation;stamp=time
  tracks=tracks.filter(t=>time-t.time<=returnWindow&&(!t.target||ids.includes(t.target)))
  const candidates=views.map(v=>{
   const matches=tracks.filter(t=>compatible(t,v,time))
   // Two hands can trade places between frames. A nearby competing palm
   // texture can veto a positional match, never create or redirect one.
   if(matches.length===1&&tracks.length>1&&!samePatch(matches[0].last.patch,v.patch)){
    for(const t of tracks){
     if(t!==matches[0]&&time-t.time<=gap&&distance(t.last,v)<maxStep*Math.max(t.last.span,v.span)&&
        samePatch(t.last.patch,v.patch))matches.push(t)
    }
   }
   return matches
  })
  // Crossing paths, duplicate seat signals and indistinguishable candidates
  // destroy the conflicting associations. Never guess the nearest player.
  const blocked=new Set(),used=new Set(),active=[]
  let conflict=false
  for(let i=0;i<views.length;i++){
   const v=views[i],matches=candidates[i]
   if(matches.length>1||matches.some(t=>candidates.some((c,j)=>j!==i&&c.includes(t)))||
      views.some((o,j)=>j!==i&&distance(o,v)<1.1*Math.max(o.span,v.span))){
    conflict=true
    for(const t of matches)blocked.add(t)
    continue
   }
   const t=matches[0]||{}
   used.add(t)
   if(t.missing||time-t.time>gap){t.sign=null;t.since=time;t.count=0}
   advance(t,v,time,ids)
   t.last=v;t.time=time;t.missing=false
   active.push(t)
  }
  const retained=tracks.filter(t=>(t.target||t.first&&time-t.time<=gap)&&!used.has(t)&&!blocked.has(t))
  for(const t of retained)t.missing=true
  tracks=[...active,...retained]
  const dup=new Set(active.filter(t=>t.target&&active.some(u=>u!==t&&u.target===t.target)).map(t=>t.target))
  if(dup.size)conflict=true
  tracks=tracks.filter(t=>!dup.has(t.target)&&(!t.missing||!t.target||!active.some(v=>v.target===t.target)))
  const linked=active.filter(t=>t.target&&!dup.has(t.target))
  return {linked,status:conflict?'conflict':active.some(t=>t.first)?'nextSign':views.length?'signal':'search'}
 }
}

// Keep the worker's seat and mask decisions independent of detector order.
export function handScene(){
 const update=handTracks()
 let follow,previousHeight,generation,lastLinked=-Infinity,lastCrowd=-Infinity
 return (frame,views,foreground)=>{
  const {time,version,reference,compact,w,h}=frame
  if(version!==generation){
   generation=version;lastLinked=lastCrowd=-Infinity;follow?.reset()
  }
  const {linked,status}=update(views,time,version,Object.keys(reference))
  // Losing one detection doesn't make a merged silhouette safe to assign
  // to the remaining hand. Stick to hand pixels through the return window.
  if(views.length>1||status==='conflict')lastCrowd=time
  const single=views.length===1&&linked.length===1
  if(single)lastLinked=time
  const body=!compact&&time-lastCrowd>returnWindow&&
   (single||!views.length&&time-lastLinked<followWindow)?foreground(frame):null
  // An unrelated conflict must not hide a clear third hand. Exclude any
  // strokes shared with unassigned hands before exposing playable masks.
  const excluded=linked.length?views.filter(v=>!linked.some(t=>t.last===v))
   .map(v=>handMask(frame,v,null)).filter(Boolean):[]
  const poses=linked.map(t=>handMask(frame,t.last,t.target,body?.mask,excluded)).filter(Boolean)
  if(!body)follow?.reset()
  else{
   if(previousHeight!==body.mh){
    previousHeight=body.mh
    follow=followPlayer(body.mw,body.mh)
   }
   const anchor=poses[0]?.body?poses[0].anchor:null
   // Confirm the same attached subject twice before following local texture.
   const continuation=follow.observe({...body,hand:true,face:anchor,faces:views.length,
    target:poses[0]?.target,time,version})
   if(!views.length&&continuation.matched)return continuation
  }
  if(!linked.length)return {status}
  if(!poses.length)return {status:'search'}
  const dist=a=>Math.hypot(a.anchor.x-.5,(a.anchor.y-.5)*h/w)
  poses.sort((a,b)=>Number(onPart(b,.5,.5))-Number(onPart(a,.5,.5))||dist(a)-dist(b))
  return {...poses[0],others:poses.slice(1)}
 }
}

// Paint narrow bones plus a solid palm. A bounding rectangle would also
// award hits on empty space between fingers or on the wall behind a V.
export function handMask(frame,v,target,foreground,excluded=[]){
 const {w,h,rgba}=frame
 const mw=320,mh=Math.round(mw*h/w),sx=mw/w,sy=mh/h
 const mask=new Uint8Array(mw*mh),a=v.points
 function stroke(p,q,r){
  const dx=q.x-p.x,dy=q.y-p.y
  const l=Math.max(0,Math.floor((Math.min(p.x,q.x)-r)*sx)),b=Math.min(mh-1,Math.floor((Math.max(p.y,q.y)+r)*sy))
  const u=Math.max(0,Math.floor((Math.min(p.y,q.y)-r)*sy)),right=Math.min(mw-1,Math.floor((Math.max(p.x,q.x)+r)*sx))
  for(let y=u;y<=b;y++)for(let x=l;x<=right;x++){
   const i=y*mw+x
   if(mask[i])continue
   const px=(x+.5)/sx,py=(y+.5)/sy
   const f=Math.max(0,Math.min(1,((px-p.x)*dx+(py-p.y)*dy)/(dx*dx+dy*dy||1)))
   if((px-p.x-f*dx)**2+(py-p.y-f*dy)**2>r*r)continue
   const k=4*(Math.floor(py)*w+Math.floor(px))
   // Reject visibly different surfaces along inferred finger joints.
   if(v.rgb.reduce((sum,c,j)=>sum+Math.abs(c-rgba[k+j]),0)<184)mask[i]=1
  }
 }
 stroke(mix(a[0],a[9],.29),mix(a[0],a[9],.81),.235*v.span)
 for(const j of [1,5,9,13,17]){
  stroke(mix(a[0],a[j],.19),a[j],.117*v.span)
  for(let k=j;k<j+3;k++)stroke(a[k],a[k+1],.074*v.span)
 }
 // Extend only into a single, compact foreground component touching the
 // wrist AND the palm. Never join disconnected islands across cover.
 let body=false
 if(foreground?.length===mask.length){
  const parts=components(foreground,mw,mh,true),p=parts[0]
  if(parts.length===1&&p.count<mask.length*.58&&p.right-p.left<1.25*(p.base-p.top)){
   let wrist=0,palm=0
   for(const i of p.indices){
    if(mask[i])palm++
    if(Math.hypot(i%mw-a[0].x*sx,Math.floor(i/mw)-a[0].y*sy)<v.span*sx*.26)wrist++
   }
   if(palm>Math.max(4,(v.span*sx)**2*.12)&&wrist>=3&&(p.base-p.top)>v.span*sy*2.5){
    // Coarse segmentation fills gaps between fingers. On the hand side
    // of the wrist only the measured hand strokes can award those hits.
    for(const i of p.indices){
     const dx=(i%mw+.5)/sx-a[0].x,dy=(Math.floor(i/mw)+.5)/sy-a[0].y
     if(dx*(v.x-a[0].x)+dy*(v.y-a[0].y)>0&&Math.hypot(dx,dy)<2.7*v.span)continue
     if(foreground[i]>.9)mask[i]=1
    }
    body=true
   }
  }
 }
 let left=mw,right=-1,top=mh,base=-1,count=0
 for(let i=0;i<mask.length;i++)if(mask[i]){
  if(excluded.length&&excluded.some(p=>p.mask[i])){mask[i]=0;continue}
  const x=i%mw,y=Math.floor(i/mw)
  count++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);base=Math.max(base,y)
 }
 if(count<8)return null
 const x=(left+right+1)/(2*mw),width=(right+1-left)/mw/1.18
 return {status:'single',target,matched:true,hand:true,body,partial:true,validFor:handMaxAge,
  mask,w:mw,h:mh,scale:1,x,hipX:x,y:top/mh,bottom:(base+1)/mh,width,hipWidth:width,
  anchor:{x:v.x/w,y:v.y/h,w:v.span*1.18/w,h:v.span*1.18/h}}
}
