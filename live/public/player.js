import {components} from './visible.js'

// Match one reference for one round. Distances below are tuning parameters,
// not probabilities. Never learn from someone entering after acquisition.
// The longer window is only useful when both live patches remain nearly
// unchanged. It keeps a steady aim usable on phones doing 4–6 checks/s.
export const freshAge=275,maxAge=480
function distance(a,b){
 if(a?.length!==128||b?.length!==128)return Infinity
 let sum=0
 for(let i=0;i<128;i++)sum+=(a[i]-b[i])**2
 return Number.isFinite(sum)?Math.sqrt(sum):Infinity
}

// Start upright, tilt in the requested direction, then return upright.
// Only the two upright ends need identity measurements. The motion
// samples are bound to their position and cannot complete a link alone.
export function acquire(direction=0){
 let first=null,count=0,start=0,last=0,stage=0,holds=0
 function reset(){first=null;count=stage=holds=0}
 return (face,time)=>{
  if(time-last>(direction?2600:650)||first&&time-start>34000)reset()
  const motion=stage===1&&first&&face?.motionOnly===true
  if(!face||!motion&&!Number.isFinite(distance(face.vector,face.vector))){
   if(!direction)reset()
   return {status:'search',progress:0}
  }
  const roll=face.roll||0
  // A rolled face produces a noisier embedding. Use the neutral reading
  // for the actual link. A turn must stay in frame and end on that face.
  if(first){
   const turned=stage>0&&Math.abs(roll-(first.roll||0))>=8
   // Tilt frames supply motion only. Require the same upright face
   // on both sides, and a tightly bounded displacement during the tilt.
   const shift=Math.hypot(first.x-face.x,first.y-face.y)
   const sameSize=face.w>=first.w*.58&&face.w<=first.w*1.60
   if(!sameSize||shift>(turned?.09:.14)||(!motion&&!turned&&distance(first.vector,face.vector)>.40)){
    reset()
    if(motion)return {status:'search',progress:0}
   }
  }
  if(!first){
   if(direction&&Math.abs(roll)>14)return {status:'level',progress:0}
   first=face;start=time
  }
  last=time;count++
  if(!stage){
   const progress=direction?Math.min(1,(time-start)/125,count/2):Math.min(1,(time-start)/510,count/4)
   if(progress<1)return {status:'confirm',progress:progress*(direction?.4:1)}
   if(direction)stage=1
  }
  if(stage===1){
   const angle=direction*(roll-(first.roll||0))
   holds=angle>=10?holds+1:0
   if(holds>=2){stage=2;holds=0}
   return {status:stage===2?'return':'tilt',progress:stage===2?.8:.4+Math.min(.3,Math.max(0,angle)*.015)}
  }
  if(stage===2){
   if(Math.abs(roll-(first.roll||0))>=8||!face.vector)return {status:'return',progress:.85}
   if(distance(first.vector,face.vector)>.40){reset();return {status:'search',progress:0}}
  }
  return {status:'paired',reference:first.vector}
 }
}

export function duplicate(vector,book){
 return Object.values(book).some(other=>distance(vector,other)<=.48)
}

// Compare across both axes. Each face must identify one unique player,
// and that player may not match two people in the current scene.
export function identify(faces,book){
 const options=[]
 let ambiguous=false
 for(const [id,reference] of Object.entries(book)){
  const result=choose(faces,reference)
  if(result.status==='multiple'){ambiguous=true;continue}
  if(!result.face)continue
  const d=distance(reference,result.face.vector)
  if(Object.entries(book).some(([key,v])=>key!==id&&distance(v,result.face.vector)<Math.max(.48,d+.085))){
   ambiguous=true;continue
  }
  options.push({id,face:result.face})
 }
 if(!options.length)return {status:!faces.length?'search':ambiguous?'multiple':'different'}
 const cost=f=>Math.abs(f.x-.5)+Math.max(0,f.y-.52,.5-f.y-f.h*3)*.55
 options.sort((a,b)=>cost(a.face)-cost(b.face))
 return {status:'single',...options[0],options}
}

export function choose(faces,reference){
 if(!faces.length)return {status:'search'}
 if(!reference){
  if(faces.length!==1)return {status:'multiple'}
  const f=faces[0]
  if(Math.abs(f.x-.5)>.085||Math.abs(f.y-.45)>.18)return {status:'center'}
  if(f.pixels<(f.motionOnly?29:36)||f.score<(f.motionOnly?.39:.47))return {status:'closer'}
  return {status:'candidate',face:f}
 }
 const ranked=faces.map(face=>({face,d:distance(reference,face.vector)})).sort((a,b)=>a.d-b.d)
 const [best,next]=ranked
 if(best.d>.48||best.face.pixels<23)return {status:'different'}
 if(next&&(next.d<=.48||next.d-best.d<.085))return {status:'multiple'}
 // Do not credit overlapping heads even if only one vector is close.
 const f=best.face
 if(faces.some(g=>g!==f&&Math.abs(f.x-g.x)<(f.w+g.w)*.48&&Math.abs(f.y-g.y)<(f.h+g.h)*.48))return {status:'multiple'}
 return {status:'single',face:f}
}

// The small inner ellipse is supported by eyes, nose and mouth. A torso
// must be part of the same foreground island as this face in THIS frame.
export function visiblePlayer(f,faces,prob,w,h,parts){
 const mask=new Uint8Array(w*h)
 let left=w,right=-1,top=h,base=-1
 function mark(i){
  const x=i%w,y=(i/w)|0
  mask[i]=1
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);base=Math.max(base,y)
 }
 const contains=(part,head)=>part.indices.some(i=>
  Math.abs((i%w+.5)/w-head.x)<head.w*.18&&Math.abs((((i/w)|0)+.5)/h-head.y)<head.h*.19)
 parts??=prob&&components(prob,w,h,true)
 const body=parts&&parts.find(part=>contains(part,f))
 const shared=body&&faces.some(g=>g!==f&&contains(body,g))
 for(let i=0;i<mask.length;i++){
  const dx=((i%w+.5)/w-f.x)/f.w,dy=((((i/w)|0)+.5)/h-f.y)/f.h
  if((dx/.39)**2+(dy/.43)**2<=1&&(!body||prob[i]>.58))mark(i)
 }
 if(body&&!shared){
  for(const i of body.indices){
   const x=(i%w+.5)/w,y=(((i/w)|0)+.5)/h
   const v=(y-f.y)/f.h
   // Arms and hands on an unshared silhouette may extend past the torso.
   // Keep the narrow crop in a crowd and preserve every hole in the mask.
   const solo=faces.length===1&&parts.length===1
   const span=solo?Math.min(3.85,.87+v*1.66):Math.min(1.63,.49+v*.87)
   if(v<.38||v>(solo?6:4.8)||Math.abs(x-f.x)>f.w*span)continue
   if(faces.some(g=>g!==f&&Math.abs(g.x-x)<Math.abs(f.x-x)+.012))continue
   mark(i)
  }
 }
 if(right<=left||base<=top)return {status:'search'}
 const x=(left+right+1)/(2*w),width=(right-left+1)/w/1.18
 return {status:'single',matched:true,partial:true,x,y:top/h,bottom:(base+1)/h,width,
  hipX:x,hipWidth:width,w,h,mask,scale:1,head:{x:f.x,y:f.y,w:f.w,h:f.h}}
}

// Compare an 11x11 sample from the actual video with the frame used by
// inference, at both the face and the sight. No persistent pixel cache.
export function stillVisible(before,after,face=false,strict=false){
 if(!before?.length||before.length!==after?.length)return false
 let change=0,center=0,lo=255,hi=0,afterMin=255,afterMax=0
 const middle=(before.length>>3)*4
 for(let i=0;i<before.length;i+=4){
  const d=(Math.abs(before[i]-after[i])+Math.abs(before[i+1]-after[i+1])+Math.abs(before[i+2]-after[i+2]))/3
  if(face){
   const v=(before[i]+before[i+1]+before[i+2])/3,u=(after[i]+after[i+1]+after[i+2])/3
   lo=Math.min(lo,v);hi=Math.max(hi,v);afterMin=Math.min(afterMin,u);afterMax=Math.max(afterMax,u)
  }
  change+=d
  if(i===middle)center=d
 }
 // A flat surface can have the average color of a face.
 if(face&&afterMax-afterMin<Math.max(12,(hi-lo)*.42))return false
 const limit=strict?17:face?34:32
 return change*4/before.length<limit&&(face||center<(strict?36:60))
}

// Estimate small translations only inside a freshly identified face.
// Compare to the original frame each time. Never accumulate motion,
// extend the observation's lifetime, or match an unknown person here.
export function faceShift(before,after){
 const size=41,half=10
 if(before?.length!==size*size*4||after?.length!==before.length)return null
 let min=255,max=0,best=Infinity,dx=0,dy=0
 const offsets=[]
 for(let y=-half;y<=half;y+=2)for(let x=-half;x<=half;x+=2){
  if(x*x+y*y>108)continue
  const k=4*((y+20)*size+x+20)
  min=Math.min(min,before[k+1]);max=Math.max(max,before[k+1])
  offsets.push(k)
 }
 if(max-min<22)return null
 const costs=[]
 for(let v=-9;v<=9;v++)for(let u=-9;u<=9;u++){
  const jump=(v*size+u)*4
  let e=0
  for(const k of offsets){
   const j=k+jump
   e+=Math.abs(before[k]-after[j])+Math.abs(before[k+1]-after[j+1])+Math.abs(before[k+2]-after[j+2])
   if(e>offsets.length*3*29)break
  }
  const score=e/(offsets.length*3)
  costs.push(u,v,score)
  if(score<best){best=score;dx=u;dy=v}
 }
 if(best>18||!dx&&!dy)return null
 for(let i=0;i<costs.length;i+=3){
  if(Math.max(Math.abs(dx-costs[i]),Math.abs(dy-costs[i+1]))>2&&costs[i+2]<best*1.18+2)return null
 }
 return {x:dx,y:dy}
}
