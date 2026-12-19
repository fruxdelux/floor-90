/* When the figure moves. phase() is the one place that knows where in an exercise we are: the counter and the figure both use it. */
(function (root) {
  const F0 = root.FIGURES || require('./figures.js'), P = root.PROGRAM || require('./program.js');
  const F = { get: id => { const f = F0.get(id), p = root.POSES && root.POSES.get(id); return p ? Object.assign({}, f, { b: p.b ? 1 : 0, cap: p.cap || f.cap, circle: p.circle || f.circle }) : f; }, hasAlt: id => F0.hasAlt(id) }; // labels from figures.js, the movement from poses.js
  const ease = x => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, x)))) / 2;
  const breath = t => Math.sin(t * 2 * Math.PI / 4.5); // one calm breath every 4.5 seconds
  const STEP = 0.9, TURN = 3; // seconds for one marching step, one arm circle or half a cat/reach

  // t = seconds since the exercise started -> side, change of side, repetition, part of it (0 first, 1 hold, 2 last)
  function phase(st, t) {
    const e = P.look(st.id), one = (st.work - (e.sides === 2 ? P.SWITCH : 0)) / e.sides, out = { one, side: 0, t };
    if (e.sides === 2 && t >= one) { out.side = 1; if (t < one + P.SWITCH) return Object.assign(out, { change: true, x: t - one, left: one + P.SWITCH - t }); out.t = t - one - P.SWITCH; }
    if (st.reps) {
      const len = st.tempo[0] + st.tempo[1] + st.tempo[2], rep = Math.min(st.reps - 1, Math.floor(out.t / len + 1e-9)); let x = out.t - rep * len, k = 0;
      while (k < 2 && x >= st.tempo[k] - 1e-9) { x -= st.tempo[k]; k++; }
      Object.assign(out, { rep, k, x: Math.max(0, x), len });
    }
    return out;
  }
  function moving(id, t, total) { // warm-up moves at their own pace
    const d = F.get(id);
    if (d.circle) { const half = total ? total / 2 : 1e9, back = t > half, g = (back ? 2 * half - t : t) / TURN; return { p: g, label: back ? 'Now the other way' : d.cap.a }; }
    if (id.startsWith('cat')) { const n = Math.floor(t / TURN) % 2, x = ease(t % TURN / TURN); return { p: n ? 1 - x : x, label: n ? d.cap.a : d.cap.b }; }
    if (id.startsWith('open')) { const x = t % (2 * TURN) / TURN; return { p: ease(x < 1 ? x : 2 - x), rep: Math.floor(t / (2 * TURN)), label: x < 1 ? d.cap.b : d.cap.a }; }
    const rep = Math.floor(t / STEP); return { p: ease(2 * (t / STEP - rep) < 1 ? 2 * (t / STEP - rep) : 2 - 2 * (t / STEP - rep)), rep, label: rep % 2 ? d.cap.b : d.cap.a };
  }
  // during the exercise: follows the tempo of the plan exactly
  function work(st, t) {
    const e = P.look(st.id), d = F.get(st.id), ph = phase(st, t), side = ph.side;
    if (ph.change) return { p: 0, side: ph.x < 0.5 ? 0 : 1, fade: ph.x < 0.5 ? 1 - ph.x / 0.5 : Math.min(1, (ph.x - 0.5) / 0.5), label: 'Change side' };
    if (st.reps) return { p: ph.k === 1 ? 1 : ph.k ? 1 - ease(ph.x / st.tempo[2]) : ease(ph.x / st.tempo[0]), side, rep: ph.rep, label: e.cue[ph.k] };
    if (e.type === 'move') return moving(st.id, ph.t, st.sec);
    if (e.half) { const h = ph.one / 2, dt = ph.t - h; return { p: 0, side: dt >= 0 ? 1 : 0, fade: Math.min(1, Math.abs(dt) / 0.5), breath: breath(ph.t), label: Math.abs(dt) < 1.5 ? 'Change side' : 'Hold' }; } // one knee, then the other
    return { p: d.b ? ease(ph.t / 1.6) : 0, side, breath: breath(ph.t), label: d.b && ph.t < 1.6 ? d.cap.b : 'Hold' };
  }
  // rest, how-to: a calm loop. Exercises with two sides show one side, fade, then the other
  function loop(id, t) {
    const e = P.look(id), d = F.get(id); if (e.type === 'move') return moving(id, t);
    const len = d.b ? (e.type === 'hold' ? 8.5 : 5) : 6, turn = e.sides === 2 || e.half ? (d.b ? 2 : 1) * len : 0, n = turn ? Math.floor(t / turn) : 0, u = turn ? t - n * turn : t, rep = Math.floor(u / len), x = u - rep * len, s = { side: n % 2, rep, p: 0, label: 'Hold', breath: 0 };
    if (turn) { s.fade = Math.min(1, (turn - u) / 0.4, n ? u / 0.4 : 1); s.which = n % 2 ? 'Other side' : 'One side'; }
    if (!d.b) return Object.assign(s, { breath: breath(t) });
    const a = 0.7, b = a + 1.6, c = len - 2.1, f = len - 0.5, cue = e.cue || [d.cap.b, 'Hold', 'Down'];
    if (x < a || x >= f) s.label = d.cap.a; else if (x < b) { s.p = ease((x - a) / 1.6); s.label = cue[0]; } else if (x < c) { s.p = 1; s.label = cue[1]; if (e.type === 'hold') s.breath = breath(x - b); } else { s.p = 1 - ease((x - c) / 1.6); s.label = cue[2]; }
    return s;
  }
  function calm(id, s, t) { // "reduce motion" on the phone: only still pictures, changed with the step
    const r = Object.assign({}, s, { breath: 0, fade: 1 }), d = F.get(id);
    if (d.circle) r.p = 0.42; else if (id.startsWith('march')) { r.p = 1; r.rep = Math.floor(t / 2); r.label = r.rep % 2 ? d.cap.b : d.cap.a; } else r.p = s.p >= 0.5 ? 1 : 0;
    return r;
  }

  /* ---------- on the page ---------- */
  // One drawing surface for the workout and one for the how-to sheet, kept and moved between screens: the 3D man (WebGL), or the 2D man
  // when WebGL is missing, broken or too slow on this phone. At most 30 pictures a second, and only when the picture changes.
  const slow = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const PREF = 'floor90-figure'; let mode = (() => { try { return localStorage.getItem(PREF) || ''; } catch (e) { return ''; } })(); // '' = 3D, 'low' = 3D cheaper, '2d'
  const ORBIT_SEC = 24; let orbitOn = true; // seconds for one walk round him; the owner can turn it off in More
  const pool = {}, times = []; let shown = [], frame = 0, last = 0, ready = false;
  if (root.MAN && mode !== '2d') root.MAN.load().then(() => { ready = true; shown.forEach(m => { m.r = null; m.key = ''; }); kick(); }).catch(() => setMode('2d'));
  function setMode(m) { times.length = 0; skip = 3; mode = m; try { localStorage.setItem(PREF, m); } catch (e) { /* */ } for (const k in pool) { pool[k].r && pool[k].r.lose(); delete pool[k]; } shown.forEach(x => { x.r = null; x.key = ''; }); }
  function surface(kind) { // a canvas with its renderer, made once per kind
    let p = pool[kind]; if (p && !(p.r && p.r.lost)) return p;
    const canvas = document.createElement('canvas'); canvas.className = 'man'; let r = null;
    if (mode !== '2d' && ready && root.MAN) { try { r = root.MAN.create(canvas, mode === 'low' ? 'low' : 'high'); } catch (e) { r = null; } }
    if (!r && (mode === '2d' || !root.MAN || ready || !root.MAN.create)) r = root.FLAT.create(canvas);
    return pool[kind] = { canvas, r };
  }
  // clock() returns { t, st } while the exercise runs and { t } for the calm loop
  function mount(el, id, clock) {
    const t0 = performance.now(), kind = el.closest('dialog') ? 'sheet' : 'main';
    el.classList.remove('two', 'beside'); el.innerHTML = '<div class="step"><b></b><small></small></div><div class="stage"></div>';
    const m = { el, id, kind, box: el.closest('dialog'), clock: clock || (() => ({ t: (performance.now() - t0) / 1000 })), stage: el.querySelector('.stage'), b: el.querySelector('.step b'), small: el.querySelector('.step small'), key: '' };
    shown = shown.filter(x => x.el !== el && x.el.isConnected && x.kind !== kind); shown.push(m); paint(m); kick();
  }
  const kick = () => { if (!frame && shown.length) frame = requestAnimationFrame(run); };
  function attach(m) { const p = surface(m.kind); if (p.canvas.parentNode !== m.stage) m.stage.replaceChildren(p.canvas); m.r = p.r; m.canvas = p.canvas; m.cam = ''; }
  function paint(m) {
    if (!m.r || !m.r.draw || m.canvas.parentNode !== m.stage || (m.r.lost)) { attach(m); m.key = ''; }
    const c = m.clock(), q = c.st ? work(c.st, c.t) : loop(m.id, c.t), s = slow.matches ? calm(m.id, q, c.t) : q;
    const alt = F.hasAlt(m.id) && (s.rep || 0) % 2, side = (s.side || 0) ^ (alt ? 1 : 0), w = m.canvas.clientWidth, h = m.canvas.clientHeight;
    const turn = orbitOn && !m.r.flat && !slow.matches && !m.still ? Math.round(360 * c.t / ORBIT_SEC * 2) / 2 : -1; // half degrees; flat man, reduced motion and still pictures keep the usual view
    const key = [s.p.toFixed(4), side, (s.breath || 0).toFixed(2), w, h, m.r.flat ? 1 : 0, turn].join();
    if (key !== m.key && w && h && root.POSES) {
      m.key = key; const a = performance.now(), cam = w / h;
      if (turn >= 0) { m.r.view(root.POSES.orbit(m.id, cam, turn)); m.cam = 'o'; } else if (m.cam !== cam.toFixed(2)) { m.r.view(root.POSES.camera(m.id, cam)); m.cam = cam.toFixed(2); }
      m.r.draw(root.POSES.pose(m.id, s.p, { side, breath: (s.breath || 0) * 0.6 })); api.drawn[m.kind] = (api.drawn[m.kind] || 0) + 1; api.last[m.kind] = { id: m.id, p: s.p, side, label: s.label, flat: !!m.r.flat };
      measure(m, performance.now() - a);
    }
    const fade = s.fade == null ? 1 : s.fade; if (fade !== m.fade) { m.fade = fade; m.canvas.style.opacity = fade; }
    if (s.label !== m.b.textContent) m.b.textContent = s.label;
    const note = s.which || ''; if (note !== m.small.textContent) m.small.textContent = note;
  }
  // too slow: first a cheaper 3D (no smoothing of edges, fewer pixels), then the 2D man
  // the time to make a picture, and the time between pictures while it moves (the phone falls behind when its graphics chip is too slow)
  let lastAt = 0, skip = 3;
  function measure(m, ms) {
    const now = performance.now(), gap = lastAt ? now - lastAt : 0; lastAt = now; if (m.r.flat || root.FIGURE_FIXED || skip-- > 0) return; // the first pictures also prepare the shaders
    times.push(Math.max(ms, gap > 40 && gap < 400 ? gap - 33 : 0)); if (times.length < 30) return;
    const med = times.slice().sort((a, b) => a - b)[15]; times.length = 0;
    if (med > 20) setMode(mode === 'low' ? '2d' : 'low'); else if (med > 12 && mode === '') setMode('low');
  }
  function run(now) {
    frame = 0; shown = shown.filter(m => m.el.isConnected && (!m.box || m.box.open)); // a closed sheet rests
    if (!shown.length) return;
    if (now - last >= 33) { last = now; shown.forEach(paint); } // at most 30 pictures a second; nothing is drawn while the picture stays the same (pause)
    frame = requestAnimationFrame(run);
  }
  // a still picture for the lists: one small drawing surface, each exercise drawn once and kept as an image
  const thumbs = {}; let tc = null, tr = null;
  function thumb(id) {
    if (thumbs[id]) return thumbs[id];
    return thumbs[id] = (ready || mode === '2d' || !root.MAN ? Promise.resolve() : root.MAN.load().then(() => { ready = true; }, () => {})).then(() => {
      try { if (!tr || (tr.flat && mode !== '2d' && ready)) { tc = document.createElement('canvas'); tc.width = 240; tc.height = 192; tr = (mode !== '2d' && ready && root.MAN && root.MAN.create(tc, 'low')) || root.FLAT.create(tc); }
        tr.view(root.POSES.camera(id, 1.25)); tr.draw(root.POSES.pose(id, root.POSES.get(id).b ? 1 : 0)); return tc.toDataURL('image/png'); } catch (e) { return ''; } });
  }
  const api = { phase, work, loop, calm, mount, thumb, ORBIT_SEC, get orbit() { return orbitOn; }, setOrbit(on) { orbitOn = !!on; shown.forEach(m => { m.key = ''; m.cam = ''; }); kick(); }, get mode() { return mode; }, setMode, drawn: {}, last: {} };
  if (typeof module !== 'undefined') module.exports = api;
  root.MOTION = api;
})(typeof self !== 'undefined' ? self : globalThis);
