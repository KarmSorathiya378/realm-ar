// A foreground island tells us where to run the detailed detector.
// It cannot identify a player or authorize a hit.
const clamp=(x,low,high)=>Math.max(low,Math.min(high,x))
export function detailWindow(parts,mw,mh,w,h,pass=0){
 const views=[]
 for(const part of parts){
  const width=(part.right-part.left+1)/mw,height=(part.base-part.top+1)/mh
  if(width*w<14||height*h<20)continue
  // Use the upper portion to avoid biasing the crop towards an extended arm.
  const limit=part.top+Math.max(3,(part.base-part.top)*.25)
  let sum=0,n=0
  for(const i of part.indices){
   if(Math.floor(i/mw)>limit)continue
   sum+=i%mw+.5;n++
  }
  if(!n)continue
  const x=sum/n/mw
  const edge=part.top/mh
  const y=edge+Math.min(height*.23,width*w/h*.47)
  const cost=Math.abs(x-.5)+Math.max(0,edge-.5,.5-edge-height)*.48
  views.push({x,y,width,height,cost})
 }
 const target=views.sort((a,b)=>a.cost-b.cost)[0]
 if(!target)return null
 const {x,y,width,height}=target
 const extent=Math.min(width*w,height*h*.75)
 const size=Math.round(clamp(extent*(pass%2?3.25:1.94),Math.min(h,pass%2?192:124),Math.min(h,w)))
 const left=clamp(Math.round(x*w-size/2),0,w-size)
 const top=clamp(Math.round(y*h-size/2),0,h-size)
 return {left,top,size,x,y}
}

// After a brief obstruction, the old face box can guide a new detection
// when segmentation is blank. It never contributes pixels or a player ID.
export function reacquireWindow(last,time,w,h,pass){
 if(!last||time<last.at||time-last.at>1100||pass%2)return null
 const size=Math.round(Math.min(w,h,Math.max(144,last.height*h*4.2)))
 const left=clamp(Math.round(last.x*w-size/2),0,w-size)
 const top=clamp(Math.round(last.y*h-size/2),0,h-size)
 return {left,top,size,x:last.x,y:last.y}
}

// Keep all other detections in the scene for identity and overlap tests.
// A second look can refine a small face, but cannot erase a different person.
export function mergeViews(full,detail){
 if(!full||!detail)return null
 if(!detail.length)return full
 const faces=full.slice(),used=new Set()
 for(const f of detail){
  const overlap=full.map((g,i)=>Math.abs(f.x-g.x)<(f.w+g.w)*.36&&Math.abs(f.y-g.y)<(f.h+g.h)*.36?i:-1).filter(i=>i>=0)
  if(!overlap.length){faces.push(f);continue}
  const i=overlap[0]
  if(overlap.length!==1||used.has(i))return null
  used.add(i)
  const g=full[i]
  if(f.vector&&(!g.vector||g.pixels<23))faces[i]=f
 }
 return faces
}

// If two detector scales keep returning the same ambiguity, keep
// trying independent views. Hold a working scale while it succeeds.
export function detectionScale(compact,pass){
 const sizes=compact?[256,288,352,320,384]:[320,384,288,352,256]
 return sizes[pass%sizes.length]
}
