const fail=m=>{throw new Error(m)}
const code=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),i=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[i%31]).join('')
const capacity=4
const names=['Nova','Echo','Rift','Volt']
function init(p){
  Object.assign(p,{hp:100,score:0,ammo:16,reload:0,last:0,shield:0,next:0,respawn:0,shot:0,seq:0})
}
function join(r,b,t){
  if(r.start)fail('Round already started')
  if(r.players.length>=capacity)fail('Room full')
  const id=names.find(n=>!r.players.some(p=>p.id===n))
  let p={id,key:crypto.randomUUID(),seen:t,name:String(b.name||'').replace(/[^a-z0-9 _-]/gi,'').trim().slice(0,12)||id}
  init(p);r.players.push(p);return p
}
function update(r,b,t){
  let p=r.players.find(a=>a.key===b.key)
  if(!p && b.op!=='join')fail('Session expired')
  r.players=r.players.filter(a=>a===p || t-a.seen<30000)
  if(!p)p=join(r,b,t)
  if(b.op==='leave')r.players=r.players.filter(a=>a!==p)
  if(t-p.seen>450||b.op!=='poll')p.seen=t
  let host=r.players[0]===p
  if(r.start&&!r.done&&(t>=r.end||r.players.length<2))r.done=true
  if(b.op==='reset'&&host&&r.done){
    Object.assign(r,{start:0,end:0,done:false});r.players.forEach(init)
  }
  if(b.op==='start'&&host&&!r.start&&r.players.length>=2){
    r.start=t+3500;r.end=r.start+90000;r.players.forEach(init)
  }
  if(r.start&&t>=r.start&&!r.done){
    for(let a of r.players){
      if(a.reload&&t>=a.reload){a.reload=0;a.ammo=16}
      if(a.respawn&&t>=a.respawn){a.respawn=0;a.hp=100;a.shield=t+1200;a.ammo=16}
    }
    if(p.hp>0&&Number.isSafeInteger(b.seq)&&b.seq>p.seq){
      p.seq=b.seq
      if(b.op==='shield'&&t>=p.next){p.shield=t+2300;p.next=t+10000}
      if(b.op==='reload'&&!p.reload&&p.ammo<16)p.reload=t+1350
      if(b.op==='fire'&&t-p.last>=120&&!p.reload&&p.ammo){
        p.last=t;p.shot++;if(!--p.ammo)p.reload=t+1350
        let q=r.players.find(a=>a.id===b.target&&a!==p&&a.hp>0&&t>=a.shield)
        if(q){
          q.hp-=20
          if(!q.hp){
            p.score++
            if(r.mode==='royale'){
              if(r.players.filter(a=>a.hp).length<=1)r.done=true
            }else q.respawn=t+2800
          }
        }
      }
    }
  }
  return p
}
export async function match(db,b){
  let t=Date.now()
  if(b.op==='create'){
    const id=code(),r={players:[],mode:['tags','royale'].includes(b.mode)?b.mode:'duel',start:0,end:0,done:false}
    let p=join(r,b,t)
    await db.prepare('DELETE FROM rooms WHERE expiry < ?').bind(t).run()
    await db.prepare('INSERT INTO rooms VALUES (?,0,?,?)').bind(id,JSON.stringify(r),t+3600000).run()
    return view(id,r,p,t)
  }
  if(!/^[A-Z2-9]{6}$/.test(b.code))fail('Enter a valid room code')
  for(let i=0;i<8;i++){
    const row=await db.prepare('SELECT data,rev FROM rooms WHERE code=? AND expiry>?').bind(b.code,t).first()
    if(!row)fail('Room not found or expired')
    const r=JSON.parse(row.data)
    t=Date.now()
    const p=update(r,b,t),data=JSON.stringify(r)
    if(data===row.data||(await db.prepare('UPDATE rooms SET data=?,rev=rev+1 WHERE code=? AND rev=?').bind(data,b.code,row.rev).run()).meta.changes)
      return view(b.code,r,p,t)
  }
  fail('Busy, try again')
}
function view(code,r,p,t){
  return {...r,code,t,me:p.id,key:p.key,players:r.players.map(({key,seen,...a})=>a)}
}
export function handler(html,assets){
  return {async fetch(req,env){
    const path=new URL(req.url).pathname
    if(path==='/api'){
      if(req.method!=='POST'||req.headers.get('content-type')!=='application/json'||Number(req.headers.get('content-length'))>1024)return new Response(null,{status:400})
      try{return Response.json(await match(env.DB,await req.json()),{headers:{'Cache-Control':'no-store'}})}
      catch(e){return Response.json({error:/^(Room |Round |Session |Enter |Busy)/.test(e.message)?e.message:'Arena unavailable'},{status:400})}
    }
    if(Object.hasOwn(assets,path)){
      const [mime,data]=assets[path]
      return new Response(Uint8Array.from(atob(data),c=>c.charCodeAt(0)),{headers:{'Content-Type':mime,'Cache-Control':'public,max-age=3600'}})
    }
    return new Response(html,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-cache','Permissions-Policy':'camera=(self), gyroscope=(self), accelerometer=(self)'}})
  }}
}
