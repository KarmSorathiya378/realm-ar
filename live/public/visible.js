// A partial person may lack hips or one or both shoulders. Use only
// observed regions. Do not extrapolate an invisible torso into cover.
function region(left,top,right,bottom,extra={}){
 const x=(left+right)/2,width=(right-left)/1.18
 return {status:'single',partial:true,x,y:top,width,hipX:x,hipWidth:width,bottom,hands:null,...extra}
}

export function partial(j){
 const point=i=>j[i].find(p=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1&&p.s>.22)
 const head=[0,1,2,3,4].map(point).filter(Boolean)
 const shoulders=[point(5),point(6)].filter(p=>p?.s>.42)
 if(head.length>=3){
  const xs=head.map(p=>p.x),ys=head.map(p=>p.y)
  const x=(Math.min(...xs)+Math.max(...xs))/2
  const y=(Math.min(...ys)+Math.max(...ys))/2
  const radius=Math.max(.019,(Math.max(...xs)-Math.min(...xs))*.85)
  if(radius<.16&&Math.max(...ys)-Math.min(...ys)<radius*2.9){
   const near=shoulders.filter(p=>Math.abs(p.x-x)<radius*3.3&&p.y>y&&p.y-y<radius*5)
   const strong=head.some(p=>p.s>.38)&&head.filter(p=>p.s>.26).length>=2
   if(near.length||strong){
    const left=Math.min(x-radius,...near.map(p=>p.x)),right=Math.max(x+radius,...near.map(p=>p.x))
    const bottom=Math.max(y+radius*1.8,...near.map(p=>p.y+radius*.55))
    return region(Math.max(0,left),Math.max(0,y-radius*1.8),Math.min(1,right),Math.min(1,bottom))
   }
  }
 }
 if(shoulders.length===2){
  const [l,r]=shoulders,span=Math.abs(l.x-r.x),y=(l.y+r.y)/2
  const supported=[point(7),point(8)].some(p=>p&&p.s>.38&&Math.abs(p.x-(l.x+r.x)/2)<span*1.3&&Math.abs(p.y-y)<span*2)
  if(supported&&span>.04&&span<.45&&Math.abs(l.y-r.y)<span*.8){
   return region(Math.min(l.x,r.x),Math.max(0,y-span*.27),Math.max(l.x,r.x),Math.min(1,y+span*.41))
  }
 }
 // Require a chain of neighboring landmarks, never a single floating joint.
 for(const ids of [[5,7,9],[6,8,10],[11,13,15],[12,14,16],[5,11,13],[6,12,14]]){
  const points=ids.map(point)
  if(points.some(p=>!p||p.s<.38)||!points.some(p=>p.s>.63))continue
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
  const extent=Math.max((Math.max(...xs)-Math.min(...xs))*1.6,Math.max(...ys)-Math.min(...ys))
  if(extent<.07||extent>.72)continue
  const radius=Math.max(.024,extent*.15)
  return region(Math.max(0,Math.min(...xs)-radius/1.6),Math.max(0,Math.min(...ys)-radius),
   Math.min(1,Math.max(...xs)+radius/1.6),Math.min(1,Math.max(...ys)+radius),{points,radius})
 }
 return {status:'search'}
}

// Keep separate foreground islands available for matching before picking a player.
export function components(prob,w,h,peek=false){
 const size=w*h
 if(!w||!h||size!==prob.length)return []
 const pixels=new Uint8Array(size),queue=new Int32Array(size)
 for(let i=0;i<size;i++)pixels[i]=prob[i]>.78?1:0
 const regions=[]
 for(let start=0;start<size;start++){
  if(pixels[start]!==1)continue
  let count=0,solid=0,left=w,right=0,top=h,base=0
  function push(i){
   if(pixels[i]===1){queue[count++]=i;pixels[i]=2}
  }
  push(start)
  for(let k=0;k<count;k++){
   const i=queue[k],x=i%w,y=(i/w)|0
   if(prob[i]>.94)solid++
   if(x<left)left=x
   if(x>right)right=x
   if(y<top)top=y
   if(y>base)base=y
   if(x)push(i-1)
   if(x<w-1)push(i+1)
   if(y)push(i-w)
   if(y<h-1)push(i+w)
  }
  if(count<size*(peek ? .0015 : .003)||solid<count*(peek ? .32 : .45)||right-left<(peek?3:4)||base-top<5)continue
  if(count>size*.84)return []
  regions.push({left,right,top,base,count,indices:queue.slice(0,count)})
 }
 return regions.sort((a,b)=>b.count-a.count)
}

export function silhouette(prob,w,h,scale=1){
 const margin=(1-scale)/2,size=w*h
 const regions=components(prob,w,h)
 if(!regions.length)return {status:'search'}
 const [main,...rest]=regions
 let {left,top,right,base}=main
 const mask=new Uint8Array(size)
 for(const index of main.indices)mask[index]=1
 // A phone, an arm or an occlusion can split one silhouette. Reunite
 // nearby pieces without filling the empty pixels between them. Compare
 // against the main piece so a chain of specks cannot bridge two people.
 for(const piece of rest){
  const dx=Math.max(main.left-piece.right,piece.left-main.right,0)/w
  const dy=Math.max(main.top-piece.base,piece.top-main.base,0)/h
  const small=piece.count<main.count*.32
  const stacked=dx===0&&dy<.052
  if(!stacked&&!(small&&Math.hypot(dx,dy)<.046)){
   if(piece.count<main.count*.07&&piece.base-piece.top<h*.11)continue
   return {status:'multiple'}
  }
  for(const index of piece.indices)mask[index]=1
  left=Math.min(left,piece.left);right=Math.max(right,piece.right)
  top=Math.min(top,piece.top);base=Math.max(base,piece.base)
 }
 return region(margin+left/w*scale,margin+top/h*scale,
  margin+(right+1)/w*scale,margin+(base+1)/h*scale,{mask,w,h,scale})
}

export function onPart(p,x,y){
 if(p.mask){
  const u=(x-(p.move?.x||0)-.5)/p.scale+.5,v=(y-(p.move?.y||0)-.5)/(p.scaleY??p.scale)+.5
  return u>=0&&v>=0&&u<1&&v<1&&!!p.mask[Math.floor(v*p.h)*p.w+Math.floor(u*p.w)]
 }
 if(p.points){
  return p.points.slice(1).some((b,i)=>{
   const a=p.points[i],dx=(b.x-a.x)*1.6,dy=b.y-a.y,px=(x-a.x)*1.6,py=y-a.y
   const f=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1)))
   return Math.hypot(px-f*dx,py-f*dy)<=p.radius
  })
 }
 return y>=p.y&&y<=p.bottom&&Math.abs(x-p.x)<=p.width*.59
}
