// A round-local clothing sample. Never replace it with the last person seen.
// The chroma channels tolerate small exposure changes. Keep luminance too
// so that two neutral shirts of different brightness are distinguishable.
import {onTorso} from './pose.mjs'
import {components} from './visible.js'

// Spend more horizontal samples on narrow exposures while retaining the
// vertical context above and below the sight. Only the worker sees this crop.
export const closeScale=.29
export const closeHeight=.76
export const maxAge=275

function swatch(data,i){
 const r=data[i],g=data[i+1],b=data[i+2]
 const y=(r+2*g+b)*.25
 return [y,(r-g)/(y+65),(b-g)/(y+65)]
}
function similar(a,b){
 const limit=24+b[0]*.14
 const dy=(a[0]-b[0])/limit,du=(a[1]-b[1])/.19,dv=(a[2]-b[2])/.19
 return dy*dy+du*du+dv*dv<=1
}
function median(samples){
 return [0,1,2].map(k=>samples.map(s=>s[k]).sort((a,b)=>a-b)[samples.length>>1])
}

// Sample just the fabric under the center guide. Refuse small, unstable,
// very dark or clipped references. A landmark-only head cannot enroll.
export function readShirt(p,rgba,w,h){
 if(p.status!=='single'||p.width<.045||p.bottom-p.y<.105)return null
 if(p.partial&&(!p.mask||p.bottom-p.y<.24))return null
 const fraction=(.5-p.y)/(p.bottom-p.y)
 if(fraction<(p.partial ? .16 : .015)||fraction>(p.partial ? .66 : .86))return null
 const cx=w>>1,cy=h>>1
 const rx=Math.max(2,Math.min(9,Math.floor(p.width*w*.26)))
 const ry=Math.max(2,Math.min(8,Math.floor((p.bottom-p.y)*h*.19)))
 const samples=[]
 for(let y=cy-ry;y<=cy+ry;y++)for(let x=cx-rx;x<=cx+rx;x++){
  if(onTorso(p,(x+.5)/w,(y+.5)/h))samples.push(swatch(rgba,(y*w+x)*4))
 }
 if(samples.length<(2*rx+1)*(2*ry+1)*.75)return null
 const color=median(samples)
 if(color[0]<5||color[0]>251||samples.filter(c=>similar(c,color)).length<samples.length*.5)return null
 return color
}

export function registration(){
 let frames=[],last=-Infinity
 return (sample,t)=>{
  if(!sample||t-last>520||frames.length&&!similar(sample,frames[0]))frames=[]
  last=t
  if(!sample)return null
  frames.push(sample)
  if(frames.length>3)frames.shift()
  return frames.length===3?median(frames):null
 }
}

// Recheck the current video at the instant of a shot. This also rejects a
// fast cut from a good mask to a wall before the next inference completes.
export function checkPatch(data,color){
 if(!color||!data?.length||!similar(swatch(data,(data.length>>3)*4),color))return false
 let n=0
 for(let i=0;i<data.length;i+=4)if(similar(swatch(data,i),color))n++
 return n>=data.length/4*.48
}

// Cheap test before another model pass. A shifted reticle or a lean
// still gets a crop if a few matching pixels are near the center.
export function nearCenter(rgba,w,h,color){
 let n=0
 for(let y=Math.floor(h*.37);y<h*.63;y+=2)for(let x=Math.floor(w*.4);x<w*.6;x+=2){
  if(similar(swatch(rgba,4*(y*w+x)),color)&&++n>=6)return true
 }
 return false
}

function poseRegion(p,w,h){
 if(p.status!=='single')return []
 const indices=[]
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(onTorso(p,(x+.5)/w,(y+.5)/h))indices.push(y*w+x)
 }
 return [{indices,top:p.y*h,base:p.bottom*h,left:(p.x-p.width*.59)*w,right:(p.x+p.width*.59)*w}]
}

// Intersect the measured person with observed matching fabric. Never
// fill holes or expand a bounding rectangle to make it easier to hit.
function candidate(region,rgba,w,h,color,scale,scaleY,torso){
 const {top,base,indices}=region
 const mask=new Uint8Array(w*h)
 let hits=0,total=0
 for(const i of indices){
  const x=i%w,y=(i/w)|0
  if(torso){
   if(!onTorso(torso,(x+.5)/w,(y+.5)/h))continue
  }else if(y>top+.73*(base-top)&&base-top>h*.32)continue
  total++
  if(similar(swatch(rgba,i*4),color)){mask[i]=1;hits++}
 }
 const neutral=Math.hypot(color[1],color[2])<.13
 const share=torso ? (neutral ? .44 : .30) : (neutral ? .32 : .18)
 if(hits<Math.max(16,total*share))return null
 // Require a cluster, not a scattering of coincidental pixels.
 const solid=new Uint8Array(w*h)
 let l=w,r=-1,t=h,b=-1,count=0
 for(const i of indices){
  if(!mask[i])continue
  const x=i%w,y=(i/w)|0
  if(!x||x>=w-1||!y||y>=h-1)continue
  if(mask[i-1]+mask[i+1]+mask[i-w]+mask[i+w]<3)continue
  solid[i]=1;count++
  l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)
 }
 if(count<14||r-l<3||b-t<4)return null
 if(!torso&&neutral&&count<26)return null
 const x=.5+((l+r+1)*.5/w-.5)*scale,width=(r-l+1)/w*scale/1.18
 return {status:'single',matched:true,partial:true,x,y:.5+(t/h-.5)*scaleY,width,
  bottom:.5+((b+1)/h-.5)*scaleY,hipX:x,hipWidth:width,
  mask:solid,w,h,scale,scaleY,hands:torso?.hands||null}
}

// A mask can contain several people. Select only an unambiguous match.
// On a browser without segmentation use a current, supported pose.
export function matchShirt(p,rgba,w,h,color,prob=null,scale=1,scaleY=scale){
 const multiple=p.status==='multiple'
 const full=p.status==='single'&&!p.partial
 const parts=prob?components(prob,w,h,true):poseRegion(p,w,h)
 if(multiple&&parts.length<2)return {status:'multiple'}
 const matches=[]
 for(const part of parts){
  const torso=full&&p.x*w>=part.left-2&&p.x*w<=part.right+2&&
   p.y*h<=part.base+2&&p.bottom*h>=part.top-2?p:null
  const match=candidate(part,rgba,w,h,color,scale,scaleY,torso)
  if(match)matches.push(match)
 }
 // Cover can break one partial silhouette vertically. Only merge
 // touching columns with a small gap and no multi-pose evidence.
 if(!multiple&&matches.length===2){
  const [upper,lower]=matches.sort((a,b)=>a.y-b.y)
  if(Math.abs(upper.x-lower.x)<Math.min(upper.width,lower.width)*.59&&
     lower.y>=upper.bottom&&lower.y-upper.bottom<.07*scaleY){
   for(let i=0;i<w*h;i++)upper.mask[i]|=lower.mask[i]
   upper.bottom=lower.bottom;upper.hipX=lower.x;upper.hipWidth=lower.width
   return upper
  }
 }
 if(matches.length>1)return {status:'multiple'}
 if(matches.length===1)return matches[0]
 if(multiple)return {status:'multiple'}
 return {status:parts.length?'different':'search'}
}
