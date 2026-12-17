/* Background music. The whole file is fetched and decoded once, then looped by Web Audio, so there is no gap. */
(function () {
  const TRACKS = { 1: { file: 'music/track-1.m4a', loop: [0.5, 96.5] }, 2: { file: 'music/track-2.m4a', loop: [0.5, 100.5] } }; // loop points in seconds, see music/MUSIC.md
  const LEVEL = { 1: 0.12, 2: 0.25, 3: 0.45 };
  let ctx = null, out = null, low = null, src = null, bufTrack = 0, loading = null, want = null, pos = 0, since = 0, vol = 2, dips = 0;
  const until = { beep: 0, voice: 0 }; // when each of them no longer needs quiet music

  function fetchTrack(track) {
    if (loading && loading.track === track) return loading;
    const p = fetch(TRACKS[track].file).then(r => { if (!r.ok) throw new Error('no file'); return r.arrayBuffer(); }).then(a => ctx.decodeAudioData(a));
    p.track = track; p.catch(() => { if (loading === p) loading = null; }); return loading = p;
  }
  async function play(ac, track, level) { // also used to continue after a pause
    if (!ac) return;
    if (ctx !== ac) { ctx = ac; out = ac.createGain(); low = ac.createGain(); out.gain.value = 0; out.connect(low).connect(ac.destination); }
    vol = level; const me = want = { track };
    if (src && bufTrack === track) { out.gain.setTargetAtTime(LEVEL[vol], ctx.currentTime, 0.08); return; }
    if (src) halt(0.1); if (bufTrack !== track) pos = 0;
    let b; try { b = await fetchTrack(track); } catch (e) { return; } // no music is better than no workout
    if (want !== me || src) return;
    bufTrack = track; src = ctx.createBufferSource(); src.buffer = b; src.loop = true; const [from, to] = TRACKS[track].loop; src.loopStart = from; src.loopEnd = to;
    const t = ctx.currentTime;
    src.connect(out); src.start(t, from + pos % (to - from)); since = t;
    out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(0, t); out.gain.setTargetAtTime(LEVEL[vol], t, 0.15);
  }
  function halt(fade) {
    if (!src) return; const t = ctx.currentTime; pos += t - since;
    out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, fade / 4); src.stop(t + fade); src = null;
  }
  const pause = () => { want = null; halt(0.12); };
  const stop = () => { want = null; halt(0.8); pos = 0; };
  function volume(level) { vol = level; if (src) out.gain.setTargetAtTime(LEVEL[vol], ctx.currentTime, 0.08); }
  function duck(seconds, who = 'beep') { // about 8 dB quieter under a beep, 12 dB under the voice, then softly back. 0 seconds = finished
    if (!src) return; const t = ctx.currentTime; if (!seconds && until[who] <= t) return; if (seconds) dips++;
    until[who] = seconds ? t + seconds + 0.08 : t; const end = Math.max(until.beep, until.voice);
    low.gain.cancelScheduledValues(t); if (end > t) low.gain.setTargetAtTime(until.voice > t ? 0.25 : 0.4, t, 0.01); low.gain.setTargetAtTime(1, end, 0.1);
  }
  const state = () => ({ playing: !!src, track: bufTrack, vol, dips, level: out ? out.gain.value : 0, duck: low ? low.gain.value : 1, at: src ? pos + ctx.currentTime - since : pos, loop: !!src && src.loop, ends: src && [src.loopStart, src.loopEnd], context: ctx ? ctx.state : 'none' });
  window.MUSIC = { play, pause, stop, volume, duck, state };
})();
