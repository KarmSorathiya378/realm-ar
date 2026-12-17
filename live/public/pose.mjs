// PoseNet MobileNet V1 0.50, stride 16. NHWC, SAME padding, 16-bit weights.
// The detector runs inside a dedicated worker. It has no identity model.
export function network(graph, bytes) {
 const data=new DataView(bytes), layers={}
 let ptr=0
 for(const def of graph.weightsManifest[0].weights){
  const [kind,name]=def.name.split('/').reverse()
  const {scale,min}=def.quantization
  const arr=new Float32Array(def.shape.reduce((a,b)=>a*b,1))
  for(let j=0;j<arr.length;j++,ptr+=2)arr[j]=min+scale*data.getUint16(ptr,true)
  const layer=layers[name]??={}
  if(kind.includes('bias'))layer.bias=arr
  else layer.weights=arr
 }
 if(ptr!==bytes.byteLength)throw Error('Incomplete model')
 const kernel=fastKernel()
 let address=4*1024*1024
 if(kernel)for(const l of Object.values(layers))for(const k of ['weights','bias']){
  const f=new Float32Array(kernel.m.buffer,address,l[k].length)
  f.set(l[k]);address+=f.byteLength;l[k]=f
 }
 const pools=[new Float32Array(0),new Float32Array(0)]
 function dense(x,y,n,ci,layer,linear=false){
  const {bias,weights}=layer,co=bias.length
  if(kernel&&!linear&&co%16===0&&x.buffer===kernel.m.buffer){
   kernel.f(x.byteOffset,y.byteOffset,weights.byteOffset,bias.byteOffset,n,ci*4,co*4)
   for(let j=0;j<n*co;j++)y[j]=Math.min(6,Math.max(0,y[j]))
   return
  }
  for(let p=0;p<n;p++){
   const start=p*co
   y.set(bias,start)
   for(let i=0;i<ci;i++){
    const v=x[p*ci+i]
    if(v===0)continue
    let k=i*co,j=start,stop=start+co
    for(;j+3<stop;j+=4,k+=4){
     y[j]+=v*weights[k];y[j+1]+=v*weights[k+1]
     y[j+2]+=v*weights[k+2];y[j+3]+=v*weights[k+3]
    }
    for(;j<stop;j++,k++)y[j]+=v*weights[k]
   }
   if(!linear)for(let j=start;j<start+co;j++)y[j]=Math.max(0,Math.min(6,y[j]))
  }
 }
 function spatial(x,y,w,h,c,step,layer,first=false){
  const {weights,bias}=layer, out=bias.length
  let o=0
  for(let row=0;row<h;row+=step)for(let col=0;col<w;col+=step){
   y.set(bias,o)
   for(let a=-1;a<=1;a++){
    if(row+a<0||row+a>=h)continue
    for(let b=-1;b<=1;b++){
     if(col+b<0||col+b>=w)continue
     let i=((row+a)*w+col+b)*c,k=((a+1)*3+b+1)*c
     if(first){
      k*=out
      for(let m=0;m<3;m++,i++)for(let j=0;j<out;j++)y[o+j]+=x[i]*weights[k++]
     }else for(let j=0;j<c;j++)y[o+j]+=x[i+j]*weights[k+j]
    }
   }
   for(let j=0;j<out;j++)y[o+j]=Math.min(6,Math.max(0,y[o+j]))
   o+=out
  }
 }
 return function predict(pixels,W,H){
  if((W-1)%16||(H-1)%16||pixels.length!==W*H*4)throw Error('Bad input')
  const limit=W*H*10
  if(pools[0].length<limit)for(let i=0;i<2;i++)pools[i]=kernel&&limit<=524288?new Float32Array(kernel.m.buffer,i*2097152,limit):new Float32Array(limit)
  const [a,b]=pools
  for(let i=0,j=0;i<pixels.length;i+=4){
   a[j++]=pixels[i]/127.5-1;a[j++]=pixels[i+1]/127.5-1;a[j++]=pixels[i+2]/127.5-1
  }
  spatial(a,b,W,H,3,2,layers.Conv2d_0,true)
  let w=(W+1)>>1,h=(H+1)>>1,c=16
  for(let i=1;i<=13;i++){
   const name='Conv2d_'+i
   const stride=i===2||i===4||i===6?2:1
   spatial(b,a,w,h,c,stride,layers[name+'_depthwise'])
   if(stride===2){w=(w+1)>>1;h=(h+1)>>1}
   const l=layers[name+'_pointwise']
   dense(a,b,w*h,c,l);c=l.bias.length
  }
  const heat=new Float32Array(w*h*17),offset=new Float32Array(w*h*34)
  dense(b,heat,w*h,c,layers.heatmap_2,true)
  dense(b,offset,w*h,c,layers.offset_2,true)
  return decode(heat,offset,w,h,W,H)
 }
}
function decode(heat,offset,w,h,W,H){
 const joints=[]
 for(let k=0;k<17;k++){
  const list=[]
  for(let i=0;i<w*h;i++){
   const v=heat[i*17+k]
   if(v< -2.2)continue
   const x=i%w,y=(i/w)|0
   let peak=true
   for(let u=Math.max(0,x-1);u<=Math.min(x+1,w-1);u++)
    for(let j=Math.max(0,y-1);j<=Math.min(y+1,h-1);j++)
     if(heat[(j*w+u)*17+k]>v)peak=false
   if(peak)list.push({x:(x*16+offset[i*34+17+k])/W,y:(y*16+offset[i*34+k])/H,s:1/(1+Math.exp(-v))})
  }
  joints.push(list.sort((a,b)=>b.s-a.s))
 }
 return joints
}

// Reject ambiguous scenes before combining left and right points from the heatmaps.
export function detect(j){
 const one=k=>j[k][0]
 for(const k of [0,1,2,5,6,11,12]){
  const p=one(k)
  if(p&&j[k].some(q=>q.s>.33&&Math.hypot(q.x-p.x,q.y-p.y)>.135))return {status:'multiple'}
 }
 const shoulder=[one(5),one(6)],hip=[one(11),one(12)]
 if(shoulder.some(p=>!p||p.s<.36))return {status:'search'}
 const [l,r]=shoulder, x=(l.x+r.x)/2,y=(l.y+r.y)/2
 const width=Math.abs(l.x-r.x)
 if(width>.6||Math.abs(l.y-r.y)>.16||width<.025)return {status:'search'}
 const hips=hip.filter(q=>q&&q.s>.22&&q.y>y+.055&&Math.abs(q.x-x)<Math.max(.095,width))
 const face=j.slice(0,5).some(a=>a[0]?.s>.45&&a[0].y<y&&Math.abs(a[0].x-x)<Math.max(.08,width))
 if(!hips.length&&!(face&&y>.32&&width>.095&&Math.min(l.s,r.s)>.62))return {status:'search'}
 const lower=hips.length?hips.reduce((s,p)=>s+p.y,0)/hips.length:y+width*2.35
 if(lower-y>.62||lower-y<.075||x<.015||x>.985)return {status:'search'}
 const breadth=Math.max(width,(lower-y)*.33)
 const hipX=hips.length===2?(hips[0].x+hips[1].x)/2:x
 const hipWidth=hips.length===2?Math.min(breadth*1.08,Math.max(.68*breadth,Math.abs(hips[0].x-hips[1].x))):.84*breadth
 // A paired wrist estimate is optional and used only for the other player's
 // brief muzzle effect. It never affects acquisition, aim or scoring.
 const a=one(9),b=one(10)
 let hands=null
 if(a?.s>.48&&b?.s>.48&&Math.abs(a.x-b.x)<breadth*.9&&
    Math.abs(a.y-b.y)<(lower-y)*.35&&Math.abs((a.x+b.x)/2-x)<breadth*.86){
  const cy=(a.y+b.y)/2
  if(cy>y-(lower-y)*.28&&cy<lower)hands={x:(a.x+b.x)/2,y:cy}
 }
 return {status:'single',x,y,width:breadth,hipX,hipWidth,bottom:Math.min(.995,lower),hands}
}

// Interpolate along the visible torso when a player leans sideways.
export function onTorso(p,x,y){
 if(y<p.y||y>p.bottom||p.bottom<=p.y)return false
 const f=(y-p.y)/(p.bottom-p.y)
 const center=p.x+(p.hipX-p.x)*f
 const width=p.width+(p.hipWidth-p.width)*f
 return Math.abs(x-center)<=width*.59
}
// Build a small self-contained WebAssembly SIMD matrix kernel, falling back to JS.
// Arguments: input, output, weights, bias, pixels, input stride, output stride (bytes).
function fastKernel(){
 try{
  const uint=n=>n<128?[n]:[128|(n&127),...uint(n>>>7)]
  const chunk=(kind,data)=>[kind,...uint(data.length),...data]
  const get=i=>[32,i],set=i=>[33,i],increment=(i,v)=>[...get(i),65,v,106,...set(i)]
  const sum=(i,j)=>[...get(i),...get(j),106]
  const load=offset=>[253,0,2,offset],store=offset=>[253,11,2,offset]
  const vectorLoop=body=>[65,0,...set(7),3,64,...[0,16,32,48].flatMap(body),
    ...increment(7,64-16),...increment(7,16),...get(7),...get(6),73,13,0,11]
  // locals: 7 output byte index, 8 source byte index, 9 weight pointer, 10 broadcast scalar
  const code=[2,3,127,1,123,3,64,
    ...vectorLoop(off=>[...sum(1,7),...sum(3,7),...load(off),...store(off)]),
    65,0,...set(8),...get(2),...set(9),3,64,
    ...sum(0,8),40,2,0,4,64,
    ...sum(0,8),42,2,0,253,19,...set(10),
    ...vectorLoop(off=>[...sum(1,7),...sum(1,7),...load(off),...sum(9,7),...load(off),
      ...get(10),253,230,1,253,228,1,...store(off)]),
    11,...sum(9,6),...set(9),...increment(8,4),...get(8),...get(5),73,13,0,11,
    ...sum(0,5),...set(0),...sum(1,6),...set(1),...increment(4,127),...get(4),13,0,11,11]
  const bytes=new Uint8Array([0,97,115,109,1,0,0,0,
    ...chunk(1,[1,96,7,127,127,127,127,127,127,127,0]),...chunk(3,[1,0]),
    ...chunk(5,[1,0,...uint(112)]),...chunk(7,[2,1,109,2,0,1,102,0,0]),
    ...chunk(10,[1,...uint(code.length),...code])])
  return new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
 }catch{return null}
}
