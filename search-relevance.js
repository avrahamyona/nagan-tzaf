// v226: search relevance across the board.
// Rule: a query that names an artist or a song title returns artist/title
// matches first; lyric matches only appear when nothing matches by name, and
// never for one- or two-word queries that look like a name. Unrelated results
// (no word overlap at all) are dropped once enough real matches exist.
(function(){
 const words=s=>normTxt(s).replace(/[^\p{L}\p{N} ]/gu,' ').split(' ').filter(Boolean);
 function nameMatch(t,qw){
  if(!qw.length)return false;
  const hay=new Set([...words(t.title),...words(t.artist)]);
  const hayStr=' '+[...hay].join(' ')+' ';
  return qw.every(w=>hay.has(w)||(w.length>=4&&hayStr.includes(w)));
 }
 function anyOverlap(t,qw){
  const hay=words(t.title+' '+t.artist);return qw.some(w=>hay.some(h=>h===w||(w.length>=4&&(h.includes(w)||w.includes(h)&&h.length>=4))));
 }
 const baseMusic=searchMusicCached;
 const rankedCache=new Map();
 searchMusicCached=function(q){
  return baseMusic(q).then(list=>{
   if(!Array.isArray(list)||list.length<2)return list;
   const qw=words(q);if(!qw.length)return list;
   const ranked=list.map((t,i)=>({t,i,m:nameMatch(t,qw)?1:0,o:anyOverlap(t,qw)}));
   const matched=ranked.filter(x=>x.m).length;
   // Promote name matches (stable); keep the catalog flag and source order inside each group.
   let out=ranked.slice().sort((a,b)=>b.m-a.m||a.i-b.i);
   // With plenty of real matches, drop results that share nothing with the query.
   if(matched>=6)out=out.filter(x=>x.m||x.o||x.t.musicCatalog);
   const res=out.map(x=>x.t);res.nameMatches=matched;return res;
  });
 };
 const baseLyrics=searchLyrics;
 searchLyrics=async function(q){
  const qw=words(q);
  let songs=[];try{songs=await searchMusicCached(q);}catch{}
  const top=(songs||[]).slice(0,8);
  const named=top.some(t=>nameMatch(t,qw));
  // Name matches by artist or title win; no lyric section then.
  if(named&&qw.length<=4)return [];
  const hits=await baseLyrics(q);
  if(!Array.isArray(hits))return hits;
  // Short queries (1-2 words) are names, not lyric lines, unless the line contains them as an exact phrase.
  if(qw.length<=2){const nq=normTxt(q);return hits.filter(h=>h.line&&normTxt(h.line).includes(nq)&&h.score>=100&&!(songs&&songs.length>=3));}
  return hits;
 };
 window.__searchRelevance={words,nameMatch,anyOverlap};
})();
