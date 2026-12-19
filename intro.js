/* The opening scene, about 5 seconds, real-time 3D with the same man as in the exercises.
   0 to 2 s: a normal guy with a small belly and some fat at the waist. From 2 s he pumps up into the trained body and flexes.
   The camera walks a circle round him with a slight zoom in and out.
   Rules: it never blocks the app (the app is already drawn underneath; a tap anywhere, Escape or Space skips it at once), it plays once per day,
   it is skipped without a word when 3D is missing, the phone is slow, or "reduce motion" is on. INTRO.start({ force: true }) plays it again (More -> Watch the intro). */
(function (root) {
  const KEY = 'floor90-intro', ID = 'intro-stand', DUR = 5, PUMP_AT = 2, WAIT_MS = 1500;
  const doc = root.document, $ = (t, c, h) => { const e = doc.createElement(t); if (c) e.className = c; if (h) e.innerHTML = h; return e; };
  const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); }, sine = x => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x));
  let run = null;
  // the camera's angle round him (0 = in front) at given seconds, joined by a smooth curve (Catmull-Rom): slow while the belly is shown and while he pumps, quicker round the back
  const KEYS = [[0, -50], [2, 105], [3, 165], [4.1, 285], [5, 360]];
  function path(t) {
    t = clamp(t, 0, DUR); let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
    const p = k => KEYS[clamp(k, 0, KEYS.length - 1)], [t1, a1] = p(i), [t2, a2] = p(i + 1), u = (t - t1) / (t2 - t1), m = k => { const a = p(k - 1), b = p(k + 1); return (b[1] - a[1]) / (b[0] - a[0]); }, h = t2 - t1;
    const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a1 + (u3 - 2 * u2 + u) * h * m(i) + (-2 * u3 + 3 * u2) * a2 + (u3 - u2) * h * m(i + 1);
  }
  /* what the picture looks like at second t */
  function scene(t) {
    const rise = smooth((t - PUMP_AT) / 0.8), settle = smooth((t - PUMP_AT - 0.8) / 0.7);
    const morph = t < PUMP_AT ? 0 : rise * 1.16 - settle * 0.16;                 // 0 = normal guy, 1 = trained, a little over 1 for the "pump" moment
    const flex = smooth((t - PUMP_AT - 0.1) / 0.9);                              // arms up into a double biceps
    const deg = path(t);                                                         // from a three-quarter view, once round: his belly in profile first, ending in front of him
    const punch = Math.exp(-Math.pow((t - (PUMP_AT + 0.45)) / 0.25, 2));         // a quick push-in on the pump
    const zoom = 1 - 0.10 * Math.sin(Math.PI * clamp(t / DUR)) - 0.05 * punch;   // slightly in, then out
    const breath = t < PUMP_AT ? Math.sin(t * 2.4) * 0.6 + 0.3 : Math.sin(t * 3.4) * 0.35 + 0.4;
    return { morph, flex, deg, zoom, breath, glow: punch };
  }
  function end(why) {
    if (!run || run.over) return; run.over = true; cancelAnimationFrame(run.raf); doc.removeEventListener('keydown', run.key); doc.removeEventListener('visibilitychange', run.vis);
    const r = run, el = r.el; el.classList.add('out'); try { r.sound && r.sound.stop(); } catch (e) { /* */ }
    setTimeout(() => { try { r.man && r.man.lose(); } catch (e) { /* */ } el.remove(); if (run === r) run = null; if (r.done) r.done(why); }, why === 'skip' ? 120 : 380);
  }
  function begin(o) {
    const M = root.MAN, Po = root.POSES; let man = null; const canvas = $('canvas', 'man');
    const quality = root.MOTION && root.MOTION.mode === 'low' ? 'low' : 'high';
    const el = $('div', 'intro', '<div class="glow"></div>'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Welcome to Floor 90');
    el.append(canvas); el.insertAdjacentHTML('beforeend', '<div class="title" aria-hidden="true"><b>Floor 90</b><span>90 days. 10 minutes, twice a day.</span></div><button class="skip" type="button">Skip</button>');
    doc.body.append(el);
    try { man = M.create(canvas, quality); } catch (e) { man = null; }
    if (!man) { el.remove(); return; }
    run = { el, man, over: false, done: o.done, sound: null };
    const marker = day(); if (!o.force) { try { localStorage.setItem(KEY, marker); } catch (e) { /* */ } }
    if (root.MEDIA) run.sound = root.MEDIA.sound('intro');
    el.addEventListener('click', () => end('skip')); run.key = e => { if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); end('skip'); } }; doc.addEventListener('keydown', run.key);
    run.vis = () => { if (doc.visibilityState === 'hidden') end('skip'); }; doc.addEventListener('visibilitychange', run.vis);
    el.querySelector('.skip').focus({ preventScroll: true });
    const t0 = performance.now(); let frames = 0, pumped = false, slow = 0, last = t0;
    const paint = t => { // one picture of the scene at second t
      const s = scene(t), asp = (canvas.clientWidth || 1) / (canvas.clientHeight || 1), yaw = s.deg * Math.PI / 180, up = 4 * Math.PI / 180, at = [0, 0.97, 0.02], d = (asp < 0.8 ? 5.4 : 4.4) * s.zoom; // a tall phone needs him seen from further away
      const cam = { eye: [at[0] - Math.sin(yaw) * Math.cos(up) * d, at[1] + Math.sin(up) * d, at[2] + Math.cos(yaw) * Math.cos(up) * d], at, fov: 26 * Math.PI / 180, floor: [0, 0, 0] };
      man.body(s.morph); man.view(cam); man.draw(Po.pose(ID, s.flex, { breath: s.breath }));
      el.style.setProperty('--glow', s.glow.toFixed(3)); el.classList.toggle('pumped', t >= PUMP_AT + 0.9);
    };
    run.paint = paint;
    if (o.at != null) { paint(o.at); return; } // for pictures and tests: one fixed moment, no clock (INTRO.seek(t) moves it, INTRO.skip() ends it)
    const frame = now => {
      if (!run || run.over) return; const t = (now - t0) / 1000, dt = now - last; last = now; frames++;
      if (frames > 6 && dt > 70) slow++; if (slow > 12 && !o.noSlowExit) return end('slow'); // a phone that cannot do this: leave quietly
      if (t >= DUR) return end('done');
      paint(t);
      if (!pumped && t >= PUMP_AT) { pumped = true; if (root.MEDIA) root.MEDIA.sound('intro-pump'); }
      run.raf = requestAnimationFrame(frame);
    };
    run.raf = requestAnimationFrame(frame);
  }
  /* start({ force, done }): the intro, if it is allowed now. Resolves nothing and never throws. */
  function start(o = {}) {
    try {
      if (run || !root.MAN || !root.POSES || !root.POSES.orbit) return false;
      if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches && !o.force) return false;
      if (root.MOTION && root.MOTION.mode === '2d') return false;
      if (!o.force) { let seen = ''; try { seen = localStorage.getItem(KEY); } catch (e) { return false; } if (seen === day() || seen === 'off') return false; } // once a day; no storage, no intro
      const asked = performance.now();
      root.MAN.load().then(() => { if (run || (!o.force && performance.now() - asked > WAIT_MS)) return; begin(o); }).catch(() => {});
      return true;
    } catch (e) { return false; }
  }
  root.INTRO = { start, skip: () => end('skip'), seek: t => { if (run && run.paint) run.paint(t); }, scene, get playing() { return !!run; }, DUR, PUMP_AT };
  if (typeof module !== 'undefined') module.exports = root.INTRO;
})(typeof self !== 'undefined' ? self : globalThis);
