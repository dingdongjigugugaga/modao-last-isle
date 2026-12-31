// Each browser talks to one host over ordered WebRTC data channels.
export const codePattern=/^[A-HJ-NP-Z2-9]{8}$/
const validId=k=>typeof k==='string'&&/^[a-zA-Z0-9_:/.-]{1,92}$/.test(k)&&!['__proto__','constructor','prototype'].includes(k)
const loot=/^south100\/[01]\/(dose|cut|meal|coat)$/
const bounded=(v,n)=>Number.isFinite(v)&&Math.abs(v)<n
const nameOf=s=>String(s??'').replace(/[^\p{L}\p{N}_-]/gu,'').slice(0,10)||'幸存者'
const validPose=p=>p&&['walk','home','ground','fly','view'].includes(p.m)&&bounded(p.x,1e5)&&bounded(p.y,1e5)&&bounded(p.z,1e4)&&bounded(p.a,1e5)
const validActor=r=>Array.isArray(r)&&r.length===7&&validId(r[0])&&r.slice(1).every(x=>bounded(x,2500))&&r[4]>=0&&r[4]<=10&&r[6]>=0
const send=(c,p)=>{if(c?.open&&(!['frame','world'].includes(p.t)||c.dataChannel?.bufferedAmount<131072))c.send(p)}
export function invite(){
 const abc='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
 return Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>abc[n%32]).join('')
}
export function room102({code,host,name,place,local,onReady,onError,onRoster}){
 const endpoint='lastisle-v102-'+code.toLowerCase()
 if(!codePattern.test(code))throw Error('invalid room')
 const peer=new Peer(host?endpoint:'traveler-'+invite()+'-'+invite(),local?
  {host:location.hostname,port:+location.port,path:'/signal',secure:false,config:{iceServers:[]}}:{})
 let id=host?'1':'',serial=1,joined=false,closed=false,up=null,clockBase=place==='south'?3040:0,stamp=performance.now()
 const links=new Map(),players=new Map(),fresh=new Map(),taken=new Map(),kills=new Set(),wounds=new Map()
 const room={code,host,name:nameOf(name),place,players,taken,kills,wounds,actors:new Map(),get id(){return id},
  time:()=>clockBase+(performance.now()-stamp)*.001,
  update(p){if(!joined||closed)return; if(host)read(id,p);else send(up,{t:'frame',p})},
  claim(k){event('take',k)},damage(k,h){event('damage',k,h)},close, get closed(){return closed}}
 const timer=setTimeout(()=>fail('联机超时，请核对房间号和网络。'),24000)
 let loop,lastWorld=performance.now()
 const heart=setInterval(()=>{
  if(closed||!joined)return
  const now=performance.now()
  if(host){
   for(const c of links.values())if(now-c.lastSeen>15000){c.release();c.close()}
  }else{
   if(now-lastWorld>15000)return fail('与房主失去连接，请返回大厅重新加入。')
   send(up,{t:'alive'})
  }
 },1500)
 function close(){
  if(closed)return
  closed=true;clearTimeout(timer);clearInterval(loop);clearInterval(heart)
  window.removeEventListener('pagehide',close)
  if(host){for(const c of links.values())send(c,{t:'end'})}
  else send(up,{t:'leave'})
  peer.destroy()
 }
 window.addEventListener('pagehide',close,{once:true})
 function fail(msg){if(closed)return;close();onError(msg)}
 function ready(){if(joined)return;clearTimeout(timer);joined=true;onReady(room)}
 function roster(){onRoster(Array.from(players,([id,p])=>[id,p.name]))}
 function read(slot,p){
  if(!validPose(p)||!players.has(slot))return
  const actorList=p.m==='ground'&&Array.isArray(p.r)?p.r.slice(0,24).filter(validActor):[]
  fresh.set(slot,{time:performance.now(),list:actorList})
  players.set(slot,{name:players.get(slot).name,m:p.m,x:p.x,y:p.y,z:p.z,a:p.a,city:Number.isInteger(p.city)?p.city:-1,fly:!!p.fly})
 }
 function event(kind,k,h){
  if(closed||!joined)return
  if(host)apply(id,kind,k,h)
  else send(up,{t:'event',kind,k,h})
 }
 function apply(slot,kind,k,h){
  if(!validId(k)||!players.has(slot))return
  if(kind==='take'&&loot.test(k)&&!taken.has(k)){
   const p=players.get(slot)
   const [,city,kind]=k.split('/')
   if(p.m!=='ground'||p.city!==Number(city))return
   const [u,v,w]=city==='1'?[-17600,9700,-753]:[-9100,-7800,-778]
   const [x,y]=({dose:[39,-396.2],cut:[47.85,-395.5],meal:[15,-388],coat:[78,-390]})[kind]
   if(Math.abs(p.z-w-1.62)>.8||Math.hypot(p.x-u-x,p.y-v-y)>5.5)return
   if(k.endsWith('/cut')&&taken.has(k.replace('/cut','/dose')))return
   taken.set(k,slot)
  }
  if(kind==='damage'&&Number.isInteger(h)&&h>=0&&h<=3&&!k.startsWith('echo93:')&&(wounds.has(k)||wounds.size<2048)){
   wounds.set(k,Math.min(wounds.get(k)??3,h))
   if(h===0)kills.add(k)
  }
 }
 function pulse(){
  if(closed)return
  const now=performance.now(),actors=new Map()
  for(const [slot,row] of fresh){
   if(now-row.time>1500)continue
   const player=players.get(slot)
   for(const r of row.list){
    const k=player.city+'|'+r[0],old=actors.get(k)
    // Keep authority with the nearest active player, with hysteresis at equal distance.
    const score=r[6]-(room.actors.get(k)?.owner===slot?2:0)
    if(!old||score<old.score)actors.set(k,{owner:slot,r,score})
   }
  }
  room.actors=actors
  const packet={t:'world',time:room.time(),people:[...players],loot:[...taken],hits:[...wounds],actors:[...actors]}
  for(const c of links.values())send(c,packet)
 }
 function receive(p){
  if(!p||p.t!=='world'||!bounded(p.time,1e9)||!Array.isArray(p.people)||!Array.isArray(p.loot)||!Array.isArray(p.hits)||!Array.isArray(p.actors))return
  clockBase=p.time;stamp=performance.now()
  const old=Array.from(players.keys()).join()
  players.clear()
  for(const pair of p.people.slice(0,4)){
   if(!Array.isArray(pair))continue
   const [i,s]=pair
   if(!/^\d{1,6}$/.test(i)||!s)continue
   players.set(i,{...(validPose(s)?{m:s.m,x:s.x,y:s.y,z:s.z,a:s.a,city:Number.isInteger(s.city)?s.city:-1,fly:!!s.fly}:{}),name:nameOf(s.name)})
  }
  for(const pair of p.loot.slice(0,8))if(Array.isArray(pair)&&loot.test(pair[0]))taken.set(pair[0],pair[1])
  for(const pair of p.hits.slice(0,2048))if(Array.isArray(pair)&&validId(pair[0])&&Number.isInteger(pair[1])&&pair[1]>=0&&pair[1]<=3){
   wounds.set(pair[0],pair[1]);if(!pair[1])kills.add(pair[0])
  }
  room.actors=new Map(p.actors.slice(0,96).filter(pair=>Array.isArray(pair)&&typeof pair[0]==='string'&&validActor(pair[1]?.r)))
  if(old!==Array.from(players.keys()).join())roster()
 }
 peer.on('error',e=>{
  if(joined&&host&&['peer-unavailable','webrtc','negotiation-failed'].includes(e.type))return
  fail(({ 'peer-unavailable':'没找到房间，请检查房间号，确认房主还在线。','unavailable-id':'房间号已有人使用，请重新创建。','network':'无法连接联机服务，请检查网络。'})[e.type]||'连接中断，请重新进入房间。')
 })
 peer.on('disconnected',()=>{if(!closed&&!peer.destroyed)peer.reconnect()})
 peer.on('connection',c=>{
  if(!host){c.close();return}
  let slot
  c.on('open',()=>{
   if(links.size>=3){c.send({t:'full'});setTimeout(()=>c.close(),350);return}
   c.lastSeen=performance.now()
   slot=String(++serial);links.set(slot,c);players.set(slot,{name:nameOf(c.metadata?.name)})
   c.send({t:'hello',id:slot,place:room.place,time:room.time()});pulse();roster()
  })
  c.on('data',p=>{
   if(!slot||!p)return
   c.lastSeen=performance.now()
   if(p.t==='leave'){leave();c.close();return}
   if(p.t==='frame')read(slot,p.p)
   if(p.t==='event')apply(slot,p.kind,p.k,p.h)
  })
  const leave=c.release=()=>{if(slot){links.delete(slot);fresh.delete(slot);players.delete(slot);slot=null;roster()}}
  c.on('close',leave);c.on('error',leave)
 })
 peer.on('open',()=>{
  if(joined)return
  if(host){
   players.set(id,{name:room.name});stamp=performance.now();loop=setInterval(pulse,100);roster();ready()
  }else{
   up=peer.connect(endpoint,{reliable:true,serialization:'json',metadata:{name:room.name}})
   up.on('data',p=>{
    lastWorld=performance.now()
    if(p?.t==='end')return fail('房主已离开，多人世界已关闭。')
    if(p?.t==='full')return fail('房间已满，最多四人。')
    if(p?.t==='hello'&&!joined&&bounded(p.time,1e9)&&/^\d{1,6}$/.test(p.id)){
     id=p.id;room.place=p.place==='south'?'south':'ark';clockBase=p.time;stamp=performance.now();ready()
    }
    if(joined)receive(p)
   })
   up.on('error',()=>fail('与房主连接失败。'))
   up.on('close',()=>fail('房主已离开或连接中断，多人世界已关闭。'))
  }
 })
 return room
}
