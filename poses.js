/* Every exercise of exercises.js as a start pose (a) and an end pose (b) for the 3D man, plus the camera that shows it best.
   POSES.pose(id, p, { side, breath }) -> the skeleton; p 0..1 from a to b (motion.js decides p from the tempo).
   Numbers in a and b are blended. Names in "lead" move a little before the rest, names in "lag" a little after,
   so that the joints do not all move at once. side 1 or an odd repetition of an exercise that changes side: mirrored. */
(function (root) {
  const C = root.BODY_CORE, { v, D, armFK, legFK, R, smooth, clamp } = C;
  const BASE_IDS = (root.EXERCISES && Object.keys(root.EXERCISES)) || Object.keys(require('./exercises.js'));
  const SIDE = { yaw: 90, up: 8 }, FRONT34 = { yaw: 40, up: 10 }, FRONT = { yaw: 8, up: 6 }, FLOOR = { yaw: 82, up: 14 }, FLOOR34 = { yaw: 60, up: 18 };
  const arm = (flex, abd = 0, elbow = 8, more = {}) => Object.assign({ flex, abd, elbow }, more);
  const X = {
    /* ---------- push ---------- */
    'pushup': { base: 'board', a: { on: 'toes', down: 0 }, b: { down: 1 }, cam: { yaw: 72, up: 10 } },
    'knee-push': { base: 'board', a: { on: 'knees', down: 0 }, b: { down: 1 }, cam: { yaw: 72, up: 10 } },
    'close-push': { base: 'board', a: { on: 'toes', width: -0.105, down: 0 }, b: { down: 1 }, cam: { yaw: 35, up: 16 } },
    'stagger-push': { base: 'board', a: { on: 'toes', handZ: [0.13, -0.11], down: 0 }, b: { down: 0.9 }, cam: { yaw: 50, up: 14 } },
    'archer-push': { base: 'board', a: { on: 'toes', wideBy: 0.2, down: 0, x: 0 }, b: { down: 0.7, x: -0.16, roll: 5 }, lead: ['x'], cam: FRONT34 },
    'pike-push': { base: 'pike', a: { bend: 0 }, b: { bend: 1 }, cam: { yaw: 90, up: 6 } },
    'downdog': { base: 'pike', a: { heel: 0, nod: -14 }, cam: { yaw: 90, up: 6 } },
    'downdog#easy': { base: 'pike', a: { knees: 40, heel: 30, short: 0.05, nod: -14 }, cam: { yaw: 90, up: 6 } },
    'shoulder-tap': { base: 'board', a: { on: 'toes', feetW: 0.16, lift: 'r', liftBy: 0, x: 0 }, b: { liftBy: 1, x: 0.025 }, lag: ['liftBy'], cam: FRONT34 },
    'tap-knee': { base: 'board', a: { on: 'knees', lift: 'r', liftBy: 0, x: 0 }, b: { liftBy: 1, x: 0.025 }, lag: ['liftBy'], cam: FRONT34 },
    'plank': { base: 'board', a: { on: 'toes', hands: 'forearms', neck: 10 }, cam: FLOOR },
    'knee-plank': { base: 'board', a: { on: 'knees', hands: 'forearms', neck: 10 }, cam: FLOOR },
    'plank-long': { base: 'board', a: { on: 'toes', hands: 'forearms', handZ: [0.13, 0.13], neck: 6 }, cam: FLOOR }
  };

  /* ---------- blending ---------- */
  const lead = p => 1 - Math.pow(1 - p, 1.45), lag = p => Math.pow(p, 1.45);
  function blend(a, b, p, d, path = '') {
    if (typeof a === 'number' && typeof b === 'number') { const n = path.split('.').pop(), t = d.lead && d.lead.includes(n) ? lead(p) : d.lag && d.lag.includes(n) ? lag(p) : p; return a + (b - a) * t; }
    if (Array.isArray(a) && Array.isArray(b)) return a.map((x, i) => blend(x, b[i], p, d, path));
    if (a && b && typeof a === 'object' && typeof b === 'object') { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = k in a && k in b ? blend(a[k], b[k], p, d, path + '.' + k) : k in a ? a[k] : typeof b[k] === 'number' ? blend(0, b[k], p, d, path + '.' + k) : (p < 0.5 ? undefined : b[k]); return o; }
    return p < 0.5 ? a : b;
  }
  const get = id => X[id] || X[id.replace('#easy', '')];
  const has = id => !!(X[id]);
  function mirror(T) { // the other side: x flips, left and right swap
    const out = {}, f = p => [-p[0], p[1], p[2]], sw = k => k.endsWith('_l') ? k.slice(0, -1) + 'r' : k.endsWith('_r') ? k.slice(0, -1) + 'l' : k;
    for (const k of Object.keys(T)) { const x = T[k]; if (x && x.head && x.tail) out[sw(k)] = { head: f(x.head), tail: f(x.tail), front: x.front && f(x.front) }; else if (Array.isArray(x) && x.length === 3 && typeof x[0] === 'number') out[sw(k)] = f(x); }
    out.q = T.q; out.miss = T.miss; out.mirrored = true; return out;
  }
  function pose(id, p = 0, o = {}) {
    const d = get(id); if (!d) return null;
    const P = d.b ? blend(d.a, Object.assign({}, d.a, d.b), C.clamp(p, 0, 1), d) : Object.assign({}, d.a);
    if (d.fn) Object.assign(P, d.fn(p, o));
    P.breath = o.breath || 0;
    const q = C.BASES[d.base](P);
    if (o.breath) { q.chest = (q.chest || 0) - 0.02 * o.breath; q.shrug = (q.shrug || 0) + 0.01 * o.breath; }
    let T = C.full(q); T.q = q;
    if (o.side) T = mirror(T);
    return T;
  }
  /* ---------- camera: one angle per exercise, the whole movement always in the picture ---------- */
  const camCache = {};
  function camera(id, aspect = 1, sides = true) {
    const d = get(id), c = Object.assign({}, SIDE, d.cam), key = id + '|' + aspect.toFixed(2); if (camCache[key]) return camCache[key];
    const yaw = c.yaw * D, up = c.up * D, e = [-Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)], x = v.norm(v.cross([0, 1, 0], e)), y = v.cross(e, x);
    const pts = []; for (const side of sides ? [0, 1] : [0]) for (let i = 0; i <= 8; i++) { const T = pose(id, i / 8, { side }); for (const k of R.names) pts.push(T[k].head, T[k].tail); }
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
    const at = v.mix(lo, hi, 0.5); let hw = 0, hh = 0, dz = 0; const m = 0.16; // room for flesh, hair and shoes
    for (const p of pts) { const r = v.sub(p, at); hw = Math.max(hw, Math.abs(v.dot(r, x)) + m); hh = Math.max(hh, Math.abs(v.dot(r, y)) + m); dz = Math.max(dz, v.dot(r, e) + m); }
    const fov = 26 * D, t = Math.tan(fov / 2), dist = Math.max(hh / t, hw / (t * aspect)) + dz;
    return camCache[key] = { eye: v.add(at, v.mul(e, dist)), at, fov, floor: [at[0], 0, at[2]], wall: d.wall };
  }
  root.POSES = { X, pose, camera, has, get, mirror, ids: () => BASE_IDS };
})(typeof self !== 'undefined' ? self : globalThis);
