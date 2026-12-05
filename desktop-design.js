const desktopBackdrop=document.createElement('div');desktopBackdrop.id='desktopPlayerBackdrop';desktopBackdrop.className='hidden';desktopBackdrop.setAttribute('aria-hidden','true');document.body.appendChild(desktopBackdrop);
function syncDesktopBackdrop(){desktopBackdrop.classList.toggle('hidden',$('player').classList.contains('hidden'));}
new MutationObserver(syncDesktopBackdrop).observe($('player'),{attributes:true,attributeFilter:['class']});syncDesktopBackdrop();
desktopBackdrop.addEventListener('click',()=>{$('pDown').click();});

const desktopArtistRenderer=renderArtistBody;renderArtistBody=function(songs,albums,videos,playlists=[]){
 desktopArtistRenderer(songs,albums,videos,playlists);
 if(!matchMedia('(min-width:820px)').matches)return;
 const box=$('aBody');let card=box.querySelector('.latestcard');
 if(!card&&aCur?.releaseMetadata){const latest=albums.filter(a=>a.releaseYear&&a.recencyRank).sort((a,b)=>a.recencyRank-b.recencyRank)[0];if(latest){
  card=document.createElement('button');card.type='button';card.className='latestcard';const image=document.createElement('img');image.src=latest.thumb;image.alt='';image.referrerPolicy='no-referrer';card.appendChild(image);
  const meta=document.createElement('div');const label=document.createElement('div');label.className='lc-k';label.textContent='מההוצאות האחרונות בקטלוג';const title=document.createElement('div');title.className='lc-t';title.textContent=latest.title;const sub=document.createElement('div');sub.className='lc-s dim';sub.textContent=latest.releaseYear+' · לפי קטלוג האמן';meta.append(label,title,sub);card.appendChild(meta);const chevron=document.createElement('span');chevron.className='lc-chev';chevron.textContent='‹';card.appendChild(chevron);card.setAttribute('aria-label','פתח הוצאה: '+latest.title);card.addEventListener('click',()=>openAlbum(latest));box.prepend(card);
 }}
 if(card){card.querySelector('img').referrerPolicy='no-referrer';}
};
// v164: swap physical carousel arrow actions, including their edge states.
(function(){
 const before=sectionEl;
 sectionEl=function(...args){const result=before(...args);fix(result.sec);return result;};
 function fix(root){
  for(const section of root.matches?.('.asec')?[root]:root.querySelectorAll('.asec')){
   const body=section.querySelector('.asec-body.hscroll');if(!body)continue;
   const originals=[...section.querySelectorAll('.asec-arrow')];
   originals.forEach((original,i)=>{
    if(original.dataset.directionFixed)return;
    const button=original.cloneNode(false),right=i===originals.length-1;
    button.dataset.directionFixed='1';button.dataset.contentDirection=right?'left':'right';
    button.style.direction='ltr';
    button.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="'+(right?'M9 5l7 7-7 7':'M15 5l-7 7 7 7')+'" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    button.setAttribute('aria-label',(right?'הזז תוכן מימין לשמאל':'הזז תוכן משמאל לימין')+' - '+section.querySelector('.asec-title')?.textContent.replace('‹','').trim());
    button.addEventListener('click',()=>{
     // Reversed roles: right moves cards left, left moves cards right.
     body.scrollBy({left:(right?1:-1)*Math.max(250,body.clientWidth*.8),behavior:'smooth'});
    });original.replaceWith(button);
   });
   const buttons=[...section.querySelectorAll('.asec-arrow')];
   function updateEdges(){
    const viewport=body.getBoundingClientRect();
    const cards=[...body.children].map(x=>x.getBoundingClientRect()).filter(r=>r.width>0);
    const hiddenLeft=cards.some(r=>r.left<viewport.left-2);
    const hiddenRight=cards.some(r=>r.right>viewport.right+2);
    buttons.forEach(button=>{
     const movesLeft=button.dataset.contentDirection==='left';
     button.disabled=!(movesLeft?hiddenRight:hiddenLeft);
     button.setAttribute('aria-disabled',String(button.disabled));
    });
   }
   body.addEventListener('scroll',updateEdges,{passive:true});
   new ResizeObserver(updateEdges).observe(body);
   new MutationObserver(updateEdges).observe(body,{childList:true});
   requestAnimationFrame(updateEdges);
  }
 }
 fix(document);
})();
// Expand the full desktop player from the mini-player's exact rectangle.
(function(){
 const player=$('player');let hidden=player.classList.contains('hidden'),animation=null;
 new MutationObserver(()=>{
  const next=player.classList.contains('hidden');
  if(next===hidden)return;hidden=next;animation?.cancel();
  if(next||!matchMedia('(min-width:820px)').matches||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const mini=$('mini').getBoundingClientRect(),full=player.getBoundingClientRect();
  if(!mini.width||!mini.height)return;
  const dx=mini.left+mini.width/2-(full.left+full.width/2),dy=mini.top+mini.height/2-(full.top+full.height/2);
  animation=player.animate([
   {transform:`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(${mini.width/full.width},${mini.height/full.height})`,borderRadius:'40px',opacity:.7},
   {transform:'translate(-50%,-50%) scale(1,1)',borderRadius:'24px',opacity:1}
  ],{duration:280,easing:'cubic-bezier(.2,.8,.2,1)'});
 }).observe(player,{attributes:true,attributeFilter:['class']});
})();
// v178: the legacy full-player drag must never start on desktop artwork/body.
// It writes translateY() over the centered desktop transform, moving the panel
// away from the pointer and exposing the dismiss backdrop under the same click.
(function(){
 const player=$('player');
 player.addEventListener('pointerdown',e=>{
  if(innerWidth<820)return; // mobile: the v241 swipe-down drag (top through artwork bottom) owns the gesture
  if(e.target.closest('button,input,a,video,.volrow,#ytwrap,.pmeta2'))return;
  e.stopImmediatePropagation();
 },true);
})();

// v179: an outside tap closes only the topmost visible overlay and is consumed.
// Never trigger a link/button behind a dismissed overlay with the same tap.
(function(){
 function topOverlay(){
  const overlays=[...document.querySelectorAll('.sheetbox.open,.page.on,#player:not(.hidden),#lyrView.open')];
  const sheets=overlays.filter(el=>el.classList.contains('sheetbox'));if(sheets.length)return sheets.sort((a,b)=>(parseInt(getComputedStyle(a).zIndex)||30)-(parseInt(getComputedStyle(b).zIndex)||30)).at(-1);
  return overlays.filter(el=>el.getBoundingClientRect().width>0).sort((a,b)=>(parseInt(getComputedStyle(a).zIndex)||0)-(parseInt(getComputedStyle(b).zIndex)||0)).at(-1);
 }
 document.addEventListener('click',e=>{
  const top=topOverlay();if(!top||top.contains(e.target)||(e.target.closest&&e.target.closest('#aviBugButton,#aviBugDialog,#aviRepairCenter')))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(top.id==='player')closePlayer();
  else if(top.id==='lyrView')closeLyrics();
  else if(top.classList.contains('sheetbox'))closeSheet(top.id);
  else closePage(top.id);
 },true);
})();
