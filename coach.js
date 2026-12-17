/* The sound of a workout: one clock, the recorded voice and the beeps.
   The clock runs on the audio hardware (ac.currentTime) while sound works, so words, beeps and music stay together to the sample and never drift.
   When the audio clock stops (no sound device, phone call), it carries on with the normal page clock without a jump. */
(function () {
  let spans = [];
  let ac = null, mode = '', off = 0, last = 0, lastA = -1, lastAP = 0, bin = null, binLoad = null, live = [], beepOut = null;
  const cache = new Map(), wanted = new Set(), list = () => window.VOICE_CLIPS.list;
  const log = window.COACH_LOG || null; // tests read what was planned

  function context() { // only after a tap: phones keep sound locked until then
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); ac.onstatechange = () => { if (api.onchange) api.onchange(ac.state); }; } catch (e) { ac = null; } }
    if (ac && ac.state !== 'running' && ac.state !== 'closed') ac.resume().catch(() => {}); return ac;
  }
  function now() { // seconds; never goes backwards
    const p = performance.now() / 1000; let v;
    if (ac && ac.state === 'running') { const a = ac.currentTime; if (a !== lastA) { lastA = a; lastAP = p; } }
    if (ac && ac.state === 'running' && p - lastAP < 0.4) { if (mode !== 'a') { off = last - lastA - Math.min(p - lastAP, 0.05); mode = 'a'; } v = lastA + off + Math.min(p - lastAP, 0.05); } // the audio clock moves in small steps; fill them in
    else { if (mode !== 'p') { off = last - p; mode = 'p'; } v = p + off; }
    return last = Math.max(last, v);
  }
  const audio = t => mode === 'a' ? t - off : ac.currentTime + (t - now()); // play-clock seconds -> audio seconds
  const onAudio = () => !!ac && ac.state === 'running' && mode === 'a';

  /* ---------- the recorded voice ---------- */
  function fetchBin() { return binLoad || (binLoad = fetch(window.VOICE_CLIPS.file).then(r => { if (!r.ok) throw new Error('voice'); return r.arrayBuffer(); }).then(b => (bin = b)).catch(e => { binLoad = null; throw e; })); }
  async function load(texts) { // decodes only the clips of this session (a few MB), keeps them while the app is open
    if (!ac) return false; texts.forEach(t => wanted.add(t));
    try { await fetchBin(); } catch (e) { return false; }
    await Promise.all(texts.filter(t => !cache.has(t) && list()[t]).map(t => { const [a, n] = list()[t], p = ac.decodeAudioData(bin.slice(a, a + n)).catch(() => null); p.then(b => { p.done = b; }); cache.set(t, p); return p; }));
    return true;
  }
  const clip = t => { const c = cache.get(t); return c && c.done; };
  const ready = texts => texts.every(t => clip(t) || !list()[t]); // true when every clip is decoded

  /* ---------- beeps, as before but placed on the audio clock ---------- */
  const TONES = { tick: [[660, 0.09]], go: [[990, 0.35]], rest: [[520, 0.2], [390, 0.3, 0.2]], side: [[780, 0.15], [780, 0.15, 0.22]], end: [[523, 0.3], [659, 0.3, 0.2], [784, 0.3, 0.4]], part0: [[330, 0.08, 0, 0.18]], part1: [[392, 0.08, 0, 0.18]], part2: [[494, 0.08, 0, 0.18]] };
  function beep(name, at, soft) {
    const out = []; if (!beepOut) { beepOut = ac.createGain(); beepOut.connect(ac.destination); }
    for (const [f, len, d = 0, vol = 0.25] of TONES[name]) { const t = at + d, o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(soft ? vol * 0.35 : vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g).connect(beepOut); o.start(t); o.stop(t + len); out.push(o); }
    return out;
  }
  const BEEPLEN = { tick: 0.12, go: 0.4, rest: 0.55, side: 0.4, end: 0.8, part0: 0.1, part1: 0.1, part2: 0.1 };

  /* events from GUIDE.plan(); base = play-clock time of the start of the part. Words already past are left out, a lead word comes at once */
  function run(events, base, o = {}) {
    if (!ac || !onAudio()) { if (log) log.push({ skip: events.length, at: now() }); return; }
    const t0 = ac.currentTime + 0.02, ducks = [];
    for (const e of events) {
      let at = audio(base + e.at); if (at < t0 - 0.15 && !e.lead) continue; at = Math.max(at, t0);
      if (e.say) { const b = clip(e.say); if (!b) { if (log) log.push({ missing: e.say }); continue; } const s = ac.createBufferSource(); s.buffer = b; s.connect(voiceOut()); s.start(at); s.end = at + b.duration; live.push(s); ducks.push([at, at + b.duration, e.pri >= 2 || e.dur > 0.9 ? 0.3 : 0.5]); if (log) log.push({ say: e.say, at, dur: b.duration }); }
      else if (e.beep) { const accent = o.accent && o.accent(e, at); if (accent && log) log.push({ accent: e.beep, at }); if (!accent && !e.only && o.beeps) { live.push(...beep(e.beep, at, e.soft).map(x => Object.assign(x, { end: at + 1 }))); ducks.push([at, at + BEEPLEN[e.beep], 0.4]); if (log) log.push({ beep: e.beep, at }); } }
    }
    const n = ac.currentTime; live = live.filter(s => !(s.end < n)); spans = spans.filter(d => d[1] > n).concat(ducks); if (window.MUSIC) MUSIC.duckAt(spans);
  }
  let vOut = null; const voiceOut = () => { if (!vOut) { vOut = ac.createGain(); vOut.gain.value = 1; vOut.connect(ac.destination); } return vOut; };
  function hush() { // silence at once: everything still waiting is dropped
    if (log && live.length) log.push({ hush: 1, at: ac ? ac.currentTime : 0 });
    for (const s of live) { try { s.stop(); } catch (e) { /* not started */ } } live = []; spans = []; if (window.MUSIC) MUSIC.duckAt(null);
  }
  function test(done) { // "Test voice" in More
    context(); now(); const t = ['Next: Push-up.', 'Ten reps.', 'Three.', 'Two.', 'One.', 'Go!'];
    load(t).then(ok => { const wait = () => ready(t) ? go() : setTimeout(wait, 30); const go = () => { hush(); let at = 0; run(t.map((s, i) => { const e = { at, say: s, pri: 3 }; at += i < 1 ? GUIDE.len(s) + 0.12 : i < 2 ? 1.2 : 1; return e; }), now() + 0.1); done(true); }; if (!ok || !onAudio()) return done(false); wait(); });
  }
  const api = { get live() { return ac ? live.filter(s => !(s.end < ac.currentTime)).length : 0; }, context, now, audio, onAudio, load, ready, run, hush, test, get ac() { return ac; } };
  window.COACH = api;
})();
