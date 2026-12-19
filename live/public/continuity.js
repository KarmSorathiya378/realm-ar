import {components} from './visible.js'

// Hold only small, local texture samples from the last confirmed body.
// A successful follow never renews the original identity deadline.
export const followWindow=2200,followAge=335
const gap=430,reach=17,radius=3
const fail=Object.freeze({status:'search'})
const spread=(p,q)=>Math.max(Math.abs(p.x-q.x),Math.abs(p.y-q.y))
const close=(p,q)=>Math.max(Math.abs(p.dx-q.dx),Math.abs(p.dy-q.dy))<=2
const clip=(x,a,b)=>Math.max(a,Math.min(b,x))

// Sample a 7x7 patch at a point with texture on both axes. Flat cloth
// and a single edge along a wall cannot establish correspondence.
function patchAt(luma,w,x,y){
 const a=new Uint8Array(49)
 let low=255,high=0,horiz=0,vert=0,cross=0
 for(let i=0;i<49;i++){
  const j=(y+Math.floor(i/7)-3)*w+x+i%7-3,v=luma[j]
  a[i]=v;low=Math.min(low,v);high=Math.max(high,v)
  if(i%7>0&&i>=7){
   const u=v-luma[j-1],b=v-luma[j-w]
   horiz+=u*u;vert+=b*b;cross+=u*b
  }
 }
 const score=(horiz*vert-cross*cross)/(1+horiz+vert)
 if(high-low<32||score<240)return
 return {x,y,a,score,dx:0,dy:0}
}

function seeds(image,region,w,h,face,hand){
 const inside=new Uint8Array(w*h)
 for(const i of region.indices){
  const x=i%w,y=Math.floor(i/w)
  if(hand){
   // Seed only the connected player near the linked wrist. Never use a
   // different foreground subject as a source of texture.
   if(Math.hypot(x-face.x*w,y-face.y*h)>face.w*w*10)continue
  }else if(y<(face.y+face.h*.44)*h||y>(face.y+face.h*6)*h||Math.abs(x/w-face.x)>face.w*3.85)continue
  inside[i]=1
 }
 const points=[]
 // Keep distributed corners, including the arms. Do not seed background
 // texture across holes or the top, concealed face.
 for(let y=radius;y<h-radius;y+=2)for(let x=radius;x<w-radius;x+=2){
  const i=y*w+x
  if(!inside[i])continue
  let valid=true
  for(let dy=-3;dy<=3&&valid;dy++)for(let dx=-3;dx<=3;dx++)if(!inside[i+dy*w+dx]){valid=false;break}
  if(!valid)continue
  const p=patchAt(image,w,x,y)
  if(p)points.push(p)
 }
 const best=[]
 points.sort((a,b)=>b.score-a.score)
 for(const p of points){
  if(!best.some(q=>spread(q,p)<5))best.push(p)
  if(best.length===148)break
 }
 return best
}

// Compare each patch to its original sample, allowing mild illumination
// change. Reject repeated patterns with two plausible displacements.
function match(p,image,w,h){
 const cx=p.x+p.dx,cy=p.y+p.dy
 const x0=Math.max(3,cx-reach),x1=Math.min(w-4,cx+reach)
 const y0=Math.max(3,cy-reach),y1=Math.min(h-4,cy+reach)
 let best=Infinity,second=Infinity,bx,by
 const costs=[]
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const i=y*w+x
  let error=0
  for(let dy=-2;dy<=2;dy+=2)for(let dx=-2;dx<=2;dx+=2){
   error+=Math.abs(image[i+dy*w+dx]-p.a[24+7*dy+dx])
  }
  if(error>159)continue
  let sum=0,abs=0
  for(let j=0;j<49;j++){
   const d=image[i+(Math.floor(j/7)-3)*w+j%7-3]-p.a[j]
   sum+=d;abs+=Math.abs(d)
  }
  if(abs>49*19)continue
  const light=clip(sum/49,-10,10)
  let residual=0
  for(let j=0;j<49;j++)residual+=Math.abs(image[i+(Math.floor(j/7)-3)*w+j%7-3]-p.a[j]-light)
  const cost=(residual+.2*abs)/49
  if(cost<best){best=cost;bx=x;by=y}
  costs.push(x,y,cost)
 }
 if(best>11)return
 for(let n=0;n<costs.length;n+=3){
  if(Math.max(Math.abs(costs[n]-bx),Math.abs(costs[n+1]-by))>2)second=Math.min(second,costs[n+2])
 }
 if(second<best*1.35+2)return
 return {...p,dx:bx-p.x,dy:by-p.y,error:best}
}

export function followPlayer(w,h){
 let state=null
 function reset(){state=null}
 function observe({target,face,faces,mask,image,time,version,parts,hand=false}){
  if(!image||image.length!==w*h||!Number.isFinite(time)||!mask||mask.length!==w*h){
   reset();return fail
  }
  if(state&&(version!==state.version||time<=state.time||time-state.time>gap))reset()
  parts??=components(mask,w,h,true)
  // Ignore tiny fragments touching the principal silhouette, but reject
  // a second separate subject or two sizeable pieces of similar extent.
  const main=parts[0]?.count>=w*h*.003?parts[0]:null
  if(main&&parts.slice(1).some(p=>p.count>Math.max(main.count*.5,w*h*.008)||
     p.count>w*h*.004&&Math.max(p.left-main.right,main.left-p.right,p.top-main.base,main.top-p.base)>5)){
   reset();return fail
  }
  // A second visible person, an ambiguous face or an identity mismatch
  // cancels the lock, even for someone wearing identical clothing.
  if(faces!==0){
   const prev=state
   reset()
   if(!face||!target||faces!==1||!main)return fail
   const region=parts[0]
   if(!region.indices.some(i=>Math.abs(i%w/w-face.x)<face.w*.18&&Math.abs(Math.floor(i/w)/h-face.y)<face.h*.18))return fail
   const patches=seeds(image,region,w,h,face,hand)
   if(patches.length<3)return fail
   state={time,version,target,faceAt:time,patches,verified:prev?.target===target&&time-prev.faceAt<=gap}
   return fail
  }
  const prior=state
  reset()
  if(!prior?.verified||time-prior.faceAt>=followWindow)return fail
  const matches=[]
  const raw=prior.patches
  for(const p of raw){
   const q=match(p,image,w,h)
   if(q)matches.push(q)
  }
  function neighbors(points){
   return points.filter(p=>{
    let n=0
    for(const q of points)if(spread(p,q)<=32&&close(p,q)&&++n===3)return true
    return false
   })
  }
  const supported=neighbors(matches)
  if(supported.length<3)return fail
  const maskOut=new Uint8Array(w*h)
  let left=w,top=h,right=-1,base=-1,anchor
  // If segmentation loses a small isolated hand entirely, accept only
  // very recent, tightly matching texture, with no extrapolation.
  const aligned=supported.filter(p=>mask[(p.y+p.dy)*w+p.x+p.dx]>.78).length
  const tiny=!main||supported.length>20&&aligned<supported.length*.65
  const island=new Uint8Array(w*h)
  if(main)for(const i of main.indices)island[i]=1
  if(tiny&&(hand||time-prior.faceAt>=1050||supported.length<4))return fail
  // Clip before building the hit mask. A lone patch cannot borrow
  // support from matches that failed the foreground check.
  const retained=neighbors(supported.filter(p=>{
   const i=(p.y+p.dy)*w+p.x+p.dx
   return tiny?p.error<=8:!!island[i]&&mask[i]>=.81
  }))
  if(retained.length<(tiny?4:3))return fail
  for(const p of retained){
   const u=p.x+p.dx,v=p.y+p.dy
   if(!anchor||p.score>anchor.score)anchor=p
   for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
    const x=u+dx,y=v+dy,i=y*w+x
    if(!tiny&&!island[i]||Math.abs(image[i]-p.a[24+7*dy+dx])>(tiny?13:26))continue
    maskOut[i]=1
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);base=Math.max(base,y)
   }
  }
  if(right-left<5||base-top<5)return fail
  // Discard lost patches permanently until another valid face match.
  state={...prior,time,patches:retained}
  const x=(left+right+1)/(2*w),width=(right-left+1)/w/1.18
  return {status:'single',matched:true,partial:true,follow:true,target:prior.target,x,y:top/h,bottom:(base+1)/h,
   hipX:x,width,hipWidth:width,mask:maskOut,w,h,scale:1,
   validFor:Math.min(followAge,prior.faceAt+(tiny?1050:followWindow)-time),
   anchor:{x:(anchor.x+anchor.dx+.5)/w,y:(anchor.y+anchor.dy+.5)/h,w:8/w,h:8/h}}
 }
 return {observe,reset}
}
