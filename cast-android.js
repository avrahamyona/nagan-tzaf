/* v230: Cast for Android/Chrome (Remote Playback API), audio only, free.
   The icon sits in the AirPlay spot and shows only when a cast device is
   available. Safari/iPhone keeps AirPlay exactly as before. */
(function () {
  'use strict';
  if (typeof audioEl === 'undefined' || audioEl.webkitShowPlaybackTargetPicker) return;
  const btn = document.getElementById('cCast');
  if (!btn) return;
  const remote = audioEl.remote || null;
  let avail = 'unknown';
  const ua = navigator.userAgent || '';
  const browser = /SamsungBrowser/i.test(ua) ? 'Samsung Internet' : /Firefox/i.test(ua) ? 'Firefox' : /EdgA|Edg\//i.test(ua) ? 'Edge' : /OPR|Opera/i.test(ua) ? 'Opera' : /Chrome/i.test(ua) ? 'Chrome' : 'אחר';
  const say = (m) => { try { toast(m); } catch (e) {} };
  // v231: the icon is always visible (it used to hide when no device was found, which looked like a missing feature).
  const setShown = () => { btn.style.removeProperty('display'); };
  const paintState = () => btn.classList.toggle('on', !!remote && remote.state === 'connected');
  btn.setAttribute('aria-label', 'Cast');
  setShown();
  try { audioEl.disableRemotePlayback = false; } catch (e) {}

  let watching = false;
  async function watch() {
    if (watching || !remote) return;
    try {
      await remote.watchAvailability((available) => { avail = available ? 'yes' : 'no'; btn.classList.toggle('found', !!available); });
      watching = true;
    } catch (e) { avail = 'unsupported'; }
  }
  if (remote) ['connecting', 'connect', 'disconnect'].forEach((ev) => remote.addEventListener(ev, paintState));

  function hint(reason) {
    const old = document.getElementById('castHint'); if (old) old.remove();
    const d = document.createElement('div'); d.id = 'castHint';
    d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.35);display:flex;align-items:flex-end;justify-content:center';
    const st = remote ? (avail === 'yes' ? 'נמצא מכשיר' : avail === 'no' ? 'לא נמצא מכשיר ברשת' : avail === 'unsupported' ? 'הדפדפן לא מדווח על מכשירים' : 'לא ידוע') : 'הדפדפן לא תומך בשידור מהאתר';
    d.innerHTML = '<div dir="rtl" style="background:#fff;color:#111;width:min(460px,100%);border-radius:22px 22px 0 0;padding:20px 20px 28px;font:15px/1.5 system-ui,sans-serif">'
      + '<div style="font-weight:700;font-size:18px;margin-bottom:8px">שידור למסך או רמקול</div>'
      + (reason ? '<div style="margin-bottom:8px;color:#c0392b">' + reason + '</div>' : '')
      + '<div>1. חבר את הטאבלט והמכשיר (Chromecast / טלוויזיה / רמקול) לאותה רשת Wi-Fi.<br>2. ב-Chrome: תפריט ⋮ ← \"Cast\" / \"שידור\" ← בחר מכשיר.<br>3. אפשר גם משיכה מלמעלה ← \"שיקוף מסך\" / Smart View.</div>'
      + '<div style="margin-top:10px;font-size:12px;color:#777">דפדפן: ' + browser + ' · מצב: ' + st + '</div>'
      + '<button id="castHintX" style="margin-top:14px;width:100%;padding:12px;border:0;border-radius:12px;background:#fa2d48;color:#fff;font-size:16px">סגור</button></div>';
    d.addEventListener('click', (ev) => { if (ev.target === d || ev.target.id === 'castHintX') d.remove(); });
    document.body.appendChild(d);
  }
  watch();
  window.aviCastWatch = watch;

  // Capture phase: runs before the old click handler, which only knows AirPlay.
  btn.addEventListener('click', async (e) => {
    e.stopImmediatePropagation(); e.preventDefault();
    try {
      if (!remote || typeof remote.prompt !== 'function') { hint(''); return; }
      if (typeof videoMode !== 'undefined' && videoMode) { say('שידור זמין רק לשמע, לא לקליפ'); return; }
      const t = typeof current === 'function' ? current() : null;
      if (!t) { say('בחר שיר לפני השידור'); return; }
      // The YouTube fallback cannot be cast. Switch to the direct audio URL first.
      if (typeof engine !== 'undefined' && (engine === 'yt' || engine === 'yt-pending' || !audioEl.src)) {
        say('מחפש שמע ישיר לשידור…');
        const url = await resolveAudioUrl(t.id);
        if (!url) { say('שמע ישיר לא זמין כרגע לשיר הזה'); return; }
        if (!current() || current().id !== t.id) return;
        if (typeof switchYtToAudio === 'function' && (engine === 'yt' || engine === 'yt-pending')) switchYtToAudio(t, url);
        else { setAudioSrc(url); audioEl.dataset.vid = t.id; }
      }
      await remote.prompt();
    } catch (err) {
      const n = err && err.name;
      if (n === 'NotAllowedError' || n === 'AbortError') return; // user closed the picker
      if (n === 'NotFoundError') { hint('לא נמצא מכשיר שידור ברשת.'); return; }
      hint('שידור ישיר מהאתר לא זמין כרגע.');
    }
  }, true);
})();
