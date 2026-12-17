import {network,detect} from './pose.mjs'
async function init(){
 const [graph,weights]=await Promise.all([fetch('/posenet.json'),fetch('/posenet.bin')])
 if(!graph.ok||!weights.ok)throw Error('Camera model unavailable')
 const predict=network(await graph.json(),await weights.arrayBuffer())
 self.onmessage=({data:{rgba,w,h,seq}})=>{
  try{postMessage({seq,pose:detect(predict(rgba,w,h))})}
  catch{postMessage({error:true})}
 }
 postMessage({ready:true})
}
init().catch(()=>postMessage({error:true}))
