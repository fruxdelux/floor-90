/* Slots for the files that are made outside the app: four short bathroom clips and a few sounds.
   A slot with no file is simply skipped: nothing is shown, nothing waits, nothing breaks. Put the file in place and it is used (and kept for offline use after the next version change).
   Clips (video, mp4 H.264 + AAC, portrait 9:16, about 720x1280):  clips/am-start.mp4  clips/pm-start.mp4  clips/am-end.mp4  clips/pm-end.mp4
   If the voice and sound come as separate audio, they go next to the clip:  audio/clip-am-start.m4a  (played with the picture; the clip is then muted)
   Sounds for the app-open scene:  audio/intro.m4a (at the start)  audio/intro-pump.m4a (at the pump, 2 s in).   See media/README.md. */
(function (root) {
  const doc = root.document;
  const CLIPS = {
    'am-start': { src: 'clips/am-start.mp4', say: 'Let’s crack the morning.', when: 'morning workout opened' },
    'pm-start': { src: 'clips/pm-start.mp4', say: 'Let’s rock the evening.', when: 'evening workout opened' },
    'am-end': { src: 'clips/am-end.mp4', say: 'Let’s start the day rocking!', when: 'morning workout finished' },
    'pm-end': { src: 'clips/pm-end.mp4', say: 'We will grow stronger in the night.', when: 'evening workout finished' }
  };
  const SOUNDS = { intro: 'audio/intro.m4a', 'intro-pump': 'audio/intro-pump.m4a' }; // where each sound lives when it exists
  // media/slots.json says which files have been delivered: { "clips": ["am-start", ...], "audio": ["intro", "clip-am-start", ...] }. Nothing is requested that is not listed, so a missing file costs nothing and shows no error.
  let have = { clips: [], audio: [], jingles: [] }, failed = new Set(), enabled = () => true, soundOn = () => true, now = null;
  const slots = typeof fetch === 'function' ? fetch('media/slots.json').then(r => r.ok ? r.json() : null).then(j => { if (j && Array.isArray(j.clips) && Array.isArray(j.audio)) have = { clips: j.clips.filter(x => CLIPS[x]), audio: j.audio.filter(x => /^[a-z-]+$/.test(x)), jingles: (Array.isArray(j.jingles) ? j.jingles : []).filter(f => /^(am|pm)-start-jingle\.(m4a|mp3|ogg|wav)$/.test(f)) }; }).catch(() => {}) : Promise.resolve();
  const audioSrc = n => SOUNDS[n] || (n.startsWith('clip-') && CLIPS[n.slice(5)] ? `audio/${n}.m4a` : '');
  /* a sound from the sound slots; silent when there is no file, when sound is off, or when the phone does not allow sound without a tap */
  function sound(name) {
    let a = null, stopped = false; const h = { stop() { stopped = true; try { a && a.pause(); } catch (e) { /* */ } } };
    slots.then(() => { const src = audioSrc(name); if (stopped || !src || !have.audio.includes(name) || !soundOn() || typeof Audio !== 'function') return; try { a = new Audio(src); a.volume = 0.9; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* */ } });
    return h;
  }
  /* clip(name, cb): shows the clip over whatever is on screen, once it is ready. The app behind does not wait. cb runs when it ends or is skipped; it does not run when there is no clip. */
  /* Jingles (v6.1 slot): a short sound for the start of a workout, played together with the bathroom clip. To fill it: put jingles/am-start-jingle.m4a (and/or pm-start-jingle.m4a; .mp3 .ogg .wav also work) in the folder and list the file name in media/slots.json: "jingles": ["am-start-jingle.m4a"]. Not listed or missing = nothing plays and nothing is requested. Timing and level: change JINGLE. */
  /* v6.3: the jingle and the clip start at the SAME moment (clipAtMs = 0 for am and pm; both are loaded first, then both are started together). clipAtMs is how many ms the clip starts AFTER the jingle (v6.2 had 4000 / 4800 = jingle first); change it per period here, nothing else needs touching. Needs the quiet "under the clip" jingle files, the old ones would drown the voice. Level 0.9 (0.7 if too loud, never higher). If the clip never shows (error or too slow) the jingle is stopped, so it can never run into the app's own voice line. */
  const JINGLE = { volume: 0.9, clipAtMs: { am: 0, pm: 0 }, startWaitMs: 1500 };
  function jingle(name) {
    const f = have.jingles.find(x => x.startsWith(name + '-jingle.')); if (!f || !enabled() || !soundOn() || typeof Audio !== 'function') return null;
    const a = new Audio('jingles/' + f); a.volume = JINGLE.volume; a.preload = 'auto'; let done = false, res; // ready: true when loaded, false when it failed or is too slow; play() starts it, the clip decides when
    const j = { a, ready: new Promise(r => { res = r; }), play() { if (done) return; try { const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* */ } }, stop() { if (done) return; done = true; try { a.pause(); } catch (e) { /* */ } res(false); } };
    a.addEventListener('canplaythrough', () => res(true), { once: true }); a.addEventListener('error', () => res(false)); setTimeout(() => res(false), JINGLE.startWaitMs);
    return j;
  }
  function clip(name, cb) {
    const c = CLIPS[name]; if (!c || !enabled() || now || !doc || typeof doc.createElement !== 'function') return false; let jg = jingle(name);
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) { jg && jg.stop(); return false; }
    if (!have.clips.includes(name)) { jg && jg.stop(); return false; } // no file delivered for this slot: nothing happens
    const v = doc.createElement('video'); v.className = 'clipvideo'; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = c.src;
    const a = typeof Audio === 'function' && have.audio.includes('clip-' + name) ? new Audio(`audio/clip-${name}.m4a`) : null; let audioOk = false, shown = false, over = false, go = 0; const el = doc.createElement('div');
    el.className = 'clip'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', c.say);
    const stop = ended => { if (over) return; over = true; if (!shown) failed.add(name); /* never shown (error or too slow): the app's own voice line says it instead */ clearTimeout(timer); clearTimeout(go); jg && jg.stop(); try { v.pause(); a && a.pause(); } catch (e) { /* */ } v.removeAttribute('src'); try { v.load(); } catch (e) { /* */ } el.remove(); now = null; doc.removeEventListener('keydown', key); if (shown && cb) cb(ended); };
    const key = e => { if (e.key === 'Escape') stop(false); };
    const show = () => {
      if (over || shown) return; shown = true; el.append(v); el.insertAdjacentHTML('beforeend', `<p class="say" aria-live="polite">${c.say}</p><button class="skip" type="button">Skip</button>`);
      el.addEventListener('click', () => stop(false)); doc.addEventListener('keydown', key); doc.body.append(el); el.querySelector('.skip').focus({ preventScroll: true });
      v.muted = audioOk; clearTimeout(timer); const begin = () => { if (over) return; const first = jg && (JINGLE.clipAtMs[name.slice(0, 2)] || 0) > 0; if (jg && !first) jg.play(); /* together: the jingle and the clip start in the same breath */ if (first) { jg.play(); go = setTimeout(playClip, JINGLE.clipAtMs[name.slice(0, 2)]); } else playClip(); }, playClip = () => { if (over) return; const p = v.play(); if (p && p.catch) p.catch(() => { v.muted = true; v.play().catch(() => stop(false)); }); if (audioOk) { a.currentTime = 0; a.play().catch(() => {}); } };
      if (!jg) begin(); else jg.ready.then(ok => { if (over) return; if (!ok) jg.stop(); begin2(ok); }); // jingle too slow or broken: the clip goes on without it
      function begin2(ok) { if (!ok) jg = null; begin(); }
    };
    const timer = setTimeout(() => stop(false), 4000); // not ready in 4 s: forget it
    v.addEventListener('error', () => { over || stop(false); }); v.addEventListener('ended', () => stop(true)); v.addEventListener('canplay', show, { once: true });
    if (a) { a.preload = 'auto'; a.addEventListener('canplaythrough', () => { audioOk = true; }, { once: true }); a.addEventListener('error', () => { audioOk = false; }); }
    now = { name, stop };
    return true;
  }
  root.MEDIA = { JINGLE, CLIPS, SOUNDS, slots, has: n => !!CLIPS[n] && enabled() && have.clips.includes(n) && !failed.has(n) && !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches), /* a clip will play for this slot */ get have() { return have; }, clip, check(n) { /* quiet test that the file can be fetched; if not, has(n) turns false and the voice line is used */ if (typeof fetch !== 'function' || !CLIPS[n] || !have.clips.includes(n) || failed.has(n)) return; fetch(CLIPS[n].src).then(r => { if (!r.ok) failed.add(n); if (r.body && r.body.cancel) r.body.cancel(); }).catch(() => failed.add(n)); }, sound, say: n => (CLIPS[n] || {}).say || '', stop: () => now && now.stop(false), get playing() { return !!now; }, configure(o) { if (o.enabled) enabled = o.enabled; if (o.sound) soundOn = o.sound; } };
  if (typeof module !== 'undefined') module.exports = root.MEDIA;
})(typeof self !== 'undefined' ? self : globalThis);
