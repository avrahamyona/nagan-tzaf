/* v230: Cast for Android/Chrome (Remote Playback API), audio only, free.
   The icon sits in the AirPlay spot and shows only when a cast device is
   available. Safari/iPhone keeps AirPlay exactly as before. */
(function () {
  'use strict';
  if (typeof audioEl === 'undefined' || !audioEl.remote || audioEl.webkitShowPlaybackTargetPicker) return;
  const btn = document.getElementById('cCast');
  if (!btn) return;
  const remote = audioEl.remote;
  const say = (m) => { try { toast(m); } catch (e) {} };
  const setShown = (on) => { if (on) btn.style.removeProperty('display'); else btn.style.setProperty('display', 'none', 'important'); };
  const paintState = () => btn.classList.toggle('on', remote.state === 'connected');
  btn.setAttribute('aria-label', 'Cast');
  setShown(false);
  try { audioEl.disableRemotePlayback = false; } catch (e) {}

  let watching = false;
  async function watch() {
    if (watching) return;
    try {
      await remote.watchAvailability((available) => { setShown(!!available || remote.state !== 'disconnected'); });
      watching = true;
    } catch (e) { /* no cast support or devices cannot be watched: icon stays hidden */ }
  }
  ['connecting', 'connect', 'disconnect'].forEach((ev) => remote.addEventListener(ev, () => { paintState(); if (ev !== 'disconnect') setShown(true); }));
  watch();
  window.aviCastWatch = watch;

  // Capture phase: runs before the old click handler, which only knows AirPlay.
  btn.addEventListener('click', async (e) => {
    e.stopImmediatePropagation(); e.preventDefault();
    try {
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
      if (n === 'NotFoundError') { say('לא נמצא מכשיר שידור ברשת'); return; }
      say('שידור לא זמין כרגע');
    }
  }, true);
})();
