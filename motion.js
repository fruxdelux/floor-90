/* When the figure moves. phase() is the one place that knows where in an exercise we are: the counter and the figure both use it. */
(function (root) {
  const F = root.FIGURES || require('./figures.js'), P = root.PROGRAM || require('./program.js');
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
    return { p: d.b ? ease(ph.t / 1.6) : 0, side, breath: breath(ph.t), label: d.b && ph.t < 1.6 ? d.cap.b : 'Hold' };
  }
  // rest, how-to: a calm loop. Exercises with two sides show one side, fade, then the other
  function loop(id, t) {
    const e = P.look(id), d = F.get(id); if (e.type === 'move') return moving(id, t);
    const len = d.b ? (e.type === 'hold' ? 8.5 : 5) : 6, turn = e.sides === 2 ? (d.b ? 2 : 1) * len : 0, n = turn ? Math.floor(t / turn) : 0, u = turn ? t - n * turn : t, rep = Math.floor(u / len), x = u - rep * len, s = { side: n % 2, rep, p: 0, label: 'Hold', breath: 0 };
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
  const slow = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let shown = [], frame = 0, last = 0;
  // clock() returns { t, st } while the exercise runs and { t } for the calm loop
  function mount(el, id, clock) {
    const d = F.get(id), t0 = performance.now();
    el.classList.toggle('two', !!d.inset); el.classList.toggle('beside', !!d.inset && d.a.view === 'low');
    el.innerHTML = `<div class="step"><b></b><small></small></div><div class="stage">${F.still(id, { p: 0 })}</div>${d.inset ? `<div class="inset"><div></div><small>${d.inset.cap}</small></div>` : ''}`;
    const m = { el, id, box: el.closest('dialog'), clock: clock || (() => ({ t: (performance.now() - t0) / 1000 })), svg: el.querySelector('.stage svg'), b: el.querySelector('.step b'), small: el.querySelector('.step small'), key: '', inset: el.querySelector('.inset div'), side: -1, note: d.note || '' };
    shown = shown.filter(x => x.el !== el && x.el.isConnected); shown.push(m); paint(m); if (!frame) frame = requestAnimationFrame(run);
  }
  function paint(m) {
    const c = m.clock(), q = c.st ? work(c.st, c.t) : loop(m.id, c.t), s = slow.matches ? calm(m.id, q, c.t) : q;
    const key = [s.p.toFixed(4), s.side || 0, (s.rep || 0) % 2, (s.breath || 0).toFixed(2)].join();
    if (key !== m.key) { m.key = key; F.paintInto(m.svg, m.id, { p: s.p, side: s.side, rep: F.hasAlt(m.id) ? s.rep : 0, breath: s.breath }); }
    const fade = s.fade == null ? 1 : s.fade; if (fade !== m.fade) { m.fade = fade; m.svg.style.opacity = fade; }
    if (s.label !== m.b.textContent) m.b.textContent = s.label;
    const note = [m.note, s.which].filter(Boolean).join(', '); if (note !== m.small.textContent) m.small.textContent = note;
    if (m.inset && (s.side || 0) !== m.side) { m.side = s.side || 0; m.inset.innerHTML = F.inset(m.id, m.side); }
  }
  function run(now) {
    frame = 0; shown = shown.filter(m => m.el.isConnected && m.el.contains(m.svg) && (!m.box || m.box.open)); // a closed sheet rests
    if (!shown.length) return;
    if (now - last >= 30) { last = now; shown.forEach(paint); } // about 30 pictures a second is smooth and saves battery
    frame = requestAnimationFrame(run);
  }
  const api = { phase, work, loop, calm, mount };
  if (typeof module !== 'undefined') module.exports = api;
  root.MOTION = api;
})(typeof self !== 'undefined' ? self : globalThis);
