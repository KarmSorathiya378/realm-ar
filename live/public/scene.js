// Sample the exact same visible crop as the video element and pose detector.
export function crop(video,w,h){
 const vw=video.videoWidth,vh=video.videoHeight,k=Math.max(w/vw,h/vh)
 const width=w/k,height=h/k
 return [(vw-width)/2,(vh-height)/2,width,height]
}

export function illumination(rgba,width){
 let r=0,g=0,b=0,side=0
 const n=rgba.length/4
 for(let i=0;i<n;i++){
  const p=i*4
  r+=rgba[p];g+=rgba[p+1];b+=rgba[p+2]
  side+=(i%width<width/2?-1:1)*rgba[p+1]
 }
 const l=(r*.24+g*.65+b*.11)/n
 return {
  power:Math.min(1.48,.34+l/188),
  warm:Math.max(-.32,Math.min(.32,(r-b)/n/145)),
  side:Math.max(-1,Math.min(1,side/n/49))
 }
}

function median(a){return a.sort((l,r)=>l-r)[a.length>>1]}

// Block flow on a low-resolution luma image. Discard flat patches, large
// residuals, ambiguous matches and local motion without broad agreement.
export function motion(a,b,w,h){
 const vectors=[]
 const cost=(at,x,y,step=1)=>{
  let sum=0
  const d=x+w*y
  for(let i=-3;i<=3;i+=step){
   const start=at+i*w
   for(let j=-3;j<=3;j+=step)sum+=Math.abs(a[start+j]-b[start+j+d])
  }
  return sum
 }
 for(let gy=0;gy<4;gy++)for(let gx=0;gx<6;gx++){
  const at=Math.round(14+(w-29)*gx/5)+w*Math.round(13+(h-27)*gy/3)
  let lo=255,hi=0
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
   const v=a[at+w*i+j]
   lo=Math.min(lo,v);hi=Math.max(hi,v)
  }
  if(hi-lo<19)continue
  let bx=0,by=0,best=Infinity,other=Infinity
  for(let y=-8;y<=8;y++)for(let x=-10;x<=10;x++){
   const score=cost(at,x,y,3)
   if(score<best){other=best;best=score;bx=x;by=y}
   else other=Math.min(other,score)
  }
  if(best>170||best===other&&best===0&&(bx||by))continue
  const px=bx,py=by
  best=Infinity
  for(let y=py-1;y<=py+1;y++)for(let x=px-1;x<=px+1;x++){
   const e=cost(at,x,y)
   if(e<best){best=e;bx=x;by=y}
  }
  if(best>Math.min(920,10*(hi-lo))||Math.abs(bx)>10||Math.abs(by)>8)continue
  function sub(x,y){
   if(best<1)return 0
   const l=cost(at,bx-x,by-y),r=cost(at,bx+x,by+y)
   return .5*(l-r)/Math.max(1,l+r-2*best)
  }
  vectors.push({x:bx+sub(1,0),y:by+sub(0,1),gx,gy})
 }
 if(vectors.length<5)return null
 const x=median(vectors.map(v=>v.x)),y=median(vectors.map(v=>v.y))
 const inliers=vectors.filter(v=>Math.hypot(v.x-x,v.y-y)<1.9)
 if(inliers.length<Math.max(5,vectors.length*.55))return null
 if(new Set(inliers.map(v=>v.gx)).size<3||new Set(inliers.map(v=>v.gy)).size<2)return null
 const avg=k=>inliers.reduce((s,v)=>s+v[k],0)/inliers.length
 const stable=k=>Math.abs(avg(k))<.038?0:avg(k)
 return {x:stable('x'),y:stable('y')}
}

export function observeScene(){
 const sample=document.createElement('canvas')
 const g=sample.getContext('2d',{willReadFrequently:true})
 let last=null,work=null,stamp=-Infinity,videoTime=-1,gx=0,gy=0
 const light={power:1,warm:0,side:0}
 function reset(){
  last=work=null;stamp=-Infinity;videoTime=-1;gx=gy=0
  sample.width=0
  Object.assign(light,{power:1,warm:0,side:0})
 }
 function rotate(dx,dy){
  if(Number.isFinite(dx+dy)){gx+=dx;gy+=dy}
 }
 function read(video,width,height,t){
  if(t-stamp<45||video.currentTime===videoTime||!video.videoWidth||video.readyState<2||video.paused)return
  const h=80,w=Math.min(224,Math.max(80,Math.round(h*width/height)))
  if(sample.width!==w||sample.height!==h){
   sample.width=w;sample.height=h;last=null;work=new Uint8Array(w*h)
  }
  let pixels
  try{
   g.drawImage(video,...crop(video,width,height),0,0,w,h)
   pixels=g.getImageData(0,0,w,h).data
  }catch{return}
  const target=illumination(pixels,w)
  for(const k of ['power','warm','side'])light[k]+=(target[k]-light[k])*(last ? .16 : 1)
  for(let i=0;i<work.length;i++){
   const p=i*4
   work[i]=(pixels[p]*2+pixels[p+1]*5+pixels[p+2])>>3
  }
  // Integrate each frame interval exactly once. On a blank wall, use the phone's
  // motion sensor if available. Don't replay movement after a camera interruption.
  const continuous=last&&t-stamp<220
  const flow=continuous?motion(last,work,w,h):null
  const dx=!continuous?0:flow?-flow.x*width/(w*height):gx
  const dy=!continuous?0:flow?-flow.y/h:gy
  const old=last
  last=work;work=old||new Uint8Array(w*h)
  stamp=t;videoTime=video.currentTime;gx=gy=0
  return {dx,dy}
 }
 return {read,light,rotate,reset}
}
