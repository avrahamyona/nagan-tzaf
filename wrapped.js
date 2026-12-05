// Avi Wrapped (v235, owner-only test): year summary in the style of Apple Music Replay.
// Visible only when the server says the signed-in account is the owner (profile.admin).
(function(){
'use strict';
if(window.__aviWrapped)return;window.__aviWrapped=true;
const SYNC_KEY='avi_wrapped_sync_v1';
const OWNER_KEY='avi_wrapped_owner_v1';
// The server flag (profile.admin) is the truth. The saved login shows the app before the server answers and has no flag,
// so a past server confirmation for the same email is remembered. Data routes stay owner-only on the server.
const DIAG={probe:'-',err:'-',status:'-',video:'-'};
let probed=false,probing=false,probeFails=0;
const OWNER_EMAIL='avrahamyona10@gmail.com';
// v239: open to every signed-in user. Each user only ever reads and writes their own days on the server (keyed by the account).
const isOwner=()=>{const p=window.aviAccount&&window.aviAccount.profile;return !!(p&&typeof p.email==='string'&&p.email);};
// The test helpers (floating pill, diagnostic panel) stay owner-only.
const isDev=()=>{const p=window.aviAccount&&window.aviAccount.profile;return !!p&&(p.admin===true||String(p.email||'').toLowerCase()===OWNER_EMAIL);};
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
const makeMusic=(rec)=>{
 let ctx=null,dest=null,master=null,timer=null,step=0,nextT=0,muted=false;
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
 function schedule(lim){
  if(typeof lim!=='number')lim=ctx.currentTime+1.2;
  while(nextT<lim){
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
    ctx=new AC();master=ctx.createGain();master.gain.setValueAtTime(0,ctx.currentTime);master.gain.linearRampToValueAtTime(muted?0:.8,ctx.currentTime+1.5);if(rec){dest=ctx.createMediaStreamDestination();master.connect(dest);}else master.connect(ctx.destination);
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
  async renderOffline(dur){
   const OAC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
   const c=new OAC(2,Math.ceil(48000*dur),48000);ctx=c;master=c.createGain();
   master.gain.setValueAtTime(0,0);master.gain.linearRampToValueAtTime(.8,1.5);master.gain.setValueAtTime(.8,dur-1.5);master.gain.linearRampToValueAtTime(0,dur);
   master.connect(c.destination);step=0;nextT=.1;schedule(dur);
   try{return await c.startRendering();}finally{ctx=null;master=null;}
  },
  get on(){return !!ctx;},
  get stream(){return dest?dest.stream:null;}
 };
};
const music=makeMusic(false);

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
// ---------- share as a video: the summary is drawn on a canvas and recorded together with the synth music ----------
const SHARE_URL='https://avrahamyona.github.io/nagan-tzaf/';
const SHARE_LABEL='Avi Music';
const INVITE='מוזמנים להצטרף ל-Avi Music';
const VW=720,VH=1280,VDUR=27;
function drawFrame(g,t,s){
 const F='system-ui,-apple-system,"Segoe UI",Arial,sans-serif';
 const cl=x=>Math.max(0,Math.min(1,x)),eo=x=>1-Math.pow(1-cl(x),3);
 // background
 const bg=g.createLinearGradient(0,0,VW,VH);bg.addColorStop(0,'#2a0a1e');bg.addColorStop(.5,'#3a0f4f');bg.addColorStop(1,'#0d0f2e');g.fillStyle=bg;g.fillRect(0,0,VW,VH);
 const blob=(x,y,r,col)=>{const rg=g.createRadialGradient(x,y,0,x,y,r);rg.addColorStop(0,col);rg.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=rg;g.fillRect(0,0,VW,VH);};
 blob(120+Math.sin(t*.5)*90,260+Math.cos(t*.4)*80,460,'rgba(252,60,68,.55)');
 blob(620+Math.cos(t*.45)*80,720+Math.sin(t*.5)*120,460,'rgba(123,44,255,.5)');
 blob(240+Math.sin(t*.35)*100,1150+Math.cos(t*.3)*70,420,'rgba(255,138,0,.3)');
 g.textAlign='center';g.direction='rtl';
 const txt=(str,y,size,col,w,a,dy)=>{a=a===undefined?1:a;if(a<=0)return;g.save();g.globalAlpha=cl(a);g.fillStyle=col||'#fff';let z=size;g.font=(w||800)+' '+z+'px '+F;while(g.measureText(str).width>VW-80&&z>22){z-=2;g.font=(w||800)+' '+z+'px '+F;}g.fillText(str,VW/2,y+(dy||0)*(1-cl(a)));g.restore();};
 const fade=(t0,t1)=>Math.min(eo((t-t0)/.6),1-cl((t-(t1-.5))/.5));
 const mins=s.minutes;
 // brand bar
 g.save();g.globalAlpha=.8;g.fillStyle='#fff';g.font='800 24px '+F;g.fillText('AVI WRAPPED',VW/2,70);
 g.globalAlpha=.25;g.fillRect(40,92,VW-80,4);g.globalAlpha=.9;g.fillRect(40,92,(VW-80)*cl(t/VDUR),4);g.restore();
 g.save();g.translate(0,110);
 // scene 1 intro 0-4
 if(t<4){const a=fade(0,4);txt(String(new Date().getFullYear()),600,190,'#fff',900,a,40);txt('הסיכום שלך',720,54,'rgba(255,255,255,.85)',800,a*cl((t-.5)/.6),30);}
 // scene 2 minutes 4-9
 if(t>=4&&t<9){const a=fade(4,9),k=t-4,p=eo(k/2.4);
  txt('האזנת',400,40,'rgba(255,255,255,.75)',700,a);
  const val=mins>=1?(mins*p>=10?fmt(mins*p):fmtMin(mins*p)):fmt(s.seconds*p);
  txt(val,640,200,'#ff5a62',900,a);
  txt(mins>=1?'דקות':'שניות',740,64,'#fff',800,a);
  g.save();g.globalAlpha=a;g.lineWidth=14;g.lineCap='round';g.strokeStyle='rgba(255,255,255,.15)';g.beginPath();g.arc(VW/2,590,260,0,Math.PI*2);g.stroke();g.strokeStyle='#ff5a62';g.beginPath();g.arc(VW/2,590,260,-Math.PI/2,-Math.PI/2+Math.PI*2*p*Math.max(.05,Math.min(1,mins/300)));g.stroke();g.restore();
  txt(s.plays>0?fmt(s.plays)+' האזנות':'',860,38,'rgba(255,255,255,.8)',700,a*cl((k-1.5)/.6));}
 // scene 3 top artist 9-14
 const ar=s.topArtists[0];
 if(ar&&t>=9&&t<14){const a=fade(9,14),k=t-9;
  txt('האמן שלך',420,40,'rgba(255,255,255,.75)',700,a);
  g.save();g.globalAlpha=a;const r=150+Math.sin(k*3)*6;const pg=g.createRadialGradient(VW/2,620,10,VW/2,620,r);pg.addColorStop(0,'#ff5a62');pg.addColorStop(1,'#7b2cff');g.fillStyle=pg;g.beginPath();g.arc(VW/2,620,r,0,Math.PI*2);g.fill();g.fillStyle='#fff';g.font='900 150px '+F;g.fillText((ar.name.trim()[0]||'♪'),VW/2,672);g.restore();
  txt(ar.name,880,78,'#fff',900,a*eo((k-.4)/.7),30);
  const q=eo((k-1)/1.6);txt((ar.seconds>=60?fmtMin(ar.seconds/60*q)+' דקות':fmt(ar.seconds*q)+' שניות'),960,40,'rgba(255,255,255,.85)',700,a*cl((k-1)/.5));}
 // scene 4 top song 14-19
 const ts=s.topSongs[0];
 if(ts&&t>=14&&t<19){const a=fade(14,19),k=t-14;
  txt('השיר שלך',420,40,'rgba(255,255,255,.75)',700,a);
  g.save();g.globalAlpha=a;g.translate(VW/2,640);g.rotate(Math.sin(k*1.5)*.04);const sg=g.createLinearGradient(-200,-200,200,200);sg.addColorStop(0,'#fc3c44');sg.addColorStop(1,'#7b2cff');g.fillStyle=sg;(g.roundRect?(g.beginPath(),g.roundRect(-200,-200,400,400,40),g.fill()):g.fillRect(-200,-200,400,400));g.fillStyle='#fff';g.font='900 190px '+F;g.fillText('♪',0,60);g.restore();
  txt(ts.title,940,60,'#fff',900,a*eo((k-.4)/.7),30);
  if(ts.artist)txt(ts.artist,1010,36,'rgba(255,255,255,.8)',700,a*cl((k-.9)/.6));
  if(ts.plays)txt(fmt(ts.plays)+' האזנות',1070,34,'rgba(255,255,255,.7)',700,a*cl((k-1.3)/.6));}
 // scene 5 top 5 19-24
 if(s.topSongs.length&&t>=19&&t<24){const a=fade(19,24),k=t-19;
  txt('חמשת הגדולים',300,52,'#fff',900,a);
  s.topSongs.slice(0,5).forEach((x,i)=>{const ai=a*eo((k-.3-i*.35)/.5);txt((i+1)+'. '+x.title,430+i*120,i===0?54:46,i===0?'#ff5a62':'#fff',800,ai,40);if(x.artist)txt(x.artist,470+i*120,28,'rgba(255,255,255,.65)',600,ai,40);});}
 // outro 24-27
 if(t>=24){const a=eo((t-24)/.6),k=t-24;
  txt('מוזמנים להצטרף',560,76,'#fff',900,a,40);
  txt(SHARE_LABEL,670,60,'#ff5a62',900,a*cl((k-.3)/.5),30);
  g.save();g.globalAlpha=a*cl((k-.6)/.5);g.fillStyle='rgba(255,255,255,.16)';const w=560,x0=(VW-w)/2;g.beginPath();(g.roundRect?g.roundRect(x0,740,w,76,38):g.rect(x0,740,w,76));g.fill();g.restore();
  g.direction='ltr';txt(SHARE_URL.replace(/^https?:\/\//,'').replace(/\/$/,''),790,30,'#fff',700,a*cl((k-.6)/.5));g.direction='rtl';}
 g.restore();
}
function pickMime(){
 if(typeof MediaRecorder==='undefined')return '';
 for(const m of ['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4;codecs=avc1','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']){try{if(MediaRecorder.isTypeSupported(m))return m;}catch{}}
 return '';
}
// Preferred path: render every frame faster than real time and encode with WebCodecs, then write a normal (not fragmented) MP4.
// This does not depend on MediaRecorder, which truncated the file on iOS.
function loadScript(src){return new Promise((ok,no)=>{if(window.Mp4Muxer)return ok();const e=document.createElement('script');e.src=src;e.onload=ok;e.onerror=()=>no(new Error('muxer_load'));document.head.append(e);});}
async function exportMp4(s,onProgress,opts){
 if(typeof VideoEncoder==='undefined'||typeof VideoFrame==='undefined')throw new Error('no_webcodecs');
 const vcfg=async()=>{for(const codec of ['avc1.640028','avc1.64001f','avc1.4d001f','avc1.42001f']){const c={codec,width:VW,height:VH,bitrate:3500000,framerate:30,avc:{format:'avc'}};try{const r=await VideoEncoder.isConfigSupported(c);if(r&&r.supported)return r.config||c;}catch{}}return null;};
 const vc=await vcfg();if(!vc)throw new Error('no_h264');
 let withAudio=typeof AudioEncoder!=='undefined'&&typeof AudioData!=='undefined';
 const useOpus=!!(opts&&opts.opus);
 const acfg=useOpus?{codec:'opus',sampleRate:48000,numberOfChannels:2,bitrate:96000}:{codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:2,bitrate:128000};
 if(withAudio){try{const r=await AudioEncoder.isConfigSupported(acfg);withAudio=!!(r&&r.supported);}catch{withAudio=false;}}
 await loadScript('mp4-muxer.js?v=240');
 const M=window.Mp4Muxer;if(!M)throw new Error('no_muxer');
 // Audio first: render the synth offline and encode it. If anything fails the video is still made, without music.
 const achunks=[];
 if(withAudio){
  try{
   const audioBuf=await makeMusic(true).renderOffline(VDUR);
   let aerr=null;
   const aenc=new AudioEncoder({output:(chunk,meta)=>achunks.push([chunk,meta]),error:e=>{aerr=e;}});
   aenc.configure(acfg);
   const L=audioBuf.getChannelData(0),R=audioBuf.numberOfChannels>1?audioBuf.getChannelData(1):L,CH=4800;
   for(let o=0;o<L.length;o+=CH){
    if(aerr)throw aerr;
    const n=Math.min(CH,L.length-o),data=new Float32Array(n*2);data.set(L.subarray(o,o+n),0);data.set(R.subarray(o,o+n),n);
    const ad=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round(o/48000*1e6),data});
    aenc.encode(ad);ad.close();
    if(aenc.encodeQueueSize>20)await new Promise(r=>setTimeout(r,4));
   }
   await aenc.flush();aenc.close();
   if(aerr||!achunks.length)throw aerr||new Error('no_audio');
  }catch{withAudio=false;achunks.length=0;}
 }
 const target=new M.ArrayBufferTarget();
 const muxer=new M.Muxer({target,video:{codec:'avc',width:VW,height:VH,frameRate:30},...(withAudio?{audio:{codec:useOpus?'opus':'aac',numberOfChannels:2,sampleRate:48000}}:{}),fastStart:'in-memory',firstTimestampBehavior:'offset'});
 let err=null;
 const venc=new VideoEncoder({output:(chunk,meta)=>muxer.addVideoChunk(chunk,meta),error:e=>{err=e;}});
 venc.configure(vc);
 const cv=document.createElement('canvas');cv.width=VW;cv.height=VH;const g=cv.getContext('2d');
 const N=Math.round(VDUR*30);
 for(let i=0;i<N;i++){
  if(err)throw err;
  drawFrame(g,i/30,s);
  const f=new VideoFrame(cv,{timestamp:Math.round(i*1e6/30),duration:Math.round(1e6/30)});
  venc.encode(f,{keyFrame:i%60===0});f.close();
  while(venc.encodeQueueSize>8){await new Promise(r=>setTimeout(r,4));}
  if(i%6===0){if(onProgress)onProgress(i/N*.95);await new Promise(r=>setTimeout(r,0));}
 }
 await venc.flush();venc.close();
 for(const [c,m] of achunks)muxer.addAudioChunk(c,m);
 if(err)throw err;
 muxer.finalize();
 if(onProgress)onProgress(1);
 return {blob:new Blob([target.buffer],{type:'video/mp4'}),mime:'video/mp4',audio:withAudio,path:'webcodecs'};
}
// Reads the duration back from the finished file, so a broken recording is never shared.
function checkDuration(blob){
 return new Promise(res=>{
  const v=document.createElement('video');v.preload='metadata';v.muted=true;v.playsInline=true;
  const u=URL.createObjectURL(blob);let done=false;
  const fin=d=>{if(done)return;done=true;URL.revokeObjectURL(u);res(d);};
  v.onloadedmetadata=()=>fin(v.duration);v.onerror=()=>fin(0);setTimeout(()=>fin(-1),8000);v.src=u;
 });
}
// Records the animated summary in real time (about 27 s). Returns {blob,mime}.
function recordVideo(s,onProgress){
 return new Promise((resolve,reject)=>{
  try{
   const mime=pickMime();if(!mime||!HTMLCanvasElement.prototype.captureStream)return reject(new Error('unsupported'));
   const cv=document.createElement('canvas');cv.width=VW;cv.height=VH;const g=cv.getContext('2d');
   const mus=makeMusic(true);mus.start();
   const vs=cv.captureStream(30);const as=mus.stream;
   const tracks=[...vs.getVideoTracks(),...(as?as.getAudioTracks():[])];
   const rec=new MediaRecorder(new MediaStream(tracks),{mimeType:mime,videoBitsPerSecond:3500000,audioBitsPerSecond:128000});
   const chunks=[];rec.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
   rec.onerror=e=>{mus.fadeOut(50);reject(e.error||new Error('rec'));};
   rec.onstop=()=>{resolve({blob:new Blob(chunks,{type:mime.split(';')[0]}),mime:mime.split(';')[0]});};
   const t0=performance.now();let stopped=false;
   const frame=()=>{
    const t=(performance.now()-t0)/1000;
    drawFrame(g,Math.min(t,VDUR),s);if(onProgress)onProgress(Math.min(1,t/VDUR));
    if(t>=VDUR+.3){if(!stopped){stopped=true;mus.fadeOut(300);setTimeout(()=>{try{rec.stop();}catch{}},350);}return;}
    requestAnimationFrame(frame);
   };
   drawFrame(g,0,s);rec.start();requestAnimationFrame(frame);
  }catch(e){reject(e);}
 });
}
const shareText=()=>INVITE+'\n'+SHARE_URL;
let lastVideo=null;
async function shareFile(v){
 const ext=v.mime==='video/mp4'?'mp4':'webm';
 const file=new File([v.blob],'avi-wrapped-'+new Date().getFullYear()+'.'+ext,{type:v.mime});
 if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],text:shareText()});return 'shared';}
 if(navigator.share){await navigator.share({text:shareText()});return 'text';}
 const u=URL.createObjectURL(v.blob),a=document.createElement('a');a.href=u;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),8000);return 'download';
}
// Share flow in two taps: the first records, the second (a fresh tap) opens the share sheet, because browsers only allow sharing right after a tap.
function openShare(s,rootEl){rootEl=rootEl||document.body;
 const old=document.getElementById('aviWrappedShare');if(old)old.remove();
 const box=el('div');box.id='aviWrappedShare';
 box.style.cssText='position:absolute;inset:0;z-index:20;background:#0a0618;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:28px;text-align:center;color:#fff;direction:rtl';
 const msg=el('div','','מכין סרטון לשיתוף...');msg.style.cssText='font:800 22px system-ui';
 const sub=el('div','','זה לוקח כמה שניות. השאר את המסך פתוח.');sub.style.cssText='font:500 15px system-ui;opacity:.75';
 const bar=el('div');bar.style.cssText='width:70%;height:8px;border-radius:4px;background:rgba(255,255,255,.2);overflow:hidden';const fill=el('i');fill.style.cssText='display:block;height:100%;width:0;background:linear-gradient(90deg,#fc3c44,#7b2cff)';bar.append(fill);
 const mk=(label,pri)=>{const b=el('button','',label);b.style.cssText='border:0;border-radius:14px;padding:14px 26px;font:800 18px system-ui;color:#fff;background:'+(pri?'linear-gradient(90deg,#fc3c44,#7b2cff)':'rgba(255,255,255,.16)');return b;};
 const cancel=mk('ביטול',false);let dead=false;cancel.onclick=e=>{e.stopPropagation();dead=true;box.remove();};
 box.addEventListener('click',e=>e.stopPropagation());box.addEventListener('pointerdown',e=>e.stopPropagation());
 box.append(msg,sub,bar,cancel);rootEl.append(box);
 const prog=f=>{fill.style.width=Math.round(f*100)+'%';};
 const make=async()=>{
  let v=null,why='';
  try{v=await exportMp4(s,prog);}catch(e){why=String(e&&e.message||e);v=null;}
  if(v){const d=await checkDuration(v.blob);if(d>=0&&d<VDUR*.8)v=null;}
  if(!v){msg.textContent='מקליט סרטון...';sub.textContent='הסרטון מוקלט בזמן אמת (כ-30 שניות). השאר את המסך פתוח.';fill.style.width='0%';v=await recordVideo(s,prog);}
  const d=await checkDuration(v.blob);
  if(d>=0&&d<VDUR*.8)throw new Error('short '+d);
  return v;
 };
 make().then(v=>{
  if(dead)return;lastVideo=v;
  msg.textContent='הסרטון מוכן';sub.textContent=v.audio===false?'הסרטון בלי מוזיקה (המכשיר לא תומך בקידוד אודיו)':'';DIAG.video=(v.path||'recorder')+' audio='+v.audio;bar.remove();cancel.remove();
  const vid=document.createElement('video');vid.src=URL.createObjectURL(v.blob);vid.muted=true;vid.loop=true;vid.autoplay=true;vid.playsInline=true;vid.setAttribute('playsinline','');vid.style.cssText='height:46vh;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.5)';vid.play().catch(()=>{});
  const sh=mk('שיתוף',true),cx=mk('סגירה',false);
  sh.onclick=async()=>{sh.disabled=true;try{const r=await shareFile(v);if(r==='download')sub.textContent='הסרטון ירד למכשיר';}catch{}sh.disabled=false;};
  cx.onclick=()=>box.remove();
  const row=el('div');row.style.cssText='display:flex;gap:12px';row.append(sh,cx);
  box.append(vid,row,sub);
 }).catch(()=>{
  if(dead)return;msg.textContent='לא הצלחנו להכין סרטון מלא במכשיר הזה';sub.textContent='לא משתפים סרטון חתוך. אפשר לשתף את הקישור בלבד.';bar.remove();
  const b=mk('שיתוף קישור',true);b.onclick=async()=>{try{if(navigator.share)await navigator.share({text:shareText()});else if(navigator.clipboard)await navigator.clipboard.writeText(shareText());}catch{}};
  cancel.textContent='סגירה';box.append(b);
 });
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
  const act=el('div','aw-actions');const again=el('button','sec','לראות שוב'),close=el('button','pri','סגירה');again.dataset.act='again';close.dataset.act='close';const shr=el('button','pri','שיתוף');shr.dataset.act='share';shr.onclick=e=>{e.stopPropagation();openShare(s,document.getElementById('aviWrapped'));};act.append(shr,again,close);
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
 if(!isDev()||!cardLive()){if(ex)ex.remove();return;}
 if(ex)return;
 const b=el('button','','✨ Avi Wrapped');b.id='aviWrappedFloat';b.type='button';
 b.style.cssText='position:fixed;top:max(8px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:9000;padding:8px 16px;border:0;border-radius:999px;background:linear-gradient(90deg,#fc3c44,#7b2cff);color:#fff;font:700 14px system-ui;box-shadow:0 4px 16px rgba(0,0,0,.45)';
 b.onclick=()=>openStory();document.body.append(b);
}
function showDiag(){
 if(!isDev())return;
 const p=window.aviAccount&&window.aviAccount.profile;
 let ok='-';try{ok=localStorage.getItem(OWNER_KEY)||'-';}catch{}
 const box=document.getElementById('listenBody');
 const t=['Wrapped v240','profile: '+(p?('admin='+p.admin+' email='+(p.email?'yes':'no')):'none'),'owner key: '+(ok==='-'?'-':'set'),'isOwner: '+isOwner(),'probe: '+DIAG.probe,'/g/session: '+DIAG.status,'listenBody: '+(box?box.children.length+' children, entry '+!!document.getElementById('aviWrappedEntry'):'missing'),'err: '+DIAG.err,'webcodecs: V='+(typeof VideoEncoder)+' A='+(typeof AudioEncoder)+' rec='+(typeof MediaRecorder),'last video: '+(DIAG.video||'-')].join('\n');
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
setInterval(()=>{ticks++;if(ticks<120||ticks%15===0)sweep();},1000);
document.addEventListener('click',()=>setTimeout(sweep,150),true);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sweep();});
setTimeout(sweep,300);
window.aviWrapped={renderAudioTest:()=>makeMusic(true).renderOffline(VDUR),exportMp4,checkDuration,drawFrame,record:recordVideo,openShare,diag:showDiag,probe,isOwner,sweep,open:openStory,sync:syncNow,compute,mergeDays,buildScenes};
})();
