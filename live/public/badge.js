import {seats} from './rules.js'

export const badgeDictionary='ARUCO_MIP_36h12'
export const badgeIds=Object.fromEntries(seats.map((seat,index)=>[seat,[13,39,73,107,149,191][index]]))
export const badgeMaxAge=180
export const stationId=217,stationAge=300

export function onBadge(corners,x,y){
 // The detector returns ordered corners. Stay within the printed quad,
 // including on a tilted badge with empty space inside its bounding box.
 const crosses=corners.map((a,i)=>{
  const b=corners[(i+1)%4]
  return (b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x)
 })
 return crosses.every(n=>n>0)||crosses.every(n=>n<0)
}
