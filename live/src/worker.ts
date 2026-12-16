import type { Env } from './env'
export {Room} from './room'
export default {
  async fetch(req:Request,env:Env) {
    const room=new URL(req.url).pathname.match(/^\/ws\/([A-Z2-9]{6})$/)
    if(!room)return env.ASSETS.fetch(req)
    if(req.headers.get('Upgrade')!=='websocket')return new Response(null,{status:426})
    return env.ROOMS.get(env.ROOMS.idFromName(room[1]!)).fetch(req)
  }
}
