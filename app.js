const $=s=>document.querySelector(s),H={'X-Yaad':'1','Content-Type':'application/json'};
const api=async(u,o={})=>{const r=await fetch(u,{credentials:'same-origin',...o,headers:{...H,...(o.headers||{})}});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Something went wrong');return j};
const fmt=b=>b>=1e9?(b/1e9).toFixed(1)+' GB':b>=1e6?(b/1e6).toFixed(0)+' MB':Math.max(1,Math.round(b/1e3))+' KB';
let S,tab='all',items=[],cur=null,place='',sq='',timer,seq=0;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* ---- themes: Material You palettes (same colour method as Matugen) ---- */
const DEF={mode:'system',source:'#ffb020',scheme:'tonal-spot',contrast:0,bg:{type:'plain',photo:null,blur:12,dim:55}};
const SCH={'tonal-spot':['Tonal Spot','calm and balanced'],'content':['Content','stays close to your colour'],'expressive':['Expressive','playful, shifted hues'],'fidelity':['Fidelity','very faithful to the source'],'fruit-salad':['Fruit Salad','bold and multi-coloured'],'rainbow':['Rainbow','wide, colourful spread'],'neutral':['Neutral','near-grey with a hint of colour'],'monochrome':['Monochrome','black, white and grey']};
const SCN={'tonal-spot':'SchemeTonalSpot','content':'SchemeContent','expressive':'SchemeExpressive','fidelity':'SchemeFidelity','fruit-salad':'SchemeFruitSalad','rainbow':'SchemeRainbow','neutral':'SchemeNeutral','monochrome':'SchemeMonochrome'};
const PRE=[['Saffron','#ffb020'],['Ocean','#1a73e8'],['Forest','#2e7d32'],['Rose','#d81b60'],['Violet','#6750a4'],['Teal','#00897b'],['Sunset','#ff6d00'],['Slate','#607d8b']];
const nm=(v,d,lo,hi)=>(v!==null&&v!==''&&Number.isFinite(+v))?Math.min(hi,Math.max(lo,+v)):d;
const sane=c=>{c=c&&typeof c==='object'?c:{};const b=c.bg||{};return{mode:['system','light','dark'].includes(c.mode)?c.mode:'system',source:/^#[0-9a-f]{6}$/i.test(c.source)?c.source.toLowerCase():DEF.source,scheme:SCN[c.scheme]?c.scheme:'tonal-spot',contrast:nm(c.contrast,0,0,1),bg:{type:['plain','gradient','aurora','photo'].includes(b.type)?b.type:'plain',photo:typeof b.photo==='string'?b.photo:null,blur:nm(b.blur,12,0,40),dim:nm(b.dim,55,0,90)}}};
let P=sane(DEF),pt;
const isDark=()=>P.mode==='dark'||(P.mode==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);
function palette(p,dark){const M=MCU,D=M.MaterialDynamicColors,s=new M[SCN[p.scheme]](M.Hct.fromInt(M.argbFromHex(p.source)),dark,p.contrast),g=r=>M.hexFromArgb(D[r].getArgb(s));
 return{bg:g('surface'),pn:g('surfaceContainer'),ink:g('onSurface'),mu:g('onSurfaceVariant'),ln:g('outlineVariant'),ac:g('primary'),acb:g('primary'),acf:g('onPrimary'),cont:g('primaryContainer'),ocont:g('onPrimaryContainer'),sec:g('secondary'),ter:g('tertiary'),bad:g('error')}}
function applyTheme(authed=true){let c;try{c=palette(P,isDark())}catch{return}
 const st=document.documentElement.style;for(const k in c)st.setProperty('--'+k,c[k]);st.colorScheme=isDark()?'dark':'light';$('#tc').content=c.bg;
 const b=P.bg,l=$('#bgl'),d=$('#bgd');let t=b.type;if(t==='photo'&&(!authed||!/^[0-9a-f]{24}$/.test(b.photo||'')))t='aurora';
 document.body.classList.toggle('photo',t==='photo');document.body.classList.toggle('glass',t!=='plain');l.style.cssText='';d.style.cssText='';
 if(t==='gradient')l.style.background='linear-gradient(135deg,color-mix(in srgb,var(--cont) 60%,var(--bg)),var(--bg) 55%,color-mix(in srgb,var(--ter) 28%,var(--bg)))';
 else if(t==='aurora')l.style.background='radial-gradient(60% 50% at 12% 8%,color-mix(in srgb,var(--ac) 38%,transparent),transparent 70%),radial-gradient(50% 50% at 92% 18%,color-mix(in srgb,var(--ter) 32%,transparent),transparent 70%),radial-gradient(60% 60% at 70% 100%,color-mix(in srgb,var(--sec) 32%,transparent),transparent 70%),var(--bg)';
 else if(t==='photo'){l.style.background='center/cover no-repeat url(/api/file/'+b.photo+')';l.style.filter='blur('+b.blur+'px)';d.style.background='color-mix(in srgb,var(--bg) '+b.dim+'%,transparent)'}
 else l.style.background='var(--bg)';
 try{localStorage.setItem('yb-theme',JSON.stringify(P))}catch{}}
const save=()=>{clearTimeout(pt);pt=setTimeout(()=>api('/api/prefs',{method:'POST',body:JSON.stringify(P)}).catch(()=>{}),400)};
const change=()=>{applyTheme();pal();save()};
function pal(){const e=$('#pal');if(!e)return;const c=palette(P,isDark());e.innerHTML=[['ac','Main'],['cont','Container'],['sec','Secondary'],['ter','Accent'],['pn','Panel'],['bg','Background']].map(x=>`<span style="background:${c[x[0]]}" title="${x[1]}"></span>`).join('');
 document.querySelectorAll('.sw').forEach(s=>s.classList.toggle('on',s.dataset.src===P.source))}
async function fromImg(el,msg){try{P.source=MCU.hexFromArgb(await MCU.sourceColorFromImage(el));change();if(tab==='look')look();return true}catch{if(msg)msg.textContent='That picture could not be read here. Try a JPEG, PNG or WebP.';return false}}
async function fromUrl(u,msg){const im=new Image();im.src=u;try{await im.decode()}catch{if(msg)msg.textContent='That picture could not be read here. Try a JPEG, PNG or WebP.';return false}return fromImg(im,msg)}
async function settings(){const ss=await api('/api/sessions').catch(()=>[]);
const dev=u=>{u=u||'';const b=['Edg','OPR','Firefox','Chrome','Safari'].find(x=>u.includes(x)),o=['Windows','iPhone','iPad','Android','Mac OS X','Linux'].find(x=>u.includes(x));return(b?b.replace('Edg','Edge').replace('OPR','Opera'):'Browser')+' on '+(o?o.replace('Mac OS X','Mac'):'an unknown device')};
$('#vw').innerHTML=`<div class="cd"><h3>Account</h3><p>Signed in as <b>${esc(S.user)}</b>. Your password is stored scrambled, so nobody can ever read it, not even the app. You can change it below.</p></div>
<div class="cd"><h3>Change password</h3><p>Choose a new password of 10 or more characters. Your other devices will be signed out.</p>
<input type="password" id="pw0" placeholder="Current password" autocomplete="current-password"><input type="password" id="pw1" placeholder="New password" autocomplete="new-password"><input type="password" id="pw2" placeholder="Repeat new password" autocomplete="new-password">
<div class="er" id="pwm"></div><button class="bt" id="pwb">Change password</button></div>
<div class="cd"><h3>Recovery code</h3><p>${S.rec?'A recovery code is set up. If you forget your password, use it from the sign-in page. Making a new code cancels the old one.':'You have no recovery code yet, so a forgotten password could not be recovered. Create one now and keep it somewhere safe.'}</p>
<input type="password" id="rcp" placeholder="Your password, to confirm" autocomplete="current-password"><div class="er" id="rcm"></div><button class="bt g" id="rcb">${S.rec?'Make a new recovery code':'Create recovery code'}</button></div>
<div class="cd"><h3>Signed-in devices</h3><p>Everywhere you are signed in to YaadBox. Sign out any you do not recognise.</p>
${ss.map(s=>`<div class="dv"><span>${esc(dev(s.ua))}<br><small>${s.current?'This device · ':''}signed in ${new Date(s.made).toLocaleDateString(undefined,{dateStyle:'medium'})}</small></span>${s.current?'':`<button class="bt g" data-sid="${esc(s.id)}">Sign out</button>`}</div>`).join('')}
${ss.length>1?'<button class="bt g" id="sbo" style="margin-top:10px">Sign out all other devices</button>':''}</div>
<div class="cd"><h3>Storage</h3><p>${S.custom?'Your photos, videos and database are saved in the custom folder you chose in Umbrel. Copy that folder to move everything to another drive.':'Your files are saved in the default storage on Umbrel. To keep them in a folder you choose, add a custom folder in Umbrel (App settings, then Access to your folders) with the path /yaadbox-data, before you upload photos.'}</p></div>`;
const say=(id,t,good)=>{const e=$(id);e.textContent=t;e.className=good?'ok':'er'};
$('#vw').onclick=async e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.sid){try{await api('/api/sessions/'+b.dataset.sid,{method:'DELETE'})}catch{}settings()}
 else if(b.id==='sbo'){await api('/api/sessions/others',{method:'POST'});settings()}
 else if(b.id==='pwb'){if($('#pw1').value!==$('#pw2').value)return say('#pwm','The two new passwords do not match.');
  try{await api('/api/password',{method:'POST',body:JSON.stringify({current:$('#pw0').value,next:$('#pw1').value})});say('#pwm','Password changed. Your other devices were signed out.',true);['#pw0','#pw1','#pw2'].forEach(i=>$(i).value='');setTimeout(settings,1500)}catch(x){say('#pwm',x.message)}}
 else if(b.id==='rcb'){try{const r=await api('/api/recovery/new',{method:'POST',body:JSON.stringify({password:$('#rcp').value})});showCode(r.recovery,boot)}catch(x){say('#rcm',x.message)}}}}
function look(){const seg=(a,v,l)=>`<button class="sgm ${P[a]===v?'on':''}" data-a="${a}" data-v="${v}">${l}</button>`,bgb=(v,l)=>`<button class="sgm ${P.bg.type===v?'on':''}" data-bg="${v}">${l}</button>`;
$('#vw').innerHTML=`<div class="cd"><h3>Mode</h3><p>Light, dark, or follow this device.</p><div class="sg">${seg('mode','system','System')}${seg('mode','light','Light')}${seg('mode','dark','Dark')}</div></div>
<div class="cd"><h3>Colour theme</h3><p>Pick a starting colour, or take one from any picture. YaadBox builds a full Material You palette from it, the same method Matugen uses.</p>
<div class="sg">${PRE.map(x=>`<button class="sw" style="background:${x[1]}" data-src="${x[1]}" title="${x[0]}" aria-label="${x[0]}"></button>`).join('')}<input type="color" id="cpk" value="${P.source}" aria-label="Custom colour"><button class="bt g" id="cimg">From an image…</button><input type="file" id="cfile" accept="image/*" hidden></div>
<div class="rw"><label for="csc">Style</label><select id="csc">${Object.keys(SCH).map(k=>`<option value="${k}" ${P.scheme===k?'selected':''}>${SCH[k][0]}: ${SCH[k][1]}</option>`).join('')}</select></div>
<div class="rw"><label for="cct">Contrast</label><input type="range" id="cct" min="0" max="1" step="0.25" value="${P.contrast}"></div>
<div class="pal" id="pal"></div><div class="er" id="cmsg"></div></div>
<div class="cd"><h3>Background</h3><p>Plain, a soft gradient, an aurora glow, or one of your own photos. To use a photo, open it in your library and press Use as background.</p>
<div class="sg">${bgb('plain','Plain')}${bgb('gradient','Gradient')}${bgb('aurora','Aurora')}${bgb('photo','Photo')}</div>
${P.bg.type==='photo'?`<div class="rw"><label for="bbl">Blur</label><input type="range" id="bbl" min="0" max="40" value="${P.bg.blur}"></div><div class="rw"><label for="bdm">Dim</label><input type="range" id="bdm" min="0" max="90" value="${P.bg.dim}"></div>`:''}
<div class="er" id="bmsg"></div></div>`;pal();
$('#vw').onclick=e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.a){P[b.dataset.a]=b.dataset.v;change();look()}
 else if(b.dataset.src){P.source=b.dataset.src;change();look()}
 else if(b.dataset.bg){if(b.dataset.bg==='photo'&&!P.bg.photo){$('#bmsg').textContent='No photo chosen yet. Open a photo in your library and press Use as background.';return}P.bg.type=b.dataset.bg;change();look()}
 else if(b.id==='cimg')$('#cfile').click()};
$('#cpk').oninput=e=>{P.source=e.target.value;change()};
$('#csc').onchange=e=>{P.scheme=e.target.value;change()};
$('#cct').oninput=e=>{P.contrast=+e.target.value;change()};
$('#cfile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const u=URL.createObjectURL(f);await fromUrl(u,$('#cmsg'));URL.revokeObjectURL(u)};
const bl=$('#bbl'),dm=$('#bdm');if(bl){bl.oninput=e=>{P.bg.blur=+e.target.value;change()};dm.oninput=e=>{P.bg.dim=+e.target.value;change()}}}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(P.mode==='system')applyTheme(!!(S&&S.user))});
async function boot(){try{P=sane(JSON.parse(localStorage.getItem('yb-theme')))}catch{}applyTheme(false);
S=await api('/api/state');if(S.user){try{P=sane(await api('/api/prefs'))}catch{}applyTheme(true);await shell()}else auth()}
function showCode(code,done){$('#root').innerHTML=`<div class="lg"><div class="wm">Yaad<b>Box</b></div><b>Save your recovery code</b><small>If you ever forget your password, this code is the only way back in. Write it down or keep it in a password manager. It is shown only once.</small><div class="rc" id="rcv">${esc(code)}</div><button class="bt g" id="cp">Copy code</button><button class="bt" id="rk">I have saved it</button></div>`;
$('#cp').onclick=async()=>{try{await navigator.clipboard.writeText(code);$('#cp').textContent='Copied'}catch{$('#cp').textContent='Select the code and copy it'}};$('#rk').onclick=done}
function recover(){$('#root').innerHTML=`<div class="lg"><div class="wm">Yaad<b>Box</b></div><small>Enter your name, your recovery code and a new password.</small><input id="n" placeholder="Name" autocomplete="username"><input id="c" placeholder="Recovery code (XXXX-XXXX-XXXX-XXXX)" autocomplete="off" autocapitalize="characters"><input id="p" type="password" placeholder="New password (10+ characters)" autocomplete="new-password"><div class="er" id="e"></div><button class="bt" id="go">Reset password</button><button class="lk" id="bk">Back to sign in</button></div>`;
$('#bk').onclick=auth;$('#go').onclick=async()=>{try{const r=await api('/api/recover',{method:'POST',body:JSON.stringify({name:$('#n').value,code:$('#c').value,password:$('#p').value})});showCode(r.recovery,boot)}catch(e){$('#e').textContent=e.message}}}
function auth(){const su=S.setup;$('#root').innerHTML=`<div class="lg"><div class="wm">Yaad<b>Box</b></div>
<small>${su?'Welcome. Create the owner account for your server.':'Sign in to your memories.'}</small>
<input id="n" placeholder="Name" autocomplete="username"><input id="p" type="password" placeholder="${su?'Password (10+ characters)':'Password'}" autocomplete="${su?'new-password':'current-password'}">
<div class="er" id="e"></div><button class="bt" id="go">${su?'Create account':'Sign in'}</button>${su?'':'<button class="lk" id="fg">Forgot password?</button>'}</div>`;
const go=async()=>{try{const r=await api(su?'/api/setup':'/api/login',{method:'POST',body:JSON.stringify({name:$('#n').value,password:$('#p').value})});r.recovery?showCode(r.recovery,boot):boot()}catch(e){$('#e').textContent=e.message}};
if(!su)$('#fg').onclick=recover;
$('#go').onclick=go;$('#p').addEventListener('keydown',e=>{if(e.key==='Enter')go()})}
const TABS=[['all','Library'],['vid','Videos'],['fav','Favourites'],['places','Places'],['look','Appearance'],['set','Settings']];
async function shell(){$('#root').innerHTML=`<div class="app"><aside><div class="wm">Yaad<b>Box</b></div>
${TABS.map(t=>`<button class="nv" data-t="${t[0]}">${t[1]}</button>`).join('')}
<div class="sp"><b>Storage</b><div class="bar"><i id="sb"></i></div><small id="st"></small><br><small id="sw"></small>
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
function meter(){const gb=Math.round(S.quota/1e9);$('#sb').style.width=Math.min(100,S.used/S.quota*100)+'%';$('#st').textContent=fmt(S.used)+' of '+gb+' GB used';$('#sw').textContent=S.custom?'Saving to your custom folder':'Saving to the app default folder';
const q=$('#q');q.max=Math.max(10,gb,Math.floor((S.used+S.free)/1e9));q.value=gb;$('#qt').textContent='Allocation: '+gb+' GB · drive has '+fmt(S.free)+' free'}
async function load(){document.querySelectorAll('.nv').forEach(b=>b.classList.toggle('on',b.dataset.t===tab));
$('#ti').textContent=TABS.find(t=>t[0]===tab)[1];const my=++seq;S=await api('/api/state');meter();
if(tab==='look'){if(my===seq)look();return}
if(tab==='set'){if(my===seq)await settings();return}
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
$('#li').textContent=[x.name,new Date(x.taken).toLocaleDateString(undefined,{dateStyle:'long'}),x.place,fmt(x.size)].filter(Boolean).join(' · ');$('#lf').textContent=x.fav?'♥ Favourited':'♡ Favourite';$('#lg').style.display=x.mime.startsWith('video')?'none':'';$('#lb').classList.add('on')}
const close=()=>{$('#lb').classList.remove('on');$('#lm').innerHTML=''};$('#lc').onclick=close;$('#ldl').onclick=()=>{location.href='/api/file/'+cur.id+'?download=1'};document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
$('#lf').onclick=async()=>{await api('/api/fav/'+cur.id,{method:'POST'});cur.fav=cur.fav?0:1;$('#lf').textContent=cur.fav?'♥ Favourited':'♡ Favourite';load()};
$('#ld').onclick=async()=>{if(!confirm('Delete this file from your server? This cannot be undone.'))return;await api('/api/media/'+cur.id,{method:'DELETE'});close();load()};
$('#ls').onclick=async()=>{const r=await api('/api/share/'+cur.id,{method:'POST',body:JSON.stringify({hours:24})});const u=location.origin+r.path;
try{await navigator.clipboard.writeText(u);$('#li').textContent='Link copied. Anyone with it can view this file for 24 hours.'}catch{$('#li').textContent=u}};
$('#lt').onclick=async()=>{const ok=await fromUrl('/api/thumb/'+cur.id,$('#li'));if(ok)$('#li').textContent='Colour theme updated from this photo. Fine-tune it under Appearance.'};
$('#lg').onclick=()=>{P.bg={...P.bg,type:'photo',photo:cur.id};change();$('#li').textContent='Set as your background. Adjust blur and dim under Appearance.'};
async function upload(fs){let i=0,err='';for(const f of fs){i++;await new Promise(res=>{const x=new XMLHttpRequest(),fd=new FormData();fd.append('file',f);
x.open('POST','/api/upload');x.setRequestHeader('X-Yaad','1');x.setRequestHeader('X-Last-Modified',String(f.lastModified));$('#up').style.display='block';$('#ut').textContent=`Uploading ${i} of ${fs.length}: ${f.name}`;
x.upload.onprogress=e=>$('#ub').style.width=(e.loaded/e.total*100)+'%';
x.onload=()=>{if(x.status>=300)try{err=JSON.parse(x.responseText).error}catch{err='Upload failed'}res()};x.onerror=()=>{err='Connection lost';res()};x.send(fd)})}
$('#up').style.display='none';$('#ub').style.width='0';if(err)alert(err);load()}
boot();
