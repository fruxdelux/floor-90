/* Background music in time with the workout. Each track has a WORK and a REST layer of the same length and tempo (see music/MUSIC.md).
   Both layers always play together from the same moment; only their volumes change. A strong pulse is on every whole second of the loop,
   and every part of a session lasts whole seconds, so once a pulse sits on the start of a part, every "Go" and every repetition lands on one too. */
(function () {
  const LOOP = [0.5, 48.5], PULSE = 1, CUE_AT = 0.05; // seconds. pulses at 0.5, 1.5 ... in the file; a cue sound starts 0.05 s into its file
  const LEVEL = { 1: 0.12, 2: 0.25, 3: 0.45 }, FADE = 1, files = n => ({ work: `music/track-${n}-work.m4a`, rest: `music/track-${n}-rest.m4a` });
  let ctx = null, out = null, low = null, cueOut = null, pair = null, bufs = null, bufTrack = 0, loading = null, vol = 2, track = 1, pos = null, dips = 0, layer = 'rest', aligns = 0;
  const cues = {}, sounds = [];

  function setup(ac) {
    if (ctx === ac) return; ctx = ac; out = ac.createGain(); low = ac.createGain(); cueOut = ac.createGain(); out.gain.value = 0; cueOut.gain.value = LEVEL[vol];
    out.connect(low).connect(ac.destination); cueOut.connect(ac.destination);
    ['down', 'up', 'go'].forEach(n => fetch(`music/cue-${n}.m4a`).then(r => r.arrayBuffer()).then(a => ac.decodeAudioData(a)).then(b => { cues[n] = b; }).catch(() => {}));
  }
  function load(n) { // decodes only the chosen track: two layers, about 38 MB
    if (loading && loading.track === n) return loading;
    const f = files(n), get = u => fetch(u).then(r => { if (!r.ok) throw new Error('no file'); return r.arrayBuffer(); }).then(a => ctx.decodeAudioData(a));
    const p = Promise.all([get(f.work), get(f.rest)]).then(([work, rest]) => { if (loading === p) { bufs = { work, rest }; bufTrack = n; } return bufs; });
    p.track = n; p.catch(() => { if (loading === p) loading = null; }); if (bufTrack !== n) bufs = null; return loading = p;
  }
  const wrap = x => LOOP[0] + ((((x - LOOP[0]) % 48) + 48) % 48);
  const posAt = t => pair ? wrap(pair.p0 + (t - pair.t0)) : pos; // where in the loop the music is at audio time t

  /* Starts the layers at audio time t so that a pulse falls on audio time beat (and so on every whole second after it).
     Keeps as close as it can to where the music was. */
  function start(t, beat, keep) {
    const was = keep != null ? keep : LOOP[0], k = Math.round(((was - LOOP[0]) - (t - beat)) / PULSE), p0 = wrap(LOOP[0] + k * PULSE + (t - beat));
    const n = { t0: t, p0, src: [], g: {} };
    for (const name of ['work', 'rest']) {
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bufs[name]; s.loop = true; s.loopStart = LOOP[0]; s.loopEnd = LOOP[1];
      g.gain.value = name === layer ? 1 : 0; s.connect(g).connect(out); s.start(t, p0); n.src.push(s); n.g[name] = g;
    }
    return n;
  }
  function drop(p, t, fade) { if (!p) return; p.src.forEach(s => { try { s.stop(t + fade); } catch (e) { /* */ } }); p.fade = [t, fade]; }
  function curve(up) { const c = new Float32Array(32); for (let i = 0; i < 32; i++) { const x = i / 31; c[i] = up ? Math.sin(x * Math.PI / 2) : Math.cos(x * Math.PI / 2); } return c; } // equal power
  function fades(steps) { // WORK <-> REST: only the volumes move, equal power. steps: [layer, from, seconds]
    if (!pair) return; const now = ctx.currentTime; let cur = pair.g.work.gain.value > pair.g.rest.gain.value ? 'work' : 'rest';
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
    if (!bufs || bufTrack !== track) { if (pair) { drop(pair, ctx.currentTime, 0.1); pair = null; pos = null; } try { await load(track); } catch (e) { return; } if (me !== follow.n) return; }
    const t = ctx.currentTime, off = pair ? Math.abs(((posAt(o.beat) - LOOP[0]) % PULSE + PULSE) % PULSE) : 1;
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
    s.connect(g).connect(cueOut); s.start(Math.max(at, ctx.currentTime), CUE_AT); sounds.push(s); if (sounds.length > 40) sounds.shift(); return true;
  }
  function stopCues() { sounds.forEach(s => { try { s.stop(); } catch (e) { /* */ } }); sounds.length = 0; }
  // quieter music under words and beeps: list of [from, to, how loud] on the audio clock; null = back to full now
  function duckAt(list) {
    if (!low) return; const t = ctx.currentTime, g = low.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    if (!list) { g.setTargetAtTime(1, t, 0.05); stopCues(); return; }
    const spans = list.slice().sort((a, b) => a[0] - b[0]), merged = [];
    for (const [a, b, d] of spans) { const m = merged[merged.length - 1]; if (m && a <= m[1] + 0.25) { m[1] = Math.max(m[1], b); m[2] = Math.min(m[2], d); } else merged.push([a, b, d]); }
    for (const [a, b, d] of merged) { dips++; g.setTargetAtTime(d, Math.max(t, a - 0.04), 0.012); g.setTargetAtTime(1, b + 0.06, 0.1); }
  }
  const state = () => ({ bytes: bufs ? [bufs.work, bufs.rest].reduce((a, b) => a + b.length * b.numberOfChannels * 4, 0) : 0, playing: !!pair, track: bufTrack, vol, dips, aligns, layer, level: out ? out.gain.value : 0, duck: low ? low.gain.value : 1, at: pair ? posAt(ctx.currentTime) : pos, t0: pair && pair.t0, p0: pair && pair.p0, gains: pair ? [pair.g.work.gain.value, pair.g.rest.gain.value] : null, cues: Object.keys(cues), context: ctx ? ctx.state : 'none', loop: pair ? [pair.src[0].loopStart, pair.src[0].loopEnd] : null });
  window.MUSIC = { follow, pause, stop, volume, accent, duckAt, state, posAt, LOOP };
})();
