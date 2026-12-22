import aruco from 'js-aruco2'
import {badgeDictionary,badgeIds,onBadge,stationId} from './badge.js'

const detector=new aruco.AR.Detector({dictionaryName:badgeDictionary,maxHammingDistance:1})

export function detectBadge({rgba,w,h,reference,badgeTarget,station}){
 const seats=badgeTarget?[badgeTarget]:Object.keys(reference||{})
 const markers=detector.detect({data:rgba,width:w,height:h})
 if(station){
  const supplies=markers.filter(marker=>marker.id===stationId)
  if(supplies.length!==1)return {status:supplies.length?'multiple':'search'}
  const corners=supplies[0].corners.map(p=>({x:p.x/w,y:p.y/h}))
  if(corners.some((p,i)=>{
   const q=corners[(i+1)%4]
   return Math.hypot((p.x-q.x)*w,(p.y-q.y)*h)<27
  }))return {status:'search'}
  const mid=k=>corners.reduce((a,p)=>a+p[k]/4,0)
  return {station:true,corners,x:mid('x'),y:mid('y')}
 }
 const candidates=[]
 for(const seat of seats){
  if(!Object.hasOwn(badgeIds,seat))continue
  const matches=markers.filter(marker=>marker.id===badgeIds[seat])
  // If this badge is visible on two objects, do not credit either.
  if(matches.length>1)return {status:'multiple'}
  if(!matches.length)continue
  const corners=matches[0].corners.map(({x,y})=>({x:x/w,y:y/h}))
  const left=Math.min(...corners.map(c=>c.x)),right=Math.max(...corners.map(c=>c.x))
  const top=Math.min(...corners.map(c=>c.y)),bottom=Math.max(...corners.map(c=>c.y))
  if((right-left)*w<27||(bottom-top)*h<27)continue
  const x=(left+right)/2,y=(top+bottom)/2
  const width=right-left,height=bottom-top
  const near=onBadge(corners,.5,.5)?0:Math.hypot(x-.5,(y-.5)*h/w)
  candidates.push({status:'single',matched:true,target:seat,corners,x,y:top,bottom,width:width/1.18,
   hipX:x,hipWidth:width/1.18,head:{x,y,w:width,h:height},near})
 }
 const match=candidates.sort((a,b)=>a.near-b.near)[0]
 if(!match)return {status:'search'}
 if(badgeTarget&&Math.hypot(match.head.x-.5,(match.head.y-.5)*h/w)>.15)return {status:'center'}
 return {...match,others:candidates.slice(1)}
}

if(typeof self!=='undefined'){
 self.onmessage=({data})=>{
  try{self.postMessage({seq:data.seq,pose:detectBadge(data)})}
  catch{self.postMessage({error:true})}
 }
 self.postMessage({ready:true})
}
