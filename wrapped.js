// Avi Wrapped (v235, owner-only test): year summary in the style of Apple Music Replay.
// Visible only when the server says the signed-in account is the owner (profile.admin).
(function(){
'use strict';
if(window.__aviWrapped)return;window.__aviWrapped=true;
const SYNC_KEY='avi_wrapped_sync_v1';
const OWNER_KEY='avi_wrapped_owner_v1';
// The server flag (profile.admin) is the truth. The saved login shows the app before the server answers and has no flag,
// so a past server confirmation for the same email is remembered. Data routes stay owner-only on the server.
const DIAG={probe:'-',err:'-',status:'-'};
let probed=false,probing=false,probeFails=0;
const OWNER_EMAIL='avrahamyona10@gmail.com';
const isOwner=()=>{
 if(probed)return true;
 const p=window.aviAccount&&window.aviAccount.profile;if(!p)return false;
 try{
  if(p.admin===true){localStorage.setItem(OWNER_KEY,String(p.email||'').toLowerCase());return true;}
  if(p.admin===false){localStorage.removeItem(OWNER_KEY);return false;}
  const em=String(p.email||'').toLowerCase();
  return !!em&&(em===OWNER_EMAIL||localStorage.getItem(OWNER_KEY)===em);
 }catch{return p.admin===true;}
};
async function probe(){
 if(probing)return;probing=true;
 try{const a=window.aviAccount;if(!a||!a.api){DIAG.probe='no-account';return;}
  const d=await a.api('/g/session',{timeoutMs:40000});DIAG.status='ok';
  if(d&&d.profile&&d.profile.admin===true){probed=true;DIAG.probe='admin';try{localStorage.setItem(OWNER_KEY,String(d.profile.email||'').toLowerCase());}catch{}sweep();}
  else DIAG.probe='not-admin('+(d&&d.profile?String(d.profile.admin):'noprofile')+')';
 }catch(e){probeFails++;DIAG.status='err#'+probeFails+' '+(e&&e.status||'')+' '+(e&&e.message||e);}
 finally{probing=false;}
}
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const fmt=n=>Math.round(n).toLocaleString('he-IL');
const fmtMin=m=>m>=10?fmt(m):(Math.round(m*10)/10).toLocaleString('he-IL');
const fmtSec=x=>x>=60?fmtMin(x/60)+' דקות':fmt(x)+' שניות';
const localDays=()=>(typeof listeningStats!=='undefined'&&listeningStats&&listeningStats.days)||{};
const sig=d=>{let s=0,p=0;for(const x of Object.values((d&&d.songs)||{})){s+=x.seconds||0;p+=x.plays||0;}return Math.round(s)+':'+p;};

// ---------- per-day sync to the account server ----------
let syncing=false;
async function syncNow(){
 if(!isOwner()||syncing)return false;syncing=true;let ok=true;
 try{
  let st={};try{st=JSON.parse(localStorage.getItem(SYNC_KEY)||'{}')||{};}catch{}
  const days=localDays();
  const todo=Object.keys(days).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Object.keys(days[d].songs||{}).length&&st[d]!==sig(days[d])).sort();
  let batch={},size=0,n=0,sigs={};
  const flush=async()=>{
   if(!n)return;
   await window.aviAccount.api('/g/wrapped',{method:'PUT',body:JSON.stringify({days:batch})});
   Object.assign(st,sigs);try{localStorage.setItem(SYNC_KEY,JSON.stringify(st));}catch{}
   batch={};size=0;n=0;sigs={};
  };
  for(const d of todo){
   let songs={};
   for(const [id,x] of Object.entries(days[d].songs))songs[id]={title:x.title||'',artist:x.artist||'',ch:x.ch||'',dur:x.dur||0,seconds:Math.round((x.seconds||0)*10)/10,plays:x.plays||0};
   let text=JSON.stringify(songs);
   if(text.length>80000){songs=Object.fromEntries(Object.entries(songs).sort((a,b)=>b[1].seconds-a[1].seconds).slice(0,300));text=JSON.stringify(songs);}
   if(n&&(size+text.length>70000||n>=30))await flush();
   batch[d]={songs};size+=text.length;n++;sigs[d]=sig(days[d]);
  }
  await flush();
 }catch{ok=false;}finally{syncing=false;}
 return ok;
}
document.addEventListener('avi-account-ready',()=>setTimeout(syncNow,4000));
setTimeout(syncNow,9000);
setInterval(syncNow,5*60*1000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')syncNow();});

// ---------- numbers ----------
function mergeDays(server,local){
 const out={};
 for(const src of [server||{},local||{}])for(const [day,v] of Object.entries(src)){
  const o=out[day]||(out[day]={songs:{}});
  for(const [id,x] of Object.entries((v&&v.songs)||{})){
   const p=o.songs[id];
   o.songs[id]=p?{...x,title:x.title||p.title,artist:x.artist||p.artist,ch:x.ch||p.ch,dur:Math.max(x.dur||0,p.dur||0),seconds:Math.max(x.seconds||0,p.seconds||0),plays:Math.max(x.plays||0,p.plays||0)}:{...x,id};
  }
 }
 return out;
}
function compute(days){
 const songs=new Map(),artists=new Map(),perDay=[];
 let seconds=0,plays=0;
 for(const [day,v] of Object.entries(days)){
  let ds=0;
  for(const [id,x] of Object.entries(v.songs||{})){
   const s=x.seconds||0,p=x.plays||0;if(s<=0&&p<=0)continue;
   ds+=s;seconds+=s;plays+=p;
   const r=songs.get(id)||{id,title:x.title||'',artist:x.artist||'',ch:x.ch||'',seconds:0,plays:0};
   r.seconds+=s;r.plays+=p;if(x.title)r.title=x.title;if(x.artist)r.artist=x.artist;if(x.ch)r.ch=x.ch;songs.set(id,r);
   const key=(x.ch||x.artist||'').toLowerCase();
   if(key){const a=artists.get(key)||{name:x.artist||'',ch:x.ch||'',seconds:0,plays:0};a.seconds+=s;a.plays+=p;if(x.artist)a.name=x.artist;if(x.ch)a.ch=x.ch;artists.set(key,a);}
  }
  if(ds>0)perDay.push({day,seconds:ds});
 }
 perDay.sort((a,b)=>a.day<b.day?-1:1);
 const topSongs=[...songs.values()].filter(s=>s.title).sort((a,b)=>b.plays-a.plays||b.seconds-a.seconds);
 const topArtists=[...artists.values()].filter(a=>a.name).sort((a,b)=>b.seconds-a.seconds||b.plays-a.plays);
 const best=perDay.reduce((m,d)=>!m||d.seconds>m.seconds?d:m,null);
 return {seconds,plays,minutes:seconds/60,distinct:topSongs.filter(s=>s.plays>0).length||topSongs.length,activeDays:perDay.length,start:perDay[0]?.day||null,best,topSongs,topArtists};
}
async function loadStats(){
 let server=null;
 await syncNow();
 try{const r=await window.aviAccount.api('/g/wrapped');server=r&&r.days||null;}catch{}
 return compute(mergeDays(server,localDays()));
}
const dayLabel=(day,withYear)=>{const [y,m,d]=day.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('he-IL',withYear?{day:'numeric',month:'long',year:'numeric'}:{day:'numeric',month:'long'});};
const cover=id=>typeof sqThumb==='function'?sqThumb(id):'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg';

// ---------- background music: our own synthesized track (no samples, nothing copyrighted) ----------
const music=(()=>{
 let ctx=null,master=null,timer=null,step=0,nextT=0,muted=false;
 const CH=[[110,164.81,220,261.63],[87.31,130.81,174.61,220],[130.81,196,261.63,329.63],[98,146.83,196,246.94]];
 const BEAT=60/84;
 function pad(freqs,t,len){
  for(const f of freqs){for(const det of [-7,7]){
   const o=ctx.createOscillator(),g=ctx.createGain(),lp=ctx.createBiquadFilter();
   o.type='sawtooth';o.frequency.value=f;o.detune.value=det;lp.type='lowpass';lp.frequency.value=700;
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.05,t+len*.35);g.gain.linearRampToValueAtTime(0,t+len);
   o.connect(lp);lp.connect(g);g.connect(master);o.start(t);o.stop(t+len+.05);
  }}
 }
 function pluck(f,t,vol){
  const o=ctx.createOscillator(),g=ctx.createGain();o.type='triangle';o.frequency.value=f;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+BEAT*1.8);
  o.connect(g);g.connect(master);o.start(t);o.stop(t+BEAT*1.9);
 }
 function bass(f,t){
  const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=f/2;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.16,t+.03);g.gain.exponentialRampToValueAtTime(.0001,t+BEAT*3.6);
  o.connect(g);g.connect(master);o.start(t);o.stop(t+BEAT*3.7);
 }
 function schedule(){
  while(nextT<ctx.currentTime+1.2){
   const bar=Math.floor(step/4)%4,beat=step%4,chord=CH[bar];
   if(beat===0){pad(chord,nextT,BEAT*4);bass(chord[0],nextT);}
   const arp=[chord[1]*2,chord[2]*2,chord[3]*2,chord[2]*2];
   pluck(arp[beat],nextT,.07);
   if(beat===2)pluck(chord[3]*4,nextT+BEAT/2,.04);
   nextT+=BEAT;step++;
  }
 }
 return {
  start(){
   try{
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    ctx=new AC();master=ctx.createGain();master.gain.setValueAtTime(0,ctx.currentTime);master.gain.linearRampToValueAtTime(muted?0:.8,ctx.currentTime+1.5);master.connect(ctx.destination);
    if(ctx.state==='suspended')ctx.resume();
    step=0;nextT=ctx.currentTime+.1;schedule();timer=setInterval(schedule,400);
   }catch{ctx=null;}
  },
  setMuted(m){muted=m;if(ctx&&master){master.gain.cancelScheduledValues(ctx.currentTime);master.gain.linearRampToValueAtTime(m?0:.8,ctx.currentTime+.25);}},
  fadeOut(ms=900){
   if(!ctx)return;clearInterval(timer);timer=null;const c=ctx,g=master;ctx=null;master=null;
   try{g.gain.cancelScheduledValues(c.currentTime);g.gain.setValueAtTime(g.gain.value,c.currentTime);g.gain.linearRampToValueAtTime(0,c.currentTime+ms/1000);}catch{}
   setTimeout(()=>{try{c.close();}catch{}},ms+200);
  },
  get on(){return !!ctx;}
 };
})();

// ---------- story ----------
let overlay=null;
function ring(frac){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 100 100');
 const r=44,c=2*Math.PI*r;
 const bg=document.createElementNS(ns,'circle'),fg=document.createElementNS(ns,'circle');
 for(const x of [bg,fg]){x.setAttribute('cx',50);x.setAttribute('cy',50);x.setAttribute('r',r);}
 bg.setAttribute('class','bg');fg.setAttribute('class','fg');fg.style.strokeDasharray=c;fg.style.strokeDashoffset=c;
 svg.append(bg,fg);return {svg,set(f){fg.style.strokeDashoffset=c*(1-Math.max(0,Math.min(1,f)));}};
}
const ease=t=>1-Math.pow(1-Math.min(1,Math.max(0,t)),3);
function blobs(colors){const w=el('div','aw-blobs');colors.forEach((c,i)=>{const b=el('i');b.style.cssText='background:'+c+';width:'+(220+i*60)+'px;height:'+(220+i*60)+'px;left:'+(i*35-10)+'%;top:'+(10+i*28)+'%;animation-delay:'+(-i*2.5)+'s';w.append(b);});return w;}
// Share card: a 1080x1920 image drawn on a canvas (text only, no cross-origin images), plus the native share sheet.
const SHARE_URL='https://avrahamyona.github.io/nagan-tzaf/';
const SHARE_LABEL='Avi Music';
function drawShare(s){
 const W=1080,H=1920,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 const bg=g.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#2a0a1e');bg.addColorStop(.5,'#3a0f4f');bg.addColorStop(1,'#0d0f2e');g.fillStyle=bg;g.fillRect(0,0,W,H);
 const blob=(x,y,r,col)=>{const rg=g.createRadialGradient(x,y,0,x,y,r);rg.addColorStop(0,col);rg.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=rg;g.fillRect(0,0,W,H);};
 blob(120,260,620,'rgba(252,60,68,.55)');blob(980,1100,640,'rgba(123,44,255,.5)');blob(300,1750,560,'rgba(255,138,0,.28)');
 g.direction='rtl';g.textAlign='center';g.fillStyle='#fff';
 const F='system-ui,-apple-system,"Segoe UI",Arial,sans-serif';
 const fit=(t,max,size,w)=>{let z=size;g.font='900 '+z+'px '+F;while(g.measureText(t).width>max&&z>26){z-=2;g.font=w+' '+z+'px '+F;}return t;};
 const txt=(t,y,size,col,w)=>{w=w||'800';g.fillStyle=col||'#fff';g.font=w+' '+size+'px '+F;fit(t,W-160,size,w);g.fillText(t,W/2,y);};
 const year=new Date().getFullYear();
 txt('AVI WRAPPED',170,44,'rgba(255,255,255,.75)','800');
 txt(String(year),330,170,'#fff','900');
 const mins=s.minutes;const big=mins>=10?fmt(mins):fmtMin(mins);
 txt(mins>=1?big:fmt(s.seconds),560,200,'#ff5a62','900');
 txt(mins>=1?'דקות האזנה':'שניות האזנה',650,56,'#fff','800');
 const a=s.topArtists[0];
 if(a){txt('האמן המוביל שלי',800,40,'rgba(255,255,255,.7)','700');txt(a.name,880,92,'#fff','900');}
 const t=s.topSongs[0];
 if(t){txt('השיר המוביל שלי',1010,40,'rgba(255,255,255,.7)','700');txt(t.title,1085,72,'#fff','900');}
 txt('חמשת הגדולים',1215,40,'rgba(255,255,255,.7)','700');
 s.topSongs.slice(0,5).forEach((x,i)=>txt((i+1)+'. '+x.title,1285+i*70,48,'#fff','700'));
 txt(SHARE_LABEL,1740,56,'#fff','900');
 g.fillStyle='rgba(255,255,255,.14)';const w=760,x0=(W-w)/2;g.beginPath();(g.roundRect?g.roundRect(x0,1775,w,84,42):g.rect(x0,1775,w,84));g.fill();
 g.direction='ltr';txt(SHARE_URL.replace(/^https?:\/\//,'').replace(/\/$/,''),1832,38,'#fff','700');
 return c;
}
async function shareSummary(s,btn){
 const old=btn&&btn.textContent;if(btn){btn.disabled=true;btn.textContent='מכין...';}
 try{
  const c=drawShare(s);
  const blob=await new Promise(r=>c.toBlob(r,'image/png'));
  const file=blob&&new File([blob],'avi-wrapped-'+new Date().getFullYear()+'.png',{type:'image/png'});
  const text='הסיכום שלי ב-'+SHARE_LABEL+' '+new Date().getFullYear()+'\n'+SHARE_URL;
  if(file&&navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],text,url:SHARE_URL});}
  else if(navigator.share){await navigator.share({text,url:SHARE_URL});}
  else if(blob){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='avi-wrapped.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);}
 }catch(e){/* user cancelled the share sheet */}
 if(btn){btn.disabled=false;btn.textContent=old;}
}
function buildScenes(s){
 const year=new Date().getFullYear(),scenes=[];
 if(!(s.seconds>0||s.plays>0)||!s.topSongs.length){
  const sc=el('div','aw-scene');sc.append(el('div','aw-kicker','Avi Wrapped'),el('div','aw-line','עוד אין מספיק האזנות לסיכום'),el('div','aw-dim','המדידה שומרת כל יום שאתה מאזין. נגן שירים והסיכום יתמלא.'));
  scenes.push({dur:Infinity,node:sc,final:true});return scenes;
 }
 { // intro
  const sc=el('div','aw-scene');
  const mos=el('div','aw-mosaic');const tiles=s.topSongs.slice(0,24);
  for(let i=0;i<24;i++){const t=tiles[i%tiles.length];const im=el('img');im.src=cover(t.id);im.alt='';im.style.animationDelay=(.1+i*.07)+'s';mos.append(im);}
  sc.append(mos,el('div','aw-fade'));
  const kick=el('div','aw-kicker','Avi Wrapped');kick.style.position='relative';
  const big=el('div','aw-big aw-year',String(year));big.style.position='relative';
  const line=el('div','aw-line','הסיכום שלך');line.style.cssText='position:relative;animation:awUp .7s .9s both';
  const dim=el('div','aw-dim','מאז '+dayLabel(s.start));dim.style.cssText='position:relative;animation:awUp .7s 1.2s both';
  sc.append(kick,big,line,dim);scenes.push({dur:4800,node:sc});
 }
 { // minutes
  const sc=el('div','aw-scene');const rg=ring(0);const wrap=el('div','aw-ring');const num=el('div','aw-big','0');wrap.append(rg.svg,num);
  const goal=Math.max(1000,Math.ceil(s.minutes/1000)*1000);const nl=fmtMin(s.minutes).length;num.style.fontSize=nl<=3?'min(17vw,70px)':nl<=5?'min(12vw,50px)':'min(10vw,42px)';
  sc.append(el('div','aw-kicker','זמן האזנה'),wrap,el('div','aw-line','דקות של מוזיקה'));
  const chips=el('div','aw-chips');
  const items=[(s.minutes>=60?(s.minutes/60>=10?fmt(s.minutes/60):(Math.round(s.minutes/6)/10).toLocaleString('he-IL'))+' שעות':fmt(s.seconds)+' שניות'),fmt(s.distinct)+' שירים שונים',fmt(s.activeDays)+' ימי האזנה'];
  items.forEach((t,i)=>{const c=el('div','aw-chip',t);c.style.animationDelay=(1.6+i*.25)+'s';chips.append(c);});
  sc.append(chips);
  scenes.push({dur:6500,node:sc,tick(t){const p=ease(t/2400);num.textContent=fmtMin(s.minutes*p);rg.set(p*Math.max(.04,Math.min(1,s.minutes/goal)));}});
 }
 const a=s.topArtists[0];
 if(a){
  const sc=el('div','aw-scene');
  const por=el('div','aw-portrait');por.append(el('div','r'),el('div','r r2'));
  const p=el('div','p');p.append(el('span','',(a.name.trim()[0]||'♪')));por.append(p);
  if(typeof artistPortrait==='function')artistPortrait(a.name,a.ch||'').then(u=>{if(!u)return;const im=el('img');im.alt=a.name;im.onload=()=>{p.replaceChildren(im);};im.src=u;}).catch(()=>{});
  const mins=el('div','aw-dim','');
  sc.append(el('div','aw-kicker','האמן שלך'),por,el('div','aw-name',a.name),mins);
  scenes.push({dur:6500,node:sc,tick(t){const q=ease((t-600)/2000);mins.textContent=(a.seconds>=60?fmtMin(a.seconds/60*q)+' דקות':fmt(a.seconds*q)+' שניות')+(a.plays?' · '+fmt(a.plays)+' האזנות':'');}});
 }
 const top=s.topSongs[0];
 if(top){
  const sc=el('div','aw-scene');const cv=el('div','aw-cover');const im=el('img');im.alt='';im.src=cover(top.id);cv.append(im);
  const cnt=el('div','aw-dim','');
  sc.append(el('div','aw-kicker','השיר שלך'),cv,el('div','aw-songname',top.title),el('div','aw-dim',top.artist||''),cnt);
  scenes.push({dur:6500,node:sc,tick(t){const q=ease((t-700)/1800);cnt.textContent=top.plays>0?fmt(top.plays*q)+' האזנות':fmtSec(top.seconds*q);}});
 }
 if(s.topSongs.length>=1){
  const sc=el('div','aw-scene');sc.append(el('div','aw-kicker','הטופ שלך'),el('div','aw-line','5 השירים הכי מושמעים'));
  const list=el('div','aw-list');const five=s.topSongs.slice(0,5),useP=five.some(t=>t.plays>0),val=t=>useP?t.plays:t.seconds,max=Math.max(1,...five.map(val));
  five.forEach((t,i)=>{
   const row=el('div','aw-row');row.style.animationDelay=(.4+i*.22)+'s';
   const im=el('img');im.alt='';im.src=cover(t.id);
   const meta=el('div','aw-meta');meta.append(el('b','',t.title),el('span','',t.artist||''));
   const tr=el('div','aw-track'),fill=el('i');fill.style.width=Math.max(8,Math.round(val(t)/max*100))+'%';fill.style.animationDelay=(.8+i*.22)+'s';tr.append(fill);meta.append(tr);
   row.append(el('div','aw-rank',String(i+1)),im,meta,el('div','aw-plays',useP?fmt(t.plays)+'×':fmt(t.seconds)+'ש׳'));list.append(row);
  });
  sc.append(list);scenes.push({dur:7500,node:sc});
 }
 { // outro
  const sc=el('div','aw-scene');sc.append(blobs(['#fc3c44','#7b2cff','#ff8a00']));
  const k=el('div','aw-kicker','Avi Music');k.style.position='relative';
  const big=el('div','aw-line','זה היה הסיכום שלך');big.style.cssText='position:relative;font-size:34px;font-weight:900;animation:awYear 1s .2s both';
  const lines=[];
  if(s.best)lines.push('היום הכי חזק: '+dayLabel(s.best.day)+' · '+fmtSec(s.best.seconds));
  lines.push(s.plays>0?fmt(s.plays)+' האזנות בסך הכול':'עוד בלי האזנה מלאה (30 שניות ומעלה)');
  const dim=el('div','aw-dim',lines.join('\n'));dim.style.cssText='position:relative;white-space:pre-line;animation:awUp .7s .9s both;line-height:1.6';
  const act=el('div','aw-actions');const again=el('button','sec','לראות שוב'),close=el('button','pri','סגירה');again.dataset.act='again';close.dataset.act='close';const shr=el('button','pri','שיתוף');shr.dataset.act='share';shr.onclick=e=>{e.stopPropagation();shareSummary(s,shr);};act.append(shr,again,close);
  sc.append(k,big,dim,act);scenes.push({dur:Infinity,node:sc,final:true});
 }
 return scenes;
}
async function openStory(){
 if(!isOwner()||overlay)return;
 const root=el('div');root.id='aviWrapped';root.setAttribute('role','dialog');root.setAttribute('aria-label','Avi Wrapped');
 const stage=el('div','aw-stage');root.append(stage);
 const load=el('div','aw-scene');load.append(el('div','aw-kicker','Avi Wrapped'),el('div','aw-dim','מכין את הסיכום שלך...'));stage.append(load);
 const top=el('div','aw-top');const closeBtn=el('button','aw-btn','✕');closeBtn.setAttribute('aria-label','סגירה');const brand=el('div','aw-brand','AVI WRAPPED');const mute=el('button','aw-btn','♪');mute.setAttribute('aria-label','השתק מוזיקה');top.append(closeBtn,brand,mute);stage.append(top);
 document.body.append(root);overlay=root;requestAnimationFrame(()=>root.classList.add('on'));
 // pause the player while the story plays
 let resume=false;
 try{const m=typeof M==='function'?M():audioEl;if(m&&!m.paused){resume=true;if(typeof userPaused!=='undefined')userPaused=true;m.pause();}}catch{}
 music.start();
 let muted=false;mute.onclick=e=>{e.stopPropagation();muted=!muted;music.setMuted(muted);mute.style.opacity=muted?.45:1;};
 let closed=false,raf=0;
 const close=()=>{
  if(closed)return;closed=true;cancelAnimationFrame(raf);music.fadeOut();root.classList.remove('on');
  setTimeout(()=>root.remove(),380);overlay=null;
  if(resume){try{if(typeof userPaused!=='undefined')userPaused=false;(typeof M==='function'?M():audioEl).play().catch(()=>{});}catch{}}
 };
 closeBtn.onclick=e=>{e.stopPropagation();close();};
 const stats=await loadStats();
 if(closed)return;
 load.remove();
 const scenes=buildScenes(stats);
 const bars=el('div','aw-bars');const fills=scenes.map(()=>{const i=el('i'),b=el('b');i.append(b);bars.append(i);return b;});stage.prepend(bars);
 let idx=-1,elapsed=0,paused=false,last=performance.now(),cur=null;
 const show=n=>{
  n=Math.max(0,Math.min(scenes.length-1,n));
  if(cur)cur.node.remove();
  idx=n;cur=scenes[n];elapsed=0;stage.insertBefore(cur.node,bars);
  fills.forEach((f,i)=>{f.style.width=i<n?'100%':'0';});
  if(cur.final){fills[n].style.width='100%';}
 };
 const next=()=>{if(idx<scenes.length-1)show(idx+1);};
 const prev=()=>{if(elapsed>1200||idx===0)show(idx);else show(idx-1);};
 stage.addEventListener('click',e=>{
  const act=e.target.closest&&e.target.closest('[data-act]');
  if(act){e.stopPropagation();if(act.dataset.act==='close')close();else show(0);return;}
  if(e.target.closest('.aw-btn'))return;
  const r=stage.getBoundingClientRect(),x=(e.clientX-r.left)/r.width;
  if(x>.7)prev();else next(); // RTL: tap the left side for the next screen, the right edge for the previous one
 });
 let downAt=0;
 stage.addEventListener('pointerdown',()=>{downAt=performance.now();paused=true;root.classList.add('aw-paused');});
 const release=()=>{paused=false;root.classList.remove('aw-paused');};
 stage.addEventListener('pointerup',release);stage.addEventListener('pointercancel',release);stage.addEventListener('pointerleave',release);
 const tick=now=>{
  if(closed)return;
  const dt=Math.min(100,now-last);last=now;
  if(!paused){
   elapsed+=dt;
   if(cur){
    if(cur.tick)cur.tick(elapsed);
    if(isFinite(cur.dur)){fills[idx].style.width=Math.min(100,elapsed/cur.dur*100)+'%';if(elapsed>=cur.dur)next();}
   }
  }
  raf=requestAnimationFrame(tick);
 };
 show(0);last=performance.now();raf=requestAnimationFrame(tick);
 window.__aviWrappedDebug={show,close,scenes,stats};
}

// ---------- entry card on the home screen ----------
function buildEntry(){
 const b=el('button','');b.id='aviWrappedEntry';b.type='button';b.setAttribute('aria-label','Avi Wrapped, הסיכום האישי שלך');
 const a=el('i','awe-blob a'),c=el('i','awe-blob b');
 const t=el('div','awe-text');t.append(el('span','awe-tag','חדש · בדיקה'),el('b','','Avi Wrapped'),el('span','awe-sub','הסיכום האישי שלך'));
 const eq=el('div','awe-eq');for(let i=0;i<4;i++)eq.append(el('i'));
 b.append(a,c,t,eq);b.onclick=openStory;return b;
}
// The home card stays on screen (never hidden by a 'seen' flag) through 10 December 2026, local time.
const cardLive=()=>new Date()<new Date(2026,11,11);
function addEntry(){
 const box=document.getElementById('listenBody');if(!box)return;
 const ex=document.getElementById('aviWrappedEntry');
 if(!isOwner()||!cardLive()){if(ex)ex.remove();return;}
 if(ex){if(box.firstChild!==ex||ex.parentNode!==box)box.prepend(ex);return;}
 box.prepend(buildEntry());
}
const prevListen=typeof renderListen==='function'?renderListen:null;
if(prevListen)renderListen=async function(){const r=await prevListen.apply(this,arguments);addEntry();return r;};
document.addEventListener('avi-account-ready',()=>setTimeout(addEntry,150));
const lb=document.getElementById('listenBody');
if(lb)new MutationObserver(()=>{if(isOwner()&&!document.getElementById('aviWrappedEntry'))addEntry();}).observe(lb,{childList:true});
// The profile can turn into the owner profile after the first events (cached login, then server answer), so keep checking.
function addProfileRow(){
 const links=document.getElementById('aviProfileLinks'),ex=document.getElementById('aviWrappedRow');
 if(!links||!isOwner()){if(ex&&!isOwner())ex.remove();return;}
 if(ex)return;
 const b=el('button','profile-row','Avi Wrapped · הסיכום שלך');b.id='aviWrappedRow';b.type='button';b.onclick=()=>{openStory();};
 links.append(b);
}
function addFloat(){
 const ex=document.getElementById('aviWrappedFloat');
 if(!isOwner()||!cardLive()){if(ex)ex.remove();return;}
 if(ex)return;
 const b=el('button','','✨ Avi Wrapped');b.id='aviWrappedFloat';b.type='button';
 b.style.cssText='position:fixed;top:max(8px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:9000;padding:8px 16px;border:0;border-radius:999px;background:linear-gradient(90deg,#fc3c44,#7b2cff);color:#fff;font:700 14px system-ui;box-shadow:0 4px 16px rgba(0,0,0,.45)';
 b.onclick=()=>openStory();document.body.append(b);
}
function showDiag(){
 const p=window.aviAccount&&window.aviAccount.profile;
 let ok='-';try{ok=localStorage.getItem(OWNER_KEY)||'-';}catch{}
 const box=document.getElementById('listenBody');
 const t=['Wrapped v237','profile: '+(p?('admin='+p.admin+' email='+(p.email?'yes':'no')):'none'),'owner key: '+(ok==='-'?'-':'set'),'isOwner: '+isOwner(),'probe: '+DIAG.probe,'/g/session: '+DIAG.status,'listenBody: '+(box?box.children.length+' children, entry '+!!document.getElementById('aviWrappedEntry'):'missing'),'err: '+DIAG.err].join('\n');
 let d=document.getElementById('aviWrappedDiag');if(d)d.remove();
 d=el('pre','',t);d.id='aviWrappedDiag';d.style.cssText='position:fixed;left:8px;right:8px;bottom:90px;z-index:9500;background:#000;color:#0f0;padding:12px;border-radius:10px;font:12px/1.5 monospace;white-space:pre-wrap;direction:ltr;text-align:left';
 d.onclick=()=>d.remove();document.body.append(d);
}
window.addEventListener('error',e=>{DIAG.err=String(e.message||'').slice(0,120);});
(function(){let tm=0;const chip=()=>document.getElementById('verChip');
 document.addEventListener('touchstart',e=>{if(e.target.closest&&e.target.closest('#verChip,#engineBadge')){tm=setTimeout(showDiag,800);}},{passive:true,capture:true});
 const c=()=>clearTimeout(tm);document.addEventListener('touchend',c,true);document.addEventListener('touchmove',c,true);
 document.addEventListener('mousedown',e=>{if(e.target.closest&&e.target.closest('#verChip,#engineBadge'))tm=setTimeout(showDiag,800);},true);document.addEventListener('mouseup',c,true);
})();
let ticks=0;
function sweep(){addEntry();addProfileRow();addFloat();}
setInterval(()=>{ticks++;if(ticks<120||ticks%15===0)sweep();if(!probed&&!probing&&(ticks===2||ticks%(probeFails>3?60:20)===3))probe();},1000);
document.addEventListener('click',()=>setTimeout(sweep,150),true);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sweep();});
setTimeout(sweep,300);
window.aviWrapped={drawShare,share:shareSummary,diag:showDiag,probe,isOwner,sweep,open:openStory,sync:syncNow,compute,mergeDays,buildScenes};
})();
