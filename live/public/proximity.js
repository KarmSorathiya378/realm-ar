// Round on the phone. Cartesian grid avoids special cases at the date line.
// A grid cell still discloses approximate location to the room service.
const grid=8,radius=6371000,deg=Math.PI/180
export const lifetime=8000
export function cellFor(position,t){
 const {latitude:lat,longitude:lon,accuracy}=position.coords
 const age=Math.ceil(t-position.timestamp)
 if(![lat,lon,accuracy,age].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lon)>180||
    age<0||age>=lifetime||accuracy<=0||accuracy>18)return null
 const xy=Math.cos(lat*deg)*radius/grid
 return {cell:[Math.round(xy*Math.cos(lon*deg)),Math.round(xy*Math.sin(lon*deg)),Math.round(Math.sin(lat*deg)*radius/grid)],
  error:Math.ceil(accuracy),age}
}
export function validCell(a){
 return Array.isArray(a.cell)&&a.cell.length===3&&a.cell.every(Number.isSafeInteger)&&
  Math.abs(Math.hypot(...a.cell)*grid-radius)<=7&&
  Number.isInteger(a.error)&&a.error>=1&&a.error<=18&&Number.isInteger(a.age)&&a.age>=0&&a.age<lifetime
}
export function separated(a,b,t){
 if(!a||!b)return false
 const ages=[t-a.at,t-b.at]
 if(!ages.every(v=>v>=0&&v<lifetime))return false
 const gap=grid*Math.hypot(...a.cell.map((x,i)=>x-b.cell[i]))
 // Include uncertainty for BOTH readings, cell diagonals and motion since capture.
 return gap>45+a.error+b.error+Math.sqrt(3)*grid+.005*(ages[0]+ages[1])
}

export function locationWatch(publish,report,geo=globalThis.navigator?.geolocation,now=Date.now){
 let id=null,version=0,sent=false,last=-Infinity,unavailable=false
 function forget(){
  if(sent)publish(null)
  sent=false;last=-Infinity
 }
 function stop(){
  version++
  if(id!==null)geo.clearWatch(id)
  id=null;forget()
 }
 function start(){
  if(id!==null||unavailable)return
  const token=++version
  function error(err){
   if(token!==version)return
   forget()
   if(err.code===1){unavailable=true;stop();report('Location blocked · camera only')}
   else report('Weak location · camera only')
  }
  if(!geo){error({code:1});return}
  try{
   id=geo.watchPosition(position=>{
    if(token!==version)return
    const t=now(),sample=cellFor(position,t)
    if(!sample){forget();report('Weak location · camera only');return}
    if(t-last<1000)return
    last=t;sent=true;publish(sample);report('Outdoor check active')
   },error,{enableHighAccuracy:true,maximumAge:1500,timeout:10000})
  }catch{error({code:1})}
 }
 return {start,stop,reset(){stop();unavailable=false}}
}
