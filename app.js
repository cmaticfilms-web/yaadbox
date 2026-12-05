const $=s=>document.querySelector(s),H={'X-Yaad':'1','Content-Type':'application/json'};
const api=async(u,o={})=>{const r=await fetch(u,{credentials:'same-origin',...o,headers:{...H,...(o.headers||{})}});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Something went wrong');return j};
const fmt=b=>b>=1e9?(b/1e9).toFixed(1)+' GB':b>=1e6?(b/1e6).toFixed(0)+' MB':Math.max(1,Math.round(b/1e3))+' KB';
let S,tab='all',items=[],cur=null,place='',sq='',timer,seq=0;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function boot(){S=await api('/api/state');S.user?await shell():auth()}
function auth(){const su=S.setup;$('#root').innerHTML=`<div class="lg"><div class="wm">Yaad<b>Box</b></div>
<small>${su?'Welcome. Create the owner account for your server.':'Sign in to your memories.'}</small>
<input id="n" placeholder="Name" autocomplete="username"><input id="p" type="password" placeholder="${su?'Password (10+ characters)':'Password'}" autocomplete="${su?'new-password':'current-password'}">
<div class="er" id="e"></div><button class="bt" id="go">${su?'Create account':'Sign in'}</button></div>`;
const go=async()=>{try{await api(su?'/api/setup':'/api/login',{method:'POST',body:JSON.stringify({name:$('#n').value,password:$('#p').value})});boot()}catch(e){$('#e').textContent=e.message}};
$('#go').onclick=go;$('#p').addEventListener('keydown',e=>{if(e.key==='Enter')go()})}
const TABS=[['all','Library'],['vid','Videos'],['fav','Favourites'],['places','Places']];
async function shell(){$('#root').innerHTML=`<div class="app"><aside><div class="wm">Yaad<b>Box</b></div>
${TABS.map(t=>`<button class="nv" data-t="${t[0]}">${t[1]}</button>`).join('')}
<div class="sp"><b>Storage</b><div class="bar"><i id="sb"></i></div><small id="st"></small>
<input type="range" id="q" min="1" aria-label="Allocated storage in GB"><small id="qt"></small><div class="er" id="qe"></div>
<button class="bt g" id="lo" style="margin-top:10px;width:100%">Sign out</button></div></aside>
<main><div class="tb"><h1 id="ti"></h1><input class="sr" id="sq" type="search" placeholder="Search: Tokyo 2024, videos, june" aria-label="Search your library"><button class="bt" id="ub2">Upload</button><input id="fi" type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif,.heic,.heif,video/mp4,video/quicktime,video/webm,video/x-matroska" hidden></div><div id="vw"></div></main></div>`;
document.querySelectorAll('.nv').forEach(b=>b.onclick=()=>{tab=b.dataset.t;place='';load()});
$('#sq').oninput=e=>{sq=e.target.value;clearTimeout(timer);timer=setTimeout(()=>{if(tab==='places'&&sq.trim())tab='all';load()},250)};
$('#ub2').onclick=()=>$('#fi').click();$('#fi').onchange=e=>{upload([...e.target.files]);e.target.value=''};
$('#lo').onclick=async()=>{await api('/api/logout',{method:'POST'});boot()};
$('#q').onchange=async e=>{try{S=await api('/api/quota',{method:'POST',body:JSON.stringify({gb:+e.target.value})});$('#qe').textContent=''}catch(x){$('#qe').textContent=x.message}meter()};
$('#q').oninput=e=>$('#qt').textContent='Allocation: '+e.target.value+' GB';
load()}
function meter(){const gb=Math.round(S.quota/1e9);$('#sb').style.width=Math.min(100,S.used/S.quota*100)+'%';$('#st').textContent=fmt(S.used)+' of '+gb+' GB used';
const q=$('#q');q.max=Math.max(10,gb,Math.floor((S.used+S.free)/1e9));q.value=gb;$('#qt').textContent='Allocation: '+gb+' GB · drive has '+fmt(S.free)+' free'}
async function load(){document.querySelectorAll('.nv').forEach(b=>b.classList.toggle('on',b.dataset.t===tab));
$('#ti').textContent=TABS.find(t=>t[0]===tab)[1];const my=++seq;S=await api('/api/state');meter();
if(tab==='places'){const p=await api('/api/places');if(my===seq)places(p);return}
const r=await api('/api/media?kind='+tab+'&q='+encodeURIComponent(sq)+'&place='+encodeURIComponent(place));if(my===seq){items=r;render()}}
function places(p){$('#vw').innerHTML=p.length?'<div class="cl">'+p.map(x=>`<button class="pc" data-p="${esc(x.place)}">${esc(x.place)}<small>${x.n}</small></button>`).join('')+'</div>':'<div class="em">No places yet. Photos and videos with GPS data will appear here.</div>';
$('#vw').onclick=e=>{const b=e.target.closest('.pc');if(b){place=b.dataset.p;tab='all';load()}}}
function render(){let h=(place?`<div class="fl">Place: <b>${esc(place)}</b><button class="bt g" id="cp">Clear</button></div>`:'')+(tab==='all'&&!place&&!sq?'<div class="dz" id="dz">Drop photos and videos here. They are stored only on your server.</div>':'');
if(!items.length)h+=`<div class="em">${sq||place?'No matches. Try a place, a year, a month, or the words video or photo.':'Nothing here yet. Upload your first memory.'}</div>`;
const by={};items.forEach(x=>{const k=new Date(x.taken).toLocaleDateString(undefined,{month:'long',year:'numeric'});(by[k]=by[k]||[]).push(x)});
for(const k in by)h+=`<h2>${k}</h2><div class="g">${by[k].map(x=>`<button class="t" data-id="${x.id}" aria-label="${esc(x.name)}"><img loading="lazy" src="/api/thumb/${x.id}" alt="">${x.mime.startsWith('video')?'<span class="v">Video</span>':''}${x.fav?'<span class="h">♥</span>':''}</button>`).join('')}</div>`;
$('#vw').innerHTML=h;$('#vw').addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.style.display='none'},true);
$('#vw').onclick=e=>{if(e.target.id==='cp'){place='';load();return}const t=e.target.closest('.t');if(t)show(items.find(i=>i.id===t.dataset.id))};
const dz=$('#dz');if(dz){dz.ondragover=e=>{e.preventDefault();dz.classList.add('o')};dz.ondragleave=()=>dz.classList.remove('o');dz.ondrop=e=>{e.preventDefault();dz.classList.remove('o');upload([...e.dataTransfer.files])}}}
function show(x){cur=x;$('#lm').innerHTML=x.mime.startsWith('video')?`<video src="/api/file/${x.id}" controls autoplay></video>`:`<img src="/api/file/${x.id}" alt="${esc(x.name)}">`;
$('#li').textContent=[x.name,new Date(x.taken).toLocaleDateString(undefined,{dateStyle:'long'}),x.place,fmt(x.size)].filter(Boolean).join(' · ');$('#lf').textContent=x.fav?'♥ Favourited':'♡ Favourite';$('#lb').classList.add('on')}
const close=()=>{$('#lb').classList.remove('on');$('#lm').innerHTML=''};$('#lc').onclick=close;$('#ldl').onclick=()=>{location.href='/api/file/'+cur.id+'?download=1'};document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
$('#lf').onclick=async()=>{await api('/api/fav/'+cur.id,{method:'POST'});cur.fav=cur.fav?0:1;$('#lf').textContent=cur.fav?'♥ Favourited':'♡ Favourite';load()};
$('#ld').onclick=async()=>{if(!confirm('Delete this file from your server? This cannot be undone.'))return;await api('/api/media/'+cur.id,{method:'DELETE'});close();load()};
$('#ls').onclick=async()=>{const r=await api('/api/share/'+cur.id,{method:'POST',body:JSON.stringify({hours:24})});const u=location.origin+r.path;
try{await navigator.clipboard.writeText(u);$('#li').textContent='Link copied. Anyone with it can view this file for 24 hours.'}catch{$('#li').textContent=u}};
async function upload(fs){let i=0,err='';for(const f of fs){i++;await new Promise(res=>{const x=new XMLHttpRequest(),fd=new FormData();fd.append('file',f);
x.open('POST','/api/upload');x.setRequestHeader('X-Yaad','1');x.setRequestHeader('X-Last-Modified',String(f.lastModified));$('#up').style.display='block';$('#ut').textContent=`Uploading ${i} of ${fs.length}: ${f.name}`;
x.upload.onprogress=e=>$('#ub').style.width=(e.loaded/e.total*100)+'%';
x.onload=()=>{if(x.status>=300)try{err=JSON.parse(x.responseText).error}catch{err='Upload failed'}res()};x.onerror=()=>{err='Connection lost';res()};x.send(fd)})}
$('#up').style.display='none';$('#ub').style.width='0';if(err)alert(err);load()}
boot();
