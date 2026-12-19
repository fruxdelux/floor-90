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
    'plank-long': { base: 'board', a: { on: 'toes', hands: 'forearms', handZ: [0.13, 0.13], neck: 6 }, cam: FLOOR },

    /* ---------- standing ---------- */
    'squat': { base: 'stand', a: { foot_l: [0.13, 0.05, 15, 0], foot_r: [-0.13, 0.05, 15, 0], drop: 0, lean: 0, arms: 'fwd', armF: 0 }, b: { drop: 0.4, lean: 42, armF: 1 }, lead: ['lean'], lag: ['armF'], cam: { yaw: 72, up: 6 } },
    'squat-half': { base: 'stand', a: { foot_l: [0.13, 0.05, 15, 0], foot_r: [-0.13, 0.05, 15, 0], drop: 0, lean: 0, arms: 'fwd', armF: 0 }, b: { drop: 0.2, lean: 26, armF: 0.75 }, lead: ['lean'], lag: ['armF'], cam: { yaw: 72, up: 6 } },
    'side-squat': { base: 'stand', a: { foot_l: [0.38, 0.05, 22, 0], foot_r: [-0.38, 0.05, 22, 0], drop: 0, shift: 0, lean: 6, arms: 'fwd', armF: 0.2 }, b: { drop: 0.3, shift: 0.22, lean: 26, armF: 0.85 }, lead: ['shift'], cam: FRONT },
    'side-small': { base: 'stand', a: { foot_l: [0.32, 0.05, 18, 0], foot_r: [-0.32, 0.05, 18, 0], drop: 0, shift: 0, lean: 4, arms: 'hips' }, b: { drop: 0.12, shift: 0.12, lean: 12 }, lead: ['shift'], cam: FRONT },
    'split-squat': { base: 'stand', a: { foot_l: [0.11, 0.36, 6, 0], foot_r: [-0.11, -0.4, 0, 55], drop: 0.04, lean: 4, arms: 'hips' }, b: { drop: 0.38 }, cam: SIDE },
    'split-small': { base: 'stand', a: { foot_l: [0.11, 0.36, 6, 0], foot_r: [-0.11, -0.4, 0, 55], drop: 0.04, lean: 4, arms: 'hips' }, b: { drop: 0.2 }, cam: SIDE },
    'rev-lunge': { base: 'stand', keep: ['toes_l'], a: { foot_l: [0.1, 0.12, 6, 0], foot_r: [-0.1, 0.12, 6, 0, 0], on: 'l', shift: 0, drop: 0, lean: 2, arms: 'hips' }, b: { foot_r: [-0.11, -0.62, 0, 55, 0], drop: 0.38, lean: 6 }, lag: ['drop'], fn: p => { const w = p < 0.06 ? p / 0.06 : p > 0.9 ? 1 - 0.35 * (p - 0.9) / 0.1 : 1; return { step: p, onW: w, shift: 0.1 * BODY_CORE.smooth(w) }; }, cam: SIDE },
    'kick-squat': { base: 'stand', a: { foot_l: [0.12, 0.1, 10, 0], foot_r: [-0.12, -0.3, 0, 62], on: 'l', drop: 0, lean: 0, arms: 'fwd', armF: 0 }, b: { drop: 0.34, lean: 38, armF: 1 }, lead: ['lean'], lag: ['armF'], cam: { yaw: 72, up: 6 } },
    'calf': { base: 'stand', a: { foot_l: [0.1, 0.05, 6, 0], foot_r: [-0.1, 0.05, 6, 0], lean: 0 }, b: { foot_l: [0.1, 0.05, 6, 38], foot_r: [-0.1, 0.05, 6, 38] }, cam: SIDE },
    'calf-wall': { base: 'stand', wall: 0.5, a: { foot_l: [0.1, 0.05, 6, 0], foot_r: [-0.1, 0.05, 6, 0], arms: 'wall', wall: 0.5 }, b: { foot_l: [0.1, 0.05, 6, 38], foot_r: [-0.1, 0.05, 6, 38] }, cam: SIDE },
    'calf-one': { base: 'stand', wall: 0.5, a: { foot_l: [0.08, 0.05, 4, 0], lift_r: { flex: -12, knee: 75, ankle: 25 }, on: 'l', arms: 'wall', wall: 0.5 }, b: { foot_l: [0.08, 0.05, 4, 38] }, cam: SIDE },
    'hinge': { base: 'stand', a: { foot_l: [0.11, 0.05, 6, 0], foot_r: [-0.11, 0.05, 6, 0], drop: 0.02, lean: 0, arms: 'hips' }, b: { drop: 0.06, lean: 68 }, lag: ['drop'], cam: SIDE },
    'hinge#easy': { base: 'stand', a: { foot_l: [0.11, 0.05, 6, 0], foot_r: [-0.11, 0.05, 6, 0], drop: 0.01, lean: 0, arms: 'hips' }, b: { drop: 0.03, lean: 30 }, cam: SIDE },
    'hinge-one': { base: 'stand', a: { foot_l: [0.06, 0.05, 4, 0], lift_r: { flex: -10, knee: 35, ankle: 25 }, on: 'l', drop: 0.03, lean: 0, arms: 'down' }, b: { lift_r: { flex: -62, knee: 3, ankle: -15 }, drop: 0.06, lean: 68 }, cam: SIDE },
    'march': { base: 'stand', keep: ['toes_r'], a: { foot_l: [0.1, 0.05, 6, 0], foot_r: [-0.1, 0.05, 6, 0], arms: 'swing', sw: 0 }, b: { sw: 1 }, fn: p => ({ lift_l: { flex: 72 * p, knee: 90 * p, ankle: 10 * p }, foot_l: p > 0.02 ? undefined : [0.1, 0.05, 6, 0] }), liftTo: 'l', cam: SIDE },
    'march#easy': { base: 'stand', keep: ['toes_r'], a: { foot_l: [0.1, 0.05, 6, 0], foot_r: [-0.1, 0.05, 6, 0], arms: 'swing', sw: 0 }, b: { sw: 0.5 }, fn: p => ({ lift_l: { flex: 35 * p, knee: 45 * p, ankle: 5 * p }, foot_l: p > 0.02 ? undefined : [0.1, 0.05, 6, 0] }), cam: SIDE },
    'arm-circles': { base: 'stand', circle: 1, a: { foot_l: [0.12, 0.05, 6, 0], foot_r: [-0.12, 0.05, 6, 0], arms: 'circle', circ: 0 }, cam: { yaw: 70, up: 6 } },
    'arm-circles#easy': { base: 'stand', circle: 2, a: { foot_l: [0.13, 0.05, 6, 0], foot_r: [-0.13, 0.05, 6, 0], arms: 'side', circ: 0 }, cam: FRONT },
    'chest-open': { base: 'stand', a: { foot_l: [0.1, 0.05, 6, 0], foot_r: [-0.1, 0.05, 6, 0], arms: 'clasp', armB: 0.6, chest: -8, protract: -16, neck: 4 }, cam: { yaw: 120, up: 6 } },
    'chest-open#easy': { base: 'stand', a: { foot_l: [0.1, 0.05, 6, 0], foot_r: [-0.1, 0.05, 6, 0], arms: 'back', chest: -4, protract: -12 }, cam: { yaw: 120, up: 6 } },
    'calf-stretch': { base: 'stand', wall: 0.82, a: { foot_l: [0.1, 0.38, 6, 0], foot_r: [-0.1, -0.32, 4, 0], arms: 'wall', wall: 0.82, wallY: 1.32, balance: false, z: 0.27, drop: 0.07, lean: 6 }, cam: SIDE },
    'calf-stretch#easy': { base: 'stand', wall: 0.72, a: { foot_l: [0.1, 0.3, 6, 0], foot_r: [-0.1, -0.15, 4, 0], arms: 'wall', wall: 0.72, wallY: 1.35, balance: false, z: 0.14, drop: 0.04, lean: 4 }, cam: SIDE },
    'deep-squat': { base: 'stand', a: { foot_l: [0.19, 0.05, 26, 0], foot_r: [-0.19, 0.05, 26, 0], drop: 0.55, lean: 32, arms: 'pray', neck: 12 }, cam: { yaw: 50, up: 8 } },
    'deep-squat#easy': { base: 'stand', a: { foot_l: [0.18, 0.05, 22, 0], foot_r: [-0.18, 0.05, 22, 0], drop: 0.36, lean: 36, arms: 'thighs', neck: 14 }, cam: { yaw: 50, up: 8 } },
    'hip-stretch': { base: 'kneel', a: { push: 0.08, step: 0.04, lean: -4, arch: 4, arms: 'hips' }, arrow: 1, cam: SIDE },
    /* ---------- on the back ---------- */
    'bridge': { base: 'supine', a: { lift: 0, leg_l: { foot: [0.13, -0.42] }, leg_r: { foot: [0.13, -0.42] }, arm_l: { floor: 1 }, arm_r: { floor: 1 } }, b: { lift: 0.23 }, cam: FLOOR },
    'bridge-small': { base: 'supine', a: { lift: 0, leg_l: { foot: [0.13, -0.42] }, leg_r: { foot: [0.13, -0.42] }, arm_l: { floor: 1 }, arm_r: { floor: 1 } }, b: { lift: 0.1 }, cam: FLOOR },
    'bridge-hold': { base: 'supine', a: { lift: 0.23, leg_l: { foot: [0.13, -0.42] }, leg_r: { foot: [0.13, -0.42] }, arm_l: { floor: 1 }, arm_r: { floor: 1 } }, cam: FLOOR },
    'bridge-march': { base: 'supine', keep: ['toes_r'], a: { lift: 0.21, leg_l: { foot: [0.13, -0.42], up: 0 }, leg_r: { foot: [0.13, -0.42] }, arm_l: { floor: 1 }, arm_r: { floor: 1 } }, b: { leg_l: { foot: [0.13, -0.42], up: 1 } }, cam: FLOOR },
    'bridge-one': { base: 'supine', keep: ['toes_l'], a: { lift: 0, leg_l: { foot: [0.12, -0.4] }, leg_r: { flex: 40, knee: 4, ankle: 10 }, arm_l: { floor: 1 }, arm_r: { floor: 1 } }, b: { lift: 0.18 }, cam: FLOOR },
    'deadbug': { base: 'supine', a: { leg_l: { flex: 90, knee: 90, ankle: 10 }, leg_r: { flex: 90, knee: 90, ankle: 10 }, arm_l: { flex: 90, abd: 6, elbow: 4 }, arm_r: { flex: 90, abd: 6, elbow: 4 } }, b: { leg_r: { flex: 22, knee: 6, ankle: 10 }, arm_l: { flex: 168, abd: 8, elbow: 4 } }, cam: FLOOR },
    'heel-tap': { base: 'supine', a: { leg_l: { flex: 90, knee: 90, ankle: 10 }, leg_r: { flex: 90, knee: 90, ankle: 10 }, arm_l: { floor: 1 }, arm_r: { floor: 1 } }, b: { leg_l: { flex: 40, knee: 90, ankle: 10 } }, cam: FLOOR },
    'leg-lower': { base: 'supine', a: { leg_l: { flex: 90, knee: 3, ankle: 15 }, leg_r: { flex: 90, knee: 3, ankle: 15 }, arm_l: { floor: 1 }, arm_r: { floor: 1 } }, b: { leg_l: { flex: 22, knee: 3, ankle: 15 }, leg_r: { flex: 22, knee: 3, ankle: 15 } }, cam: FLOOR },
    'hollow': { base: 'supine', cap: { a: 'Start', b: 'Lift and hold' }, a: { curl: 0, leg_l: { flex: 0, knee: 3, ankle: 20 }, leg_r: { flex: 0, knee: 3, ankle: 20 }, arm_l: { flex: 170, abd: 6, elbow: 6 }, arm_r: { flex: 170, abd: 6, elbow: 6 } }, b: { curl: 28, leg_l: { flex: 22, knee: 3, ankle: 20 }, leg_r: { flex: 22, knee: 3, ankle: 20 } }, cam: FLOOR },
    'hollow-tuck': { base: 'supine', cap: { a: 'Start', b: 'Lift and hold' }, a: { curl: 0, leg_l: { flex: 60, knee: 100, ankle: 10 }, leg_r: { flex: 60, knee: 100, ankle: 10 }, arm_l: { flex: 20, abd: 8, elbow: 6 }, arm_r: { flex: 20, abd: 8, elbow: 6 } }, b: { curl: 26, leg_l: { flex: 75, knee: 95, ankle: 10 }, leg_r: { flex: 75, knee: 95, ankle: 10 }, arm_l: { flex: 45, abd: 8, elbow: 6 }, arm_r: { flex: 45, abd: 8, elbow: 6 } }, cam: FLOOR },
    'knees-chest': { base: 'supine', a: { curl: 6, leg_l: { flex: 118, knee: 120, ankle: 15 }, leg_r: { flex: 118, knee: 120, ankle: 15 }, arm_l: { shin: 1 }, arm_r: { shin: 1 } }, cam: FLOOR },
    'knees-chest#easy': { base: 'supine', a: { curl: 4, leg_l: { flex: 118, knee: 120, ankle: 15 }, leg_r: { flex: 0, knee: 3, ankle: 20 }, arm_l: { shin: 1 }, arm_r: { floor: 1 } }, cam: FLOOR },

    /* ---------- on the front ---------- */
    'back-lift': { base: 'prone', a: { chest: 0, legs: 0, nod: -4 }, b: { chest: 16, legs: 12 }, lead: ['chest'], cam: FLOOR },
    'chest-lift': { base: 'prone', a: { chest: 0, legs: 0, nod: -4 }, b: { chest: 14 }, cam: FLOOR },
    'angel': { base: 'prone', a: { chest: 10, arm_l: { flex: -14, abd: 165, elbow: 4, palm: [0, -1, 0] }, arm_r: { flex: -14, abd: 165, elbow: 4, palm: [0, -1, 0] } }, b: { arm_l: { flex: -14, abd: 16, elbow: 4 }, arm_r: { flex: -14, abd: 16, elbow: 4 } }, cam: { yaw: 35, up: 42 } },
    'cobra': { base: 'prone', a: { fore: 1 }, cam: FLOOR },
    'cobra#easy': { base: 'prone', a: { pillow: 1, nod: -10 }, cam: FLOOR },

    /* ---------- hands and knees ---------- */
    'birddog': { base: 'quad', a: { arm_r: 0, leg_l: 0, x: 0 }, b: { arm_r: 1, leg_l: 1, x: 0.015 }, lead: ['x'], lag: ['leg_l'], cam: { yaw: 64, up: 14 } },
    'birddog-leg': { base: 'quad', a: { leg_l: 0, x: 0 }, b: { leg_l: 1, x: 0.02 }, lead: ['x'], cam: { yaw: 64, up: 14 } },
    'cat-cow': { base: 'quad', a: { cat: 16, nod: -24 }, b: { cat: -12, nod: 8 }, cam: SIDE },
    'cat-cow#easy': { base: 'quad', a: { cat: 7, nod: -16 }, b: { cat: -5, nod: -2 }, cam: SIDE },
    'open-side': { base: 'quad', a: { up_l: 0, twist: 0, look: 0 }, b: { up_l: 1, twist: 34, look: 40 }, lag: ['look'], cam: { yaw: 30, up: 14 } },
    'open-side#easy': { base: 'quad', a: { up_l: 0, twist: 0, look: 0, upElbow: 150 }, b: { up_l: 0.85, twist: 24, look: 24 }, cam: { yaw: 30, up: 14 } },
    'child': { base: 'fold', a: {}, cam: SIDE },
    'child#easy': { base: 'fold', a: { high: 1 }, cam: SIDE },

    /* ---------- on the side ---------- */
    'side-leg': { base: 'side', a: { top: 0 }, b: { top: 38 }, cam: { yaw: -70, up: 20 } },
    'side-leg-small': { base: 'side', a: { top: 0 }, b: { top: 18 }, cam: { yaw: -70, up: 20 } },
    'side-plank': { base: 'side', cap: { a: 'Start', b: 'Hips up and hold' }, a: { plank: 1, lift: 0 }, b: { lift: 1 }, cam: { yaw: -70, up: 12 } },
    'side-plank-knee': { base: 'side', cap: { a: 'Start', b: 'Hips up and hold' }, a: { plank: 1, knees: 1, lift: 0 }, b: { lift: 1 }, cam: { yaw: -70, up: 12 } },
    'side-plank-leg': { base: 'side', cap: { a: 'Side plank', b: 'Top leg up and hold' }, a: { plank: 1, lift: 1, top: 0 }, b: { top: 22 }, cam: { yaw: -70, up: 12 } },

    /* ---------- sitting ---------- */
    'table-hold': { base: 'sit', a: { table: 0 }, b: { table: 1 }, cam: SIDE },
    'rev-plank': { base: 'sit', a: { table: 0, straight: 1 }, b: { table: 1 }, cam: SIDE },
    'ham-stretch': { base: 'sit', a: { fold: 42, round: 6, arm_l: { flex: 85, abd: 6, elbow: 6 }, arm_r: { flex: 85, abd: 6, elbow: 6 } }, cam: SIDE },
    'ham-stretch#easy': { base: 'sit', a: { fold: 22, knees: 30, thighs: 1 }, cam: SIDE },
    'intro-stand': { base: 'stand', a: { foot_l: [0.14, 0.05, 12, 0], foot_r: [-0.14, 0.05, 12, 0], arms: 'pump', pump: 0 }, b: { pump: 1 }, lag: ['pump'], cam: { yaw: 0, up: 4 } },
    'hip-stretch#easy': { base: 'kneel', a: { push: 0.03, step: -0.06, lean: 0, arch: 2, arms: 'hips' }, cam: SIDE }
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
    const P = d.b ? blend(d.a, Object.assign({}, d.a, d.b), C.clamp(p, 0, 1), d) : Object.assign({}, d.a); if (d.circle) P.circ = p; // arm circles go round and round
    if (d.fn) { const f = d.fn(p, o); for (const k in f) if (f[k] === undefined) delete P[k]; else P[k] = f[k]; }
    if (P.step != null && P.foot_r) { const t = P.step; P.foot_r = P.foot_r.slice(); P.foot_r[4] = t > 0.04 && t < 0.92 ? 0.07 * Math.sin(Math.PI * (t - 0.04) / 0.88) : 0; }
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
  /* ---------- the slow walk round him: the same exercise seen from every side (360 degrees) ----------
     orbit(id, aspect, degrees) starts at the usual angle of the exercise and goes round; the distance is fitted for every angle (36 steps), so he is never cut off and the picture breathes in and out a little. */
  const orbitCache = {}, ORB = 36;
  function orbit(id, aspect = 1, deg = 0) {
    const d = get(id), c = Object.assign({}, SIDE, d.cam), key = id + '|' + aspect.toFixed(2); let o = orbitCache[key];
    if (!o) {
      const pts = []; for (const side of [0, 1]) for (let i = 0; i <= 8; i++) { const T = pose(id, i / 8, { side }); for (const k of R.names) pts.push(T[k].head, T[k].tail); }
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
      const at = v.mix(lo, hi, 0.5), fov = 26 * D, t = Math.tan(fov / 2), m = 0.16, up = c.up * D, dist = [];
      for (let k = 0; k < ORB; k++) {
        const yaw = (c.yaw + k * 360 / ORB) * D, e = [-Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)], x = v.norm(v.cross([0, 1, 0], e)), y = v.cross(e, x); let hw = 0, hh = 0, dz = 0;
        for (const p of pts) { const r = v.sub(p, at); hw = Math.max(hw, Math.abs(v.dot(r, x)) + m); hh = Math.max(hh, Math.abs(v.dot(r, y)) + m); dz = Math.max(dz, v.dot(r, e) + m); }
        dist.push(Math.max(hh / t, hw / (t * aspect)) + dz);
      }
      let sm = dist.map((_, k) => Math.max(...[-2, -1, 0, 1, 2].map(j => dist[(k + j + ORB) % ORB]))); // never nearer than needed (widened by 2 steps), then a gentle curve: no jumps
      for (let pass = 0; pass < 2; pass++) sm = sm.map((_, k) => (sm[(k + ORB - 1) % ORB] + 2 * sm[k] + sm[(k + 1) % ORB]) / 4);
      o = orbitCache[key] = { at, fov, dist: sm, c, up };
    }
    const u = (((deg % 360) + 360) % 360) / 360 * ORB, i0 = Math.floor(u) % ORB, f = u - Math.floor(u), dist = o.dist[i0] * (1 - f) + o.dist[(i0 + 1) % ORB] * f, yaw = (o.c.yaw + deg) * D;
    const e = [-Math.sin(yaw) * Math.cos(o.up), Math.sin(o.up), Math.cos(yaw) * Math.cos(o.up)];
    return { eye: v.add(o.at, v.mul(e, dist)), at: o.at, fov: o.fov, floor: [o.at[0], 0, o.at[2]], wall: d.wall };
  }
  root.POSES = { X, pose, camera, orbit, has, get, mirror, ids: () => BASE_IDS };
})(typeof self !== 'undefined' ? self : globalThis);
