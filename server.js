const fs=require('fs'),path=require('path'),crypto=require('crypto'),{promisify}=require('util'),{pipeline}=require('stream/promises'),{execFile}=require('child_process');
const Fastify=require('fastify'),Database=require('better-sqlite3'),sharp=require('sharp'),exifr=require('exifr'),heicConvert=require('heic-convert'),{place:geoPlace}=require('./geo');
// One folder holds everything (database, thumbnails, previews, originals) when a custom folder is attached at /yaadbox-data
const ROOT=process.env.YAAD_DATA||(fs.existsSync('/yaadbox-data')?'/yaadbox-data':null);
const CFG=process.env.YAAD_CONFIG||(ROOT?ROOT+'/config':'/config'),LIB=process.env.YAAD_LIBRARY||(ROOT?ROOT+'/library':'/library'),PORT=+process.env.PORT||8787;
const OR=path.join(LIB,'originals'),TH=path.join(CFG,'thumbs'),PV=path.join(CFG,'previews');
[OR,TH,PV].forEach(d=>fs.mkdirSync(d,{recursive:true}));
const db=new Database(path.join(CFG,'yaadbox.db'));
db.exec(`create table if not exists users(id integer primary key,name text unique,hash text);
create table if not exists sessions(tok text primary key,uid int,ua text,made int);
create table if not exists media(id text primary key,uid int,name text,mime text,size int,taken int,fav int default 0);
create table if not exists shares(tok text primary key,mid text,exp int);
create table if not exists settings(k text primary key,v text);
create table if not exists prefs(uid int primary key,json text);`);
{const have=db.pragma('table_info(media)').map(c=>c.name);
 for(const[c,t]of[['lat','real'],['lon','real'],['place','text'],['pnorm','text'],['meta','int default 0']])if(!have.includes(c))db.exec(`alter table media add column ${c} ${t}`);
 db.exec('create index if not exists media_taken on media(uid,taken)');
 if(!db.pragma('table_info(users)').some(c=>c.name==='rec'))db.exec('alter table users add column rec text')}
const norm=s=>s?String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase():null;
const MINT=Date.UTC(1990,0,1),okT=t=>Number.isFinite(t)&&t>=MINT&&t<=Date.now()+864e5;
function tiffAt(b){let i=-1;while((i=b.indexOf('Exif\0\0',i+1))>=0){const h=b.subarray(i+6,i+10).toString('latin1');if(h==='MM\0*'||h==='II*\0')return i+6}
 for(const h of['MM\0*','II*\0']){const j=b.indexOf(h);if(j>=0)return j}return -1}
async function meta(fp,mime){let t=null,lat=null,lon=null;
 try{if(mime.startsWith('video/')){
   const j=await new Promise(r=>execFile('ffprobe',['-v','quiet','-print_format','json','-show_format',fp],{timeout:20000},(e,o)=>{try{r(e?{}:JSON.parse(o))}catch{r({})}}));
   const tg=(j.format&&j.format.tags)||{},c=tg['com.apple.quicktime.creationdate']||tg.creation_time;if(c)t=Date.parse(c);
   const loc=tg['com.apple.quicktime.location.ISO6709']||tg.location,m=loc&&/([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)/.exec(loc);if(m){lat=+m[1];lon=+m[2]}
  }else{
   let src=fp,d=await exifr.parse(fp,['DateTimeOriginal','CreateDate']).catch(()=>null),g=await exifr.gps(fp).catch(()=>null);
   if(/^image\/hei[cf]$/.test(mime)&&!(d&&(d.DateTimeOriginal||d.CreateDate))){
    const b=fs.readFileSync(fp),i=tiffAt(b);
    if(i>=0){src=b.subarray(i);d=await exifr.parse(src,['DateTimeOriginal','CreateDate']).catch(()=>null);g=await exifr.gps(src).catch(()=>null)}}
   const dt=d&&(d.DateTimeOriginal||d.CreateDate);if(dt)t=+new Date(dt);if(g&&g.latitude!=null){lat=g.latitude;lon=g.longitude}}
 }catch{}
 if(!okT(t))t=null;let place=null;if(lat!=null){try{place=geoPlace(lat,lon)}catch{}}
 return{t,lat,lon,place}}
const sha=s=>crypto.createHash('sha256').update(s).digest('hex'),scrypt=promisify(crypto.scrypt);
const hashPw=async p=>{const s=crypto.randomBytes(16);return s.toString('hex')+':'+(await scrypt(p,s,64,{N:32768,maxmem:128*1024*1024})).toString('hex')};
const checkPw=async(p,h)=>{const[s,k]=h.split(':');const d=await scrypt(String(p),Buffer.from(s,'hex'),64,{N:32768,maxmem:128*1024*1024});return crypto.timingSafeEqual(d,Buffer.from(k,'hex'))};
db.prepare('delete from sessions where made<?').run(Date.now()-30*864e5);
const quota=()=>{const r=db.prepare("select v from settings where k='quota'").get();return (r?+r.v:+process.env.YAAD_QUOTA_GB||500)*1e9};
const used=()=>db.prepare('select coalesce(sum(size),0) n from media').get().n;
const free=()=>{try{const s=fs.statfsSync(LIB);return s.bavail*s.bsize}catch{return 0}};
const web=f=>fs.readFileSync(fs.existsSync(path.join(__dirname,'public',f))?path.join(__dirname,'public',f):path.join(__dirname,f));
const html=web('index.html'),js=web('app.js'),mcu=web('mcu.js');
const app=Fastify({trustProxy:true,bodyLimit:1e6});
app.removeContentTypeParser('application/json');
app.addContentTypeParser('application/json',{parseAs:'string'},(req,body,done)=>{try{done(null,body?JSON.parse(body):{})}catch(e){e.statusCode=400;done(e)}});
app.register(require('@fastify/cookie'));
app.register(require('@fastify/multipart'),{limits:{fileSize:20*1024**3,files:1}});
app.addHook('onRequest',async(req,rep)=>{
 rep.headers({'x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY',
 'content-security-policy':"default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'"});
 if(req.method!=='GET'&&req.method!=='HEAD'&&req.headers['x-yaad']!=='1')return rep.code(403).send({error:'Blocked request'});
});
const me=req=>{const t=req.cookies.yb;if(!t)return null;const s=db.prepare('select * from sessions where tok=?').get(sha(t));
 if(!s||Date.now()-s.made>30*864e5)return null;return db.prepare('select id,name,rec is not null as rec from users where id=?').get(s.uid)};
const ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode=()=>{const b=crypto.randomBytes(16);let s='';for(let i=0;i<16;i++)s+=ALPHA[b[i]%32];return s.match(/.{4}/g).join('-')};
const codeHash=c=>sha('yaad-recovery:'+String(c).toUpperCase().replace(/[^A-Z0-9]/g,''));
const setRec=uid=>{const c=newCode();db.prepare('update users set rec=? where id=?').run(codeHash(c),uid);return c};
const login=(req,rep,uid)=>{const t=crypto.randomBytes(32).toString('hex');
 db.prepare('insert into sessions values(?,?,?,?)').run(sha(t),uid,String(req.headers['user-agent']||'').slice(0,120),Date.now());
 rep.setCookie('yb',t,{httpOnly:true,sameSite:'strict',secure:req.protocol==='https',path:'/',maxAge:30*86400});return{ok:true}};
const guard=(h)=>async(req,rep)=>{const u=me(req);if(!u)return rep.code(401).send({error:'Sign in required'});return h(req,rep,u)};
app.get('/',(q,r)=>r.type('text/html').send(html));
app.get('/app.js',(q,r)=>r.type('text/javascript').send(js));
app.get('/mcu.js',(q,r)=>r.type('text/javascript').header('cache-control','public, max-age=86400').send(mcu));
const state=u=>({user:u&&u.name,quota:quota(),used:used(),free:free(),custom:!!ROOT,rec:!!(u&&u.rec),setup:!db.prepare('select 1 from users').get()});
app.get('/api/state',async req=>state(me(req)));
app.post('/api/setup',async(req,rep)=>{
 if(db.prepare('select 1 from users').get())return rep.code(403).send({error:'Already set up'});
 const{name,password}=req.body||{};if(!name||String(password||'').length<10)return rep.code(400).send({error:'Use a name and a password of 10+ characters'});
 const id=db.prepare('insert into users(name,hash) values(?,?)').run(String(name).slice(0,40),await hashPw(String(password))).lastInsertRowid;const r=login(req,rep,id);r.recovery=setRec(id);return r});
const fails=new Map();
app.post('/api/login',async(req,rep)=>{
 let f=fails.get(req.ip)||{n:0,t:0};if(Date.now()-f.t>9e5)f={n:0,t:0};
 if(f.n>=5)return rep.code(429).send({error:'Too many attempts. Try again in 15 minutes.'});
 const{name,password}=req.body||{};const u=db.prepare('select * from users where name=?').get(String(name||''));
 if(!u||!(await checkPw(password,u.hash))){fails.set(req.ip,{n:f.n+1,t:Date.now()});return rep.code(401).send({error:'Wrong name or password'})}
 fails.delete(req.ip);return login(req,rep,u.id)});
const tooMany=k=>{let f=fails.get(k)||{n:0,t:0};if(Date.now()-f.t>9e5)f={n:0,t:0};return f.n>=5};
const miss=k=>{let f=fails.get(k)||{n:0,t:0};if(Date.now()-f.t>9e5)f={n:0,t:0};fails.set(k,{n:f.n+1,t:Date.now()})};
const LOCK='Too many attempts. Try again in 15 minutes.';
app.post('/api/password',guard(async(req,rep,u)=>{const k='pw:'+req.ip;if(tooMany(k))return rep.code(429).send({error:LOCK});
 const{current,next}=req.body||{},row=db.prepare('select * from users where id=?').get(u.id);
 if(!(await checkPw(current,row.hash))){miss(k);return rep.code(401).send({error:'Your current password is wrong'})}
 if(String(next||'').length<10)return rep.code(400).send({error:'Use a new password of 10 or more characters'});
 db.prepare('update users set hash=? where id=?').run(await hashPw(String(next)),u.id);
 db.prepare('delete from sessions where uid=? and tok<>?').run(u.id,sha(req.cookies.yb));return{ok:true}}));
app.post('/api/recovery/new',guard(async(req,rep,u)=>{const k='pw:'+req.ip;if(tooMany(k))return rep.code(429).send({error:LOCK});
 const row=db.prepare('select * from users where id=?').get(u.id);
 if(!(await checkPw((req.body||{}).password,row.hash))){miss(k);return rep.code(401).send({error:'That password is wrong'})}
 return{recovery:setRec(u.id)}}));
app.post('/api/recover',async(req,rep)=>{const k='rec:'+req.ip;if(tooMany(k))return rep.code(429).send({error:LOCK});
 const{name,code,password}=req.body||{};if(String(password||'').length<10)return rep.code(400).send({error:'Use a new password of 10 or more characters'});
 const u=db.prepare('select * from users where name=?').get(String(name||''));
 const good=!!(u&&u.rec&&code&&crypto.timingSafeEqual(Buffer.from(codeHash(code),'hex'),Buffer.from(u.rec,'hex')));
 if(!good){miss(k);return rep.code(401).send({error:'That name or recovery code is not right'})}
 fails.delete(k);db.prepare('update users set hash=? where id=?').run(await hashPw(String(password)),u.id);db.prepare('delete from sessions where uid=?').run(u.id);
 const r=login(req,rep,u.id);r.recovery=setRec(u.id);return r});
app.get('/api/sessions',guard(async(req,rep,u)=>{const cur=sha(req.cookies.yb);
 return db.prepare('select tok,ua,made from sessions where uid=? and made>? order by made desc').all(u.id,Date.now()-30*864e5).map(s=>({id:s.tok.slice(0,16),ua:s.ua,made:s.made,current:s.tok===cur}))}));
app.delete('/api/sessions/:id',guard(async(req,rep,u)=>{const r=db.prepare('delete from sessions where uid=? and substr(tok,1,16)=? and tok<>?').run(u.id,String(req.params.id),sha(req.cookies.yb));
 return r.changes?{ok:true}:rep.code(404).send({error:'Not found'})}));
app.post('/api/sessions/others',guard(async(req,rep,u)=>{db.prepare('delete from sessions where uid=? and tok<>?').run(u.id,sha(req.cookies.yb));return{ok:true}}));
app.post('/api/logout',async(req,rep)=>{if(req.cookies.yb)db.prepare('delete from sessions where tok=?').run(sha(req.cookies.yb));rep.clearCookie('yb',{path:'/'});return{ok:true}});
const MON=['january','february','march','april','may','june','july','august','september','october','november','december'];
const lk=t=>'%'+t.replace(/[\\%_]/g,'\\$&')+'%';
function search(q){const out=[];for(const raw of String(q||'').split(/\s+/).filter(Boolean).slice(0,8)){const t=norm(raw);
 if(/^(videos?|vids?|clips?)$/.test(t)){out.push(["mime like 'video/%'",[]]);continue}
 if(/^(photos?|images?|pics?|pictures?)$/.test(t)){out.push(["mime like 'image/%'",[]]);continue}
 if(/^(favou?rites?|favs?)$/.test(t)){out.push(['fav=1',[]]);continue}
 if(/^(19|20)\d\d$/.test(t)){out.push(["strftime('%Y',taken/1000,'unixepoch')=?",[t]]);continue}
 const mi=MON.findIndex(m=>m===t||m.slice(0,3)===t);
 out.push(["("+(mi>=0?"strftime('%m',taken/1000,'unixepoch')=? or ":"")+"lower(name) like ? escape '\\' or pnorm like ? escape '\\')",(mi>=0?[String(mi+1).padStart(2,'0')]:[]).concat([lk(t),lk(t)])])}
 return out}
app.get('/api/media',guard(async(req,rep,u)=>{const{kind,q,place}=req.query,w=['uid=?'],a=[u.id];
 if(kind==='vid')w.push("mime like 'video/%'");if(kind==='fav')w.push('fav=1');
 if(place){w.push('place=?');a.push(String(place))}
 for(const[c,v]of search(q)){w.push(c);a.push(...v)}
 return db.prepare(`select id,name,mime,size,taken,fav,place from media where ${w.join(' and ')} order by taken desc limit 3000`).all(...a)}));
app.get('/api/places',guard(async(req,rep,u)=>db.prepare('select place,count(*) n from media where uid=? and place is not null group by place order by n desc limit 300').all(u.id)));
const SCHEMES=['tonal-spot','content','expressive','fidelity','fruit-salad','rainbow','neutral','monochrome'];
const num=(v,lo,hi,d)=>(v!==null&&v!==''&&Number.isFinite(+v))?Math.max(lo,Math.min(hi,+v)):d;
function cleanPrefs(p,uid){p=p&&typeof p==='object'?p:{};const b=p.bg&&typeof p.bg==='object'?p.bg:{};
 const o={mode:['system','light','dark'].includes(p.mode)?p.mode:'system',
  source:/^#[0-9a-f]{6}$/i.test(p.source)?p.source.toLowerCase():'#ffb020',
  scheme:SCHEMES.includes(p.scheme)?p.scheme:'tonal-spot',contrast:num(p.contrast,0,1,0),
  bg:{type:['plain','gradient','aurora','photo'].includes(b.type)?b.type:'plain',photo:null,blur:num(b.blur,0,40,12),dim:num(b.dim,0,90,55)}};
 if(o.bg.type==='photo'){const m=typeof b.photo==='string'&&db.prepare("select id from media where id=? and uid=? and mime like 'image/%'").get(b.photo,uid);if(m)o.bg.photo=m.id;else o.bg.type='plain'}
 return o}
app.get('/api/prefs',guard(async(req,rep,u)=>{const r=db.prepare('select json from prefs where uid=?').get(u.id);let p=null;try{p=JSON.parse(r&&r.json)}catch{}return cleanPrefs(p,u.id)}));
app.post('/api/prefs',guard(async(req,rep,u)=>{const p=cleanPrefs(req.body,u.id);db.prepare('insert or replace into prefs values(?,?)').run(u.id,JSON.stringify(p));return p}));
app.post('/api/quota',guard(async(req,rep)=>{const gb=Math.floor(+req.body.gb);
 if(!(gb>=1&&gb<=1e5))return rep.code(400).send({error:'Invalid size'});
 if(gb*1e9<used())return rep.code(400).send({error:'Smaller than what is already stored'});
 if(gb*1e9-used()>free())return rep.code(400).send({error:'Not enough free space on the drive'});
 db.prepare("insert or replace into settings values('quota',?)").run(String(gb));return state(true)}));
const IMG=/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/,VID=/^video\/(mp4|quicktime|webm|x-matroska)$/;
const ff=(a)=>new Promise(r=>execFile('ffmpeg',a,{timeout:30000},e=>r(!e)));
app.post('/api/upload',guard(async(req,rep,u)=>{
 const part=await req.file();if(!part)return rep.code(400).send({error:'No file received'});
 let mime=part.mimetype;const nm=String(part.filename||'').toLowerCase();
 if(/^(application\/octet-stream)?$/.test(mime)&&/\.(heic|heif)$/.test(nm))mime='image/heic';
 const vid=VID.test(mime),heic=/^image\/hei[cf]$/.test(mime);
 if(!IMG.test(mime)&&!vid){part.file.resume();return rep.code(415).send({error:'Only JPEG, PNG, WebP, GIF, AVIF, HEIC, MP4, MOV, WebM and MKV are supported'})}
 const id=crypto.randomBytes(12).toString('hex'),fp=path.join(OR,id),room=Math.min(quota()-used(),free());let n=0;
 part.file.on('data',c=>{n+=c.length;if(n>room)part.file.destroy(new Error('quota'))});
 try{await pipeline(part.file,fs.createWriteStream(fp));if(part.file.truncated)throw new Error('big')}
 catch(e){fs.rmSync(fp,{force:true});return rep.code(e.message==='quota'?507:500).send({error:e.message==='quota'?'Your allocation is full. Increase it in the sidebar.':'Upload failed'})}
 const th=path.join(TH,id+'.jpg');let ok=false;
 if(vid)ok=await ff(['-y','-ss','0.5','-i',fp,'-vframes','1','-vf','scale=480:-2',th])||await ff(['-y','-i',fp,'-vframes','1','-vf','scale=480:-2',th]);
 else if(heic)try{const jpg=Buffer.from(await heicConvert({buffer:fs.readFileSync(fp),format:'JPEG',quality:0.9})),s=sharp(jpg);
  await s.clone().resize(3000,3000,{fit:'inside',withoutEnlargement:true}).jpeg({quality:85}).toFile(path.join(PV,id+'.jpg'));
  await s.clone().resize(480,480,{fit:'cover'}).jpeg({quality:78}).toFile(th);ok=true}catch{}
 else try{await sharp(fp).rotate().resize(480,480,{fit:'cover'}).jpeg({quality:78}).toFile(th);ok=true}catch{}
 if(!ok){fs.rmSync(fp,{force:true});fs.rmSync(path.join(PV,id+'.jpg'),{force:true});return rep.code(415).send({error:'That file is not a valid '+(vid?'video':'image')})}
 const mt=await meta(fp,mime),lm=+req.headers['x-last-modified'];
 db.prepare('insert into media(id,uid,name,mime,size,taken,lat,lon,place,pnorm,meta) values(?,?,?,?,?,?,?,?,?,?,1)').run(id,u.id,path.basename(part.filename||'file').slice(0,120),mime,n,mt.t||(okT(lm)?lm:Date.now()),mt.lat,mt.lon,mt.place,norm(mt.place));
 return{id}}));
const mine=(id,uid)=>db.prepare('select * from media where id=? and uid=?').get(id,uid);
function send(req,rep,m,dl){const heic=/^image\/hei[cf]$/.test(m.mime)&&!dl,fp=heic?path.join(PV,m.id+'.jpg'):path.join(OR,m.id);
 if(!fs.existsSync(fp))return rep.code(404).send();const st=fs.statSync(fp),r=req.headers.range;
 if(dl)rep.header('content-disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(m.name));
 rep.header('content-type',heic?'image/jpeg':m.mime).header('accept-ranges','bytes').header('cache-control','private, max-age=3600');
 if(r){const[s,e]=r.replace('bytes=','').split('-'),a=+s||0,b=e?+e:st.size-1;if(a>b||b>=st.size)return rep.code(416).send();
  rep.code(206).header('content-range',`bytes ${a}-${b}/${st.size}`).header('content-length',b-a+1);return rep.send(fs.createReadStream(fp,{start:a,end:b}))}
 return rep.header('content-length',st.size).send(fs.createReadStream(fp))}
app.get('/api/file/:id',guard(async(req,rep,u)=>{const m=mine(req.params.id,u.id);return m?send(req,rep,m,req.query.download==='1'):rep.code(404).send()}));
app.get('/api/thumb/:id',guard(async(req,rep,u)=>{const m=mine(req.params.id,u.id),p=m&&path.join(TH,m.id+'.jpg');
 if(!m||!fs.existsSync(p))return rep.code(404).send();return rep.type('image/jpeg').header('cache-control','private, max-age=86400').send(fs.createReadStream(p))}));
app.post('/api/fav/:id',guard(async(req,rep,u)=>{db.prepare('update media set fav=1-fav where id=? and uid=?').run(req.params.id,u.id);return{ok:true}}));
app.delete('/api/media/:id',guard(async(req,rep,u)=>{const m=mine(req.params.id,u.id);if(!m)return rep.code(404).send();
 fs.rmSync(path.join(OR,m.id),{force:true});fs.rmSync(path.join(TH,m.id+'.jpg'),{force:true});fs.rmSync(path.join(PV,m.id+'.jpg'),{force:true});
 db.prepare('delete from shares where mid=?').run(m.id);db.prepare('delete from media where id=?').run(m.id);return{ok:true}}));
app.post('/api/share/:id',guard(async(req,rep,u)=>{const m=mine(req.params.id,u.id);if(!m)return rep.code(404).send();
 const h=Math.min(Math.max(+req.body.hours||24,1),720),t=crypto.randomBytes(18).toString('base64url');
 db.prepare('insert into shares values(?,?,?)').run(sha(t),m.id,Date.now()+h*36e5);return{path:'/s/'+t,hours:h}}));
app.get('/s/:tok',async(req,rep)=>{const s=db.prepare('select * from shares where tok=?').get(sha(req.params.tok));
 if(!s||s.exp<Date.now())return rep.code(404).send('This link has expired or does not exist.');
 const m=db.prepare('select * from media where id=?').get(s.mid);return m?send(req,rep,m):rep.code(404).send()});
async function backfill(){for(const r of db.prepare('select id,mime from media where meta=0').all()){
 try{const m=await meta(path.join(OR,r.id),r.mime);db.prepare('update media set meta=1,taken=coalesce(?,taken),lat=?,lon=?,place=?,pnorm=? where id=?').run(m.t,m.lat,m.lon,m.place,norm(m.place),r.id)}
 catch{db.prepare('update media set meta=1 where id=?').run(r.id)}await new Promise(r=>setImmediate(r))}}
app.listen({port:PORT,host:'0.0.0.0'}).then(()=>{console.log('YaadBox on :'+PORT+' | data folder: '+(ROOT||'app default'));backfill()});
