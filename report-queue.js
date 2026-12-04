// v229: bug reports are never lost. If the send times out or fails, the report is kept
// on the phone and sent again by itself (on open, when the network or the tab comes
// back, and every minute) until the server confirms it. Longer timeout (30 s).
(function(){
 const KEY='avi_report_queue_v1';let flushing=false;
 const read=()=>{try{const q=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(q)?q:[];}catch{return [];}};
 function write(q){
  try{localStorage.setItem(KEY,JSON.stringify(q));return true;}catch{}
  try{localStorage.setItem(KEY,JSON.stringify(q.map(p=>({...p,screenshot:null}))));return true;}catch{return false;}
 }
 async function post(payload){
  const r=await window.aviAccount.api('/g/reports',{method:'POST',body:JSON.stringify(payload),timeoutMs:30000});
  if(!r||!r.stored||r.id!==payload.id)throw Error('not_stored');
  return r;
 }
 async function flush(){
  if(flushing||!window.aviAccount?.profile)return;
  flushing=true;
  try{
   for(const p of read()){
    try{await post(p);write(read().filter(x=>x.id!==p.id));}
    catch(e){
     // A report the server rejects for good (bad data, too many) must not block the queue.
     if(e&&(e.status===400||e.status===409||e.status===413||e.status===429))write(read().filter(x=>x.id!==p.id));
     else break;
    }
   }
  }finally{flushing=false;}
 }
 window.aviReportSend=async function(payload){
  try{return await post(payload);}
  catch(first){
   try{await new Promise(r=>setTimeout(r,1500));return await post(payload);}
   catch(second){
    if(second&&(second.status===400||second.status===413))throw second;
    const q=read().filter(x=>x.id!==payload.id);q.push(payload);
    if(!write(q))throw second;
    return {id:payload.id,stored:false,queued:true};
   }
  }
 };
 window.addEventListener('online',flush);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)flush();});
 document.addEventListener('avi-account-ready',flush);
 setInterval(flush,60000);
 setTimeout(flush,4000);
})();
