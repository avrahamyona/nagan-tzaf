// v229: waits 9 s (was 3.5 s) before replacing a silent request, because a cold song can need 6 to 7 s and replacing it cancelled the very request that was about to answer.
// v228: a song the user picked keeps trying until it plays.
// Why songs hung on "connecting": the audio servers sometimes answer 502 or send
// a 206 with headers but an EMPTY body. The audio element then sits at readyState 0
// with no data, and the old code waited 8 s per try and gave up after 24 s.
// Now: (1) a song with no data after 3.5 s is moved to another server at once,
// (2) when the normal recovery is exhausted it does NOT give up: it starts new rounds
// (both servers, fresh URLs, alternate recordings of the same song) with growing
// pauses and visible progress, as long as the song is still the current one,
// (3) a song that started by itself from the queue is skipped only after 45 s of
// trying, never a song the user picked, (4) after about 2.5 minutes it settles into a
// quiet "waiting for connection" retry state, no error popup, and retries when the
// network or the tab comes back.
(function(){
 const HOSTS=['https://avi-music-audio.avi-music.workers.dev','https://avi-music-account-staging.avi-music.workers.dev'];
 const sleepers=new Set;let lastAdvanceAt=0,autoGen=-1,autoSkips=0;
 const wakeAll=()=>{for(const w of [...sleepers])w();};
 window.addEventListener('online',wakeAll);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)wakeAll();});
 function nap(ms){return new Promise(res=>{const t=setTimeout(done,ms);function done(){clearTimeout(t);sleepers.delete(done);res();}sleepers.add(done);});}
 const advBefore=advance;
 advance=function(dir,auto){if(auto)lastAdvanceAt=Date.now();return advBefore.apply(this,arguments);};
 const loadBefore=loadTrack;
 loadTrack=function(track,options={}){
  const r=loadBefore(track,options);
  autoGen=(Date.now()-lastAdvanceAt<3000)?playGen:-1;
  const a=typeof activeDirectAttempt!=='undefined'?activeDirectAttempt:null;
  if(a&&track&&a.track.id===track.id&&!track.pod&&!videoMode){
   a.persistStart=Date.now();
   a.noDataTimer=setTimeout(()=>{if(currentAttempt(a)&&!a.played&&!userPaused&&audioEl.readyState===0&&!a.recovering&&!a.persisting)recoverHealthyPlayback(a);},9000);
  }
  return r;
 };
 function status(text){
  try{searchingRecording(true);const el=document.getElementById('directSearchStatus');if(el)el.textContent=text;}catch{}
 }
 async function waitPlaying(a,ms){const end=Date.now()+ms;while(Date.now()<end){if(a.played||!currentAttempt(a)||userPaused)return;await nap(500);}}
 skipUnavailableAttempt=async function(a){
  if(!currentAttempt(a)||a.persisting)return;
  a.persisting=true;stopFastDeadline(a);stopAttemptTimer(a);clearTimeout(a.noDataTimer);
  try{
   while(currentAttempt(a)&&!userPaused&&!a.played){
    const round=a.round=(a.round||0)+1,elapsed=Date.now()-(a.persistStart||Date.now());
    if(autoGen===a.generation&&elapsed>45000&&autoSkips<5){
     autoSkips++;searchingRecording(false);toast('מדלגים לשיר הבא');advance(1,true);return;
    }
    status(elapsed>150000?'ממתין לחיבור, ינסה שוב אוטומטית':round<3?'מחפש מקור לשיר...':'עדיין מנסה לטעון את השיר (ניסיון '+round+')...');
    streamConnecting=true;
    await nap(elapsed>150000?20000:Math.min(1200*round,10000));
    if(!currentAttempt(a)||userPaused||a.played)break;
    // Fresh round: forget the old failures and ask both servers for real bytes.
    a.workerTries={};a.sourceAttempts=0;a.recovering=false;a.versions=null;a.versionWork=null;a.discovery=null;a.urls=new Set;
    const media=a.mediaId||a.track.id,tag=Date.now()+'-'+round;
    try{
     const url=await Promise.any(HOSTS.map(h=>directByteProbe(h+'/audio/'+encodeURIComponent(media)+'?retry='+tag,9500)));
     if(currentAttempt(a)&&!userPaused&&!a.played)startHealthySource(a,url,media);
    }catch{
     // Both servers failed this round: try another recording of the same song and the old discovery.
     try{if(!a.versions)a.versions=await otherSongRecordings(a.track);}catch{a.versions=[];}
     const v=a.versions.shift();
     if(v&&currentAttempt(a)&&!userPaused&&!a.played){
      try{const u=fastDirectUrl(v.id)||await discoverDirect(v.id,a.urls);if(u&&currentAttempt(a)&&!a.played){a.alternate=v;startHealthySource(a,u,v.id);}}catch{}
     }
    }
    await waitPlaying(a,12000);
   }
  }finally{a.persisting=false;if(a.played||!currentAttempt(a))try{searchingRecording(false);}catch{}}
 };
 audioEl.addEventListener('playing',()=>{autoSkips=0;try{searchingRecording(false);}catch{}});
})();
