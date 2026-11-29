// v225: playback resilience. Fixes the class of "song will not start" bugs.
// Before: one song the main audio server could not serve (502) made the app
// mark that server unavailable for 5 minutes and fall back to public Piped
// hosts, which are mostly dead, so every following song failed too.
// Now: the second audio server is the fallback, the main server is never
// blocked for other songs, and a song that cannot load is skipped.
(function(){
 const WORKERS=['https://avi-music-account-staging.avi-music.workers.dev','https://avi-music-audio.avi-music.workers.dev'];
 alternateDirectUrl=async function(id){
  primaryUnavailableUntil=0;
  const urls=WORKERS.map(b=>b+'/audio/'+encodeURIComponent(id));
  try{
   return await Promise.any(urls.map((u,i)=>new Promise(r=>setTimeout(r,i*350)).then(()=>directByteProbe(u,6000))));
  }catch{return null;}
 };
 let skips=0,skipAt=0;
 const baseUnavailable=directSongUnavailable;
 directSongUnavailable=function(){
  const gen=playGen,t=current();
  baseUnavailable();
  try{
   if(!t||t.pod||videoMode||state.queue.length<2)return;
   if(Date.now()-skipAt>60000)skips=0;
   if(skips>=3)return;
   skips++;skipAt=Date.now();
   toast('השיר הזה לא נטען. עובר לשיר הבא.');
   setTimeout(()=>{if(gen===playGen&&current()?.id===t.id)advance(1,true);},1200);
  }catch{}
 };
})();
