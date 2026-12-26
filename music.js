/* Background music in time with the workout. Tracks 1 and 2 have a WORK and a REST layer of the same length and tempo, track 3 (Roll) one file with a lower REST gain (see music/MUSIC.md).
   Both layers always play together from the same moment; only their volumes change. A strong pulse is on every whole second of the loop,
   and every part of a session lasts whole seconds, so once a pulse sits on the start of a part, every "Go" and every repetition lands on one too. */
(function () {
  const PULSE = 1, CUE_AT = 0.05; // seconds. pulses at 0.5, 1.5 ... in the file; a cue sound starts 0.05 s into its file
  // Tracks 1 and 2: two layers (WORK, REST), 48 s loop. Track 3 (Roll): ONE file, one source; REST is the same song at gain 0.63 (a second copy would cost 91 MB more).
  const PLAIN = { lead: 0.04, attack: 0.012, hold: 0.06, release: 0.1, merge: 0.25, eq: 0 }; // ducking: how the music steps back under the voice
  const TRACKS = {
    1: { loop: [0.5, 48.5], duck: PLAIN, cueRate: 1 }, 2: { loop: [0.5, 48.5], duck: PLAIN, cueRate: 1 },
    3: { file: 'music/track-3-roll.m4a', loop: [0.5, 236.5], rest: 0.63, cueRate: 1.0595, duck: { lead: 0.08, attack: 0.025, hold: 0.10, release: 0.25, merge: 0.7, eq: -6 } }
  };
  const LEVEL = { 1: 0.12, 2: 0.25, 3: 0.45 }, FADE = 1, files = n => ({ work: `music/track-${n}-work.m4a`, rest: `music/track-${n}-rest.m4a` }), T = n => TRACKS[n] || TRACKS[1];
  let ctx = null, out = null, low = null, eq = null, cueOut = null, pair = null, bufs = null, bufTrack = 0, loading = null, vol = 2, track = 1, pos = null, dips = 0, layer = 'rest', aligns = 0, failed = null;
  const cues = {}, sounds = [];

  function setup(ac) {
    if (ctx === ac) return; ctx = ac; out = ac.createGain(); low = ac.createGain(); eq = ac.createBiquadFilter(); eq.type = 'peaking'; eq.frequency.value = 1800; eq.Q.value = 0.7; eq.gain.value = 0; cueOut = ac.createGain(); out.gain.value = 0; cueOut.gain.value = LEVEL[vol];
    // eq stays at 0 dB (does nothing) except under the voice on Roll
    out.connect(low).connect(eq).connect(ac.destination); cueOut.connect(ac.destination);
    ['down', 'up', 'go'].forEach(n => fetch(`music/cue-${n}.m4a`).then(r => r.arrayBuffer()).then(a => ac.decodeAudioData(a)).then(b => { cues[n] = b; }).catch(() => {}));
  }
  function load(n) { // decodes only the chosen track (tracks 1, 2: two layers, about 38 MB; Roll: one file, about 91 MB). The old buffers are let go first.
    if (loading && loading.track === n) return loading;
    if (failed && failed.track === n && Date.now() - failed.at < 20000) return Promise.reject(new Error('music failed a moment ago')); // do not download and decode again at every part
    const f = files(n), get = u => fetch(u).then(r => { if (!r.ok) throw new Error('no file'); return r.arrayBuffer(); }).then(a => ctx.decodeAudioData(a));
    if (bufTrack !== n) { bufs = null; bufTrack = 0; } // release the old track before the new one is decoded
    const p = (T(n).file ? get(T(n).file).then(main => ({ work: main, rest: null })) : Promise.all([get(f.work), get(f.rest)]).then(([work, rest]) => ({ work, rest })))
      .then(b => { if (loading === p) { bufs = b; bufTrack = n; failed = null; } return bufs; });
    p.track = n; p.catch(() => { if (loading === p) { loading = null; failed = { track: n, at: Date.now() }; } }); return loading = p;
  }
  const wrap = (x, lp) => lp[0] + ((((x - lp[0]) % (lp[1] - lp[0])) + (lp[1] - lp[0])) % (lp[1] - lp[0]));
  const posAt = t => pair ? wrap(pair.p0 + (t - pair.t0), pair.loop) : pos; // where in the loop the music is at audio time t

  /* Starts the layers at audio time t so that a pulse falls on audio time beat (and so on every whole second after it).
     Keeps as close as it can to where the music was. */
  function start(t, beat, keep) {
    const loop = T(bufTrack).loop, single = !bufs.rest, was = keep != null ? keep : loop[0], k = Math.round(((was - loop[0]) - (t - beat)) / PULSE), p0 = wrap(loop[0] + k * PULSE + (t - beat), loop);
    const n = { t0: t, p0, src: [], g: {}, loop, track: bufTrack, single };
    for (const name of single ? ['work'] : ['work', 'rest']) {
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bufs[name]; s.loop = true; s.loopStart = loop[0]; s.loopEnd = loop[1];
      g.gain.value = single ? (layer === 'work' ? 1 : T(bufTrack).rest) : name === layer ? 1 : 0; s.connect(g).connect(out); s.start(t, p0); n.src.push(s); n.g[name] = g;
    }
    return n;
  }
  function drop(p, t, fade) { if (!p) return; p.src.forEach(s => { try { s.stop(t + fade); } catch (e) { /* */ } }); p.fade = [t, fade]; }
  function curve(up) { const c = new Float32Array(32); for (let i = 0; i < 32; i++) { const x = i / 31; c[i] = up ? Math.sin(x * Math.PI / 2) : Math.cos(x * Math.PI / 2); } return c; } // equal power
  function fades(steps) { // WORK <-> REST: only the volumes move. steps: [layer, from, seconds]
    if (!pair) return; const now = ctx.currentTime;
    if (pair.single) { // Roll: one source, plain linear ramps between 1 (WORK) and 0.63 (REST); no crossfade of two copies
      const g = pair.g.work.gain, rest = T(pair.track).rest, lv = l => l === 'work' ? 1 : rest, v = g.value; let cur = v > (1 + rest) / 2 ? 'work' : 'rest', free = now, from = v;
      g.cancelScheduledValues(now); g.setValueAtTime(v, now);
      for (const [to, t0, len] of steps) {
        if (to === cur) continue; const t = Math.max(t0, free + 0.001); g.setValueAtTime(from, t); g.linearRampToValueAtTime(lv(to), t + len); cur = to; free = t + len; from = lv(to);
      }
      layer = cur; return;
    }
    let cur = pair.g.work.gain.value > pair.g.rest.gain.value ? 'work' : 'rest';
    for (const g of Object.values(pair.g)) { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); }
    let free = now;
    for (const [to, t0, len] of steps) {
      if (to === cur) continue; const t = Math.max(t0, free + 0.001); cur = to; free = t + len;
      for (const [name, g] of Object.entries(pair.g)) { const c = curve(name === to); try { g.gain.setValueCurveAtTime(c, t, len); } catch (e) { g.gain.setValueAtTime(name === to ? 1 : 0, t); } }
    }
    layer = cur;
  }
  function level(to, t, tc) { const g = out.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(to, t, tc); }

  /* the app tells the music about every part of the session:
     beat = audio time of the start of the part (a pulse must be there), work = an exercise, end = audio time when it ends (for the fade to WORK before Go) */
  async function follow(ac, o) {
    setup(ac); track = o.track; vol = o.vol; const me = follow.n = (follow.n || 0) + 1;
    if (!bufs || bufTrack !== track) { if (pair) { drop(pair, ctx.currentTime, 0.1); pair = null; } pos = null; try { await load(track); } catch (e) { return; } if (me !== follow.n) return; }
    const t = ctx.currentTime, off = pair ? Math.abs(((posAt(o.beat) - pair.loop[0]) % PULSE + PULSE) % PULSE) : 1;
    if (!pair || (off > 0.003 && off < PULSE - 0.003)) { // (re)start, in time with this part
      const keep = pair ? posAt(Math.max(t, o.beat)) : pos, old = pair, at = Math.max(t + 0.03, Math.min(o.beat, t + 0.03)); layer = o.work ? 'work' : 'rest';
      pair = start(at, o.beat, keep); aligns++;
      if (old) { drop(old, at, 0.06); Object.values(old.g).forEach(g => { g.gain.cancelScheduledValues(at); g.gain.setValueAtTime(g.gain.value, at); g.gain.linearRampToValueAtTime(0, at + 0.06); }); }
      level(LEVEL[vol], at, old ? 0.02 : 0.15);
    } else level(LEVEL[vol], t, 0.08);
    const at = Math.max(t + 0.005, o.beat), late = at - o.beat > 0.2; // late: a tap, not the timer; then the change is quick
    if (o.work) fades([['work', at, late ? 0.25 : 0.4], ['rest', o.end, FADE]]); else fades([['rest', at, FADE], ...(o.end - at > 2 * FADE + 0.5 ? [['work', o.end - FADE, FADE]] : [])]);
  }
  function pause() { follow.n = (follow.n || 0) + 1; if (!pair) return; const t = ctx.currentTime; pos = posAt(t); level(0, t, 0.03); drop(pair, t, 0.15); pair = null; stopCues(); }
  function stop() { follow.n = (follow.n || 0) + 1; if (pair) { const t = ctx.currentTime; level(0, t, 0.2); drop(pair, t, 0.8); pair = null; } pos = null; stopCues(); }
  function volume(level2) { vol = level2; if (!ctx) return; cueOut.gain.setTargetAtTime(LEVEL[vol], ctx.currentTime, 0.05); if (pair) out.gain.setTargetAtTime(LEVEL[vol], ctx.currentTime, 0.08); }

  // a cue sound on a beat. name: down, up, go. soft: the voice speaks at the same moment
  function accent(name, at, soft) {
    if (!pair || !cues[name]) return false; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = cues[name]; g.gain.value = soft ? 0.45 : 1;
    s.connect(g).connect(cueOut); s.playbackRate.value = T(bufTrack).cueRate; s.start(Math.max(at, ctx.currentTime), CUE_AT); sounds.push(s); if (sounds.length > 40) sounds.shift(); return true;
  }
  function stopCues() { sounds.forEach(s => { try { s.stop(); } catch (e) { /* */ } }); sounds.length = 0; }
  // quieter music under words and beeps: list of [from, to, how loud] on the audio clock; null = back to full now
  function duckAt(list) {
    if (!low) return; const t = ctx.currentTime, g = low.gain, D = T(pair ? pair.track : track).duck, e = eq.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); e.cancelScheduledValues(t); e.setValueAtTime(e.value, t);
    if (!list) { g.setTargetAtTime(1, t, 0.05); e.setTargetAtTime(0, t, 0.05); stopCues(); return; }
    const spans = list.slice().sort((a, b) => a[0] - b[0]), merged = [];
    for (const [a, b, d] of spans) { const m = merged[merged.length - 1]; if (m && a <= m[1] + D.merge) { m[1] = Math.max(m[1], b); m[2] = Math.min(m[2], d); } else merged.push([a, b, d]); }
    for (const [a, b, d] of merged) { dips++; g.setTargetAtTime(d, Math.max(t, a - D.lead), D.attack); g.setTargetAtTime(1, b + D.hold, D.release); if (D.eq) { e.setTargetAtTime(D.eq, Math.max(t, a - D.lead), D.attack); e.setTargetAtTime(0, b + D.hold, D.release); } }
    if (!D.eq && e.value !== 0) e.setTargetAtTime(0, t, 0.05); // after a switch from Roll to another track: the dip is gone
  }
  const state = () => ({ bytes: bufs ? [bufs.work, bufs.rest].filter(Boolean).reduce((a, b) => a + b.length * b.numberOfChannels * 4, 0) : 0, playing: !!pair, track: bufTrack, vol, dips, aligns, layer, level: out ? out.gain.value : 0, duck: low ? low.gain.value : 1, at: pair ? posAt(ctx.currentTime) : pos, t0: pair && pair.t0, p0: pair && pair.p0, gains: pair ? [pair.g.work.gain.value, pair.g.rest ? pair.g.rest.gain.value : null] : null, eq: eq ? eq.gain.value : 0, cues: Object.keys(cues), context: ctx ? ctx.state : 'none', loop: pair ? [pair.src[0].loopStart, pair.src[0].loopEnd] : null });
  window.MUSIC = { follow, pause, stop, volume, accent, duckAt, state, posAt, get LOOP() { return (pair ? pair.loop : T(track).loop).slice(); }, TRACKS };
})();
