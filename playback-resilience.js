// v225: playback resilience for "song will not start".
// Before: when the main audio server could not serve one song (502), discovery
// went only to public Piped hosts, which are mostly dead, so the song failed.
// Now: both Avi audio servers are verified first (tiny byte probe, in
// parallel), then the old discovery runs as the last resort. The chosen song is
// never skipped (standing rule from source-health.js).
(function(){
 const WORKERS=['https://avi-music-account-staging.avi-music.workers.dev','https://avi-music-audio.avi-music.workers.dev'];
 const baseDiscover=discoverDirect;
 discoverDirect=async function(id,excluded=new Set){
  const cached=cachedDirect(id,excluded);if(cached)return cached;
  const urls=WORKERS.map(b=>b+'/audio/'+encodeURIComponent(id)).filter(u=>!excluded.has(u));
  if(urls.length){
   try{
    const url=await Promise.any(urls.map(u=>directByteProbe(u,4500)));
    rememberDirect(id,url);return url;
   }catch{}
  }
  return baseDiscover(id,excluded);
 };
 // A cold song can need 5 to 8 s to start; do not abandon the first source at 4.5 s.
 const baseArm=armAttempt;
 armAttempt=function(a,ms){return baseArm(a,ms===4500||ms===undefined?8000:ms);};
})();
