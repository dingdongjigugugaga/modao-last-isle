import {room102,invite,codePattern} from './room.mjs'
const $=s=>document.getElementById(s)
let room=null,frame,roster=[],busy=false
const local=new URL(location.href).searchParams.get('lan')==='1'&&location.protocol==='http:'
if(local)$('network').textContent='末岛　/　局域网联机'
function show(id){for(const s of ['start','setup','wait'])$(s).hidden=id!==s}
function status(title,note){
 show('wait');$('status').textContent=title;$('help').textContent=note
}
function fail(msg){
 room?.close();frame?.remove();$('session').hidden=true;$('ticket').hidden=true
 $('bar').hidden=true;document.querySelector('main').hidden=false
 status('连接已结束',msg)
}
function launch(link){
 window.session102=link
 status('准备进入','加载中，请保持页面打开。')
 if(link){
  $('ticket').hidden=false;$('room').textContent=link.code
  $('tag').textContent='房间 '+link.code+' · 复制'
 }
 $('bar').hidden=false
 frame=document.createElement('iframe');frame.style.visibility='hidden'
 frame.src='./game.html';frame.title='末岛游戏'
 document.body.append(frame)
}
function connect(host){
 if(busy)return
 const code=host?invite():$('code').value.trim().toUpperCase()
 if(!codePattern.test(code)){$('code').setCustomValidity('请输入队友分享的 8 位房间号。');$('code').reportValidity();return}
 busy=true
 status(host?'正在创建房间':'正在寻找队友',local?'连接本地信令服务':'正在建立点对点连接…')
 try{
  room=room102({code,host,local,name:$('name').value.trim()||(host?'领航员':'探路者'),place:$('place').value,
   onReady:launch,onError:fail,onRoster:list=>{roster=list;$('people').textContent='在队 '+list.length+'/4　'+list.map(a=>a[1]).join(' · ')}})
 }catch{fail('当前网络未能启动联机，请在最新版 Edge 或 Chrome 中重试。')}
}
window.game102={
 progress(n){$('bar').value=n;$('help').textContent=n>=100?'正在装载三维场景…':'加载游戏资源　'+n+'%'},
 ready(){if(!frame?.isConnected)return;document.querySelector('main').hidden=true;frame.style.visibility='visible';$('session').hidden=false;$('tag').hidden=$('squad').hidden=!room;$('share').hidden=!room||local;frame.contentWindow.focus()},
 fail
}
$('solo').onclick=()=>launch(null)
$('multi').onclick=()=>{show('setup');$('name').focus()}
$('code').oninput=()=>$('code').setCustomValidity('')
$('code').onkeydown=e=>{if(e.key==='Enter')connect(false)}
$('back').onclick=()=>show('start')
$('create').onclick=()=>connect(true)
$('join').onclick=()=>connect(false)
function returnLobby(){history.replaceState(null,'',location.pathname+location.search);location.reload()}
$('cancel').onclick=returnLobby
$('exit').onclick=()=>{if(!room||confirm(room.host?'离开将关闭整个房间，确认离开？':'确定离开小队？'))returnLobby();else frame.contentWindow.focus()}
async function copy(){
 try{await navigator.clipboard.writeText(room.code);const label=$('tag').textContent;$('tag').textContent='已复制 '+room.code;$('copy').querySelector('span').textContent='已复制'
 setTimeout(()=>{$('tag').textContent=label;$('copy').querySelector('span').textContent='复制房间号'},1700)}
 catch{prompt('房间号',room.code)}
 frame?.contentWindow.focus()
}
$('copy').onclick=$('tag').onclick=copy
$('share').onclick=async()=>{
 const link=new URL(location.href)
 link.hash='join='+room.code
 try{await navigator.clipboard.writeText(link.href);$('share').textContent='已复制邀请链接';setTimeout(()=>$('share').textContent='邀请',2000)}
 catch{prompt('邀请链接',link.href)}
 frame.contentWindow.focus()
}
const requested=new URLSearchParams(location.hash.slice(1)).get('join')
if(codePattern.test(requested)){
 show('setup');$('code').value=requested
 $('network').textContent='收到组队邀请　/　输入呼号后加入房间'
 $('name').focus()
}
function position(me,p){
 if(!p.m)return '加载中'
 const regions=['港湾高城','槐安里','杉林场','白脊山']
 const label=({walk:'方舟',home:'七号楼',view:'自由镜头',fly:'航行中',ground:regions[p.city]||'野外'})[p.m]
 if(!me||!me.m||p===me||me.m!==p.m)return label
 const x=p.x-me.x,y=p.y-me.y,z=p.z-me.z,d=Math.hypot(x,y,z)
 const bearing=['前','右前','右','右后','后','左后','左','左前'][(Math.round((Math.atan2(x,y)-me.a)*4/Math.PI)%8+8)%8]
 if(d<1)return '已会合'
 return d>2000?label+' · '+(d/1000).toFixed(1)+' km':bearing+' '+Math.round(d)+' m'+(Math.abs(z)>3?' · '+(z>0?'上方':'下方'):'')
}
function drawRoster(){
 if(!room||$('roster').hidden)return
 const me=room.players.get(room.id)
 $('roster').replaceChildren()
 for(const [id,p] of room.players){
  const row=document.createElement('div'),dist=document.createElement('span')
  row.textContent=(id==='1'?'★ ':'')+p.name+(id===room.id?' · 我':'')
  dist.textContent=position(me,p);row.append(dist);$('roster').append(row)
 }
}
$('squad').onclick=()=>{
 $('roster').hidden=!$('roster').hidden
 drawRoster();frame.contentWindow.focus()
}
setInterval(drawRoster,300)
window.addEventListener('pagehide',()=>room?.close())
