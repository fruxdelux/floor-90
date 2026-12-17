/* The animated man. Every exercise has a start pose (a) and an end pose (b): a few points, x right, y up, floor = 0.
   skeleton() moves between them: limb lengths stay fixed, and a hand or foot that is on the floor in both poses stays put.
   render() puts clothes and a body on the skeleton. Everything is drawn as vector paths, no image files. */
(function (root) {
  const T = 40, ARM = 22, LEG = 33, FOOT = 11, RAD = Math.PI / 180;
  const C = { out: '#0f2421', floor: '#557a74', mark: '#ffd23f', hair: '#8f5a36', dark: '#3b2418',
    near: { skin: '#f0bb93', shirt: '#f4f1e6', shorts: '#4f97e0', shoe: '#ff9463', sole: '#ffffff' },
    far: { skin: '#b07f60', shirt: '#a9b8b2', shorts: '#2f629b', shoe: '#b5623f', sole: '#b9c4bf' } };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), num = (a, b, t) => a + (b - a) * t;
  const mix = (a, b, t) => [num(a[0], b[0], t), num(a[1], b[1], t)], at = (a, ang, r) => [a[0] + Math.cos(ang) * r, a[1] + Math.sin(ang) * r];
  const dir = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), turn = (a, b, t) => a + wrap(b - a) * t;

  /* ---------- poses ---------- */
  // arm [x, y, elbow?]   leg [x, y, foot, knee?]   foot: f flat, t on the toes, c heel raised, p pointed, u toes up, o seen from the front
  const HANG = [[4, 66], [2, 66]], FEET = [[0, 3, 'f'], [4, 3, 'f']];
  const body = (ankle, sy, L = T + 2 * LEG) => { const g = Math.asin((sy - ankle[1]) / L); return { h: at(ankle, g, L - T), s: at(ankle, g, L), g }; }; // one straight line
  const stand = (o = {}) => Object.assign({ h: [0, 69], s: [0, 109], arms: HANG, legs: FEET }, o);
  const four = (o = {}) => Object.assign({ h: [-9, 38], s: [30, 46], arms: [[30, 3], [34, 3]], legs: [[-43, 4, 'p', [-10, 4]], [-39, 4, 'p', [-6, 4]]] }, o);
  const back = (o = {}) => Object.assign({ h: [10, 7], s: [-30, 7], hd: 180, arms: [[13, 4]], legs: [[40, 3, 'f'], [44, 3, 'f']] }, o);
  const prone = (o = {}) => Object.assign({ h: [-10, 8], s: [30, 8], hd: 14, arms: [[-13, 7]], legs: [[-75, 6, 'p']] }, o);
  const push = (sy, arms) => Object.assign(body([-60.7, 12], sy), { arms, legs: [[-60.7, 12, 't']] });
  const onKnees = (sy, arms) => Object.assign(body([-21, 5], sy, T + LEG), { arms, legs: [[-53, 5, 'p', [-21, 5]]] });
  const split = (h, x = 0) => ({ h: [-4 + x, h], s: [-4 + x, h + T], arms: [[4 + x, h + 2], [0 + x, h]], legs: [[26 + x, 3, 'f'], [-41 + x, 12, 't']] });
  const bridge = (hy, o) => back(Object.assign({ h: [10 - hy * 0.16, hy], s: [-29, 7] }, o));
  const front = o => Object.assign({ view: 'front', up: 90 }, o), top = o => Object.assign({ view: 'top', h: [-14, 0], s: [26, 0], hd: 0, legs: [[-79, 10, 'p'], [-79, -10, 'p']] }, o);
  const low = o => Object.assign({ view: 'low' }, o);
  const toe = (angle, x) => [x + FOOT - FOOT * Math.cos(angle * RAD), 3 + FOOT * Math.sin(angle * RAD), 'c']; // heel lifted, toes stay where they were
  const onToes = (o = {}) => { const a = toe(48, 0); return Object.assign({ h: [a[0], a[1] + 65.9], s: [a[0], a[1] + 105.9], arms: [[a[0] + 4, a[1] + 63], [a[0] + 2, a[1] + 63]], legs: [a, toe(48, 4)] }, o); };
  const sideways = (ankle, sy, o, L) => { const b = body(ankle, sy, L); return Object.assign({ view: 'front', lying: 1 }, b, o(b)); };
  const wide = [[-38, 3, 'o'], [38, 3, 'o']], lieSide = (y, up) => ({ view: 'front', lying: 1, h: [-10, 11], s: [29.8, 15], hd: 4, arms: [[23, 4, [13, 21]], [72, 5]], legs: [[-10 - Math.sqrt(4340 - (y - 16) ** 2), y, 'q'], [-75.8, 5, 'q']] });

  const PU = [[43, 3], [46, 3]], PIKE = { h: [-10, 70], s: [13, 37], hd: -108, arms: [[38, 3]], legs: [[-30, 9, 't'], [-27, 9, 't']] };
  const TAPA = low({ s: [0, 45], arms: [[-15, 3], [15, 3]] }), TAPB = low({ s: [0, 45], arms: [[-15, 3], [-9, 42]] }), TAPN = 'Seen from the front';
  const SIDEA = front({ h: [0, 61], s: [0, 101], arms: [[-3, 86], [3, 86]], legs: wide });
  const DOWN = { a: 'Start', b: 'Down' }, UP = { a: 'Start', b: 'Up' };
  const TABLE = [[45, 40, 'p'], [49, 42, 'p']], KNEES = [[-43, 4, 'p', [-10, 4]], [-39, 4, 'p', [-6, 4]]];
  const planksArm = x => [[x + 21, 4, [x, 5]], [x + 24, 4, [x + 3, 5]]];
  const sidePlank = (leg, knees) => sideways(knees ? [-31, 6] : [-60, 8], 37, b => {
    const n = b.g + Math.PI / 2, lowS = at(b.s, n, -11), upS = at(b.s, n, 11), hl = at(b.h, n, -5), hu = at(b.h, n, 5);
    return { arms: [[upS[0] + 3, upS[1] + 43.8], [lowS[0] + 13, 4, [lowS[0], 5]]],
      legs: knees ? [[...at(hu, b.g + Math.PI + 0.02, LEG), 0], [...at(hl, b.g + Math.PI - 0.02, LEG), 0]].map((k, i) => [k[0] - 21, 5 + (i ? 0 : 5), 'q', [k[0], Math.max(5, k[1])]])
        : [leg ? [...at(hu, Math.PI - 0.38, 65.9), 'q'] : [...at(hu, b.g + Math.PI + 0.06, 65.9), 'q'], [...at(hl, b.g + Math.PI - 0.02, 65.9), 'q']] };
  }, knees ? T + LEG : undefined);

  // cap = what the figure does on the way to pose a and to pose b; note = the view; inset = a second, still view
  const FIG = {
    'pushup': { a: push(45, PU), b: push(17, PU), cap: DOWN },
    'knee-push': { a: onKnees(45, PU), b: onKnees(17, PU), cap: DOWN },
    'close-push': { a: push(45, PU), b: push(17, PU), cap: DOWN, inset: { cap: 'Hands, from above', pose: top({ arms: [[30, 5, [26, 13]], [30, -5, [26, -13]]], palms: 1 }) } },
    'stagger-push': { a: push(45, [[34, 3], [53, 3]]), b: push(20.5, [[34, 3], [53, 3]]), cap: DOWN, inset: { cap: 'Hands, from above', pose: top({ arms: [[46, 19, [34, 20]], [14, -19, [19, -20]]], palms: 1 }) } },
    'archer-push': { note: 'Seen from the front', a: low({ s: [0, 40], arms: [[-35, 3], [35, 3, [28, 24]]] }), b: low({ s: [17, 24], arms: [[-35, 3], [35, 3, [43, 20]]] }), cap: { a: 'Start', b: 'Down to one side' } },
    'pike-push': { a: PIKE, b: { h: [2, 65], s: [24, 31.6], hd: -128, arms: PIKE.arms, legs: PIKE.legs }, cap: DOWN },
    'downdog': { a: { h: [-12, 68], s: [12, 36], hd: -108, arms: PIKE.arms, legs: [[-33, 4, 'f'], [-29, 4, 'f']] } },
    'downdog#easy': { a: { h: [-16, 60], s: [10, 29.6], hd: -118, arms: PIKE.arms, legs: [[-32, 11, 't'], [-29, 11, 't']] } },
    'shoulder-tap': { note: TAPN, a: TAPA, b: TAPB, cap: { a: 'Start', b: 'Tap' }, inset: { cap: 'From the side', pose: push(45, PU) } },
    'tap-knee': { note: TAPN, a: low({ ...TAPA, knees: 1 }), b: low({ ...TAPB, knees: 1 }), cap: { a: 'Start', b: 'Tap' }, inset: { cap: 'From the side', pose: onKnees(45, PU) } },

    'squat': { a: stand(), b: { h: [-24, 34], s: [-6, 69.7], hd: 78, arms: [[36, 74], [38, 73]], legs: FEET }, cap: DOWN },
    'squat-half': { a: stand(), b: { h: [-17, 51], s: [-3, 88.5], hd: 82, arms: [[39, 90], [41, 89]], legs: FEET }, cap: { a: 'Start', b: 'Halfway down' } },
    'side-squat': { note: 'Seen from the front', a: SIDEA, b: front({ h: [23, 35], s: [20, 74.9], arms: [[17, 59.9], [23, 59.9]], legs: [wide[0], [38, 3, 'o', [47, 34]]] }), cap: { a: 'Start', b: 'Sit to one side' } },
    'side-small': { note: 'Seen from the front', a: SIDEA, b: front({ h: [13, 53], s: [11, 93], arms: [[8, 78], [14, 78]], legs: [wide[0], [38, 3, 'o', [37, 34]]] }), cap: { a: 'Start', b: 'Small bend' } },
    'split-squat': { a: split(60), b: split(36), cap: DOWN },
    'split-small': { a: split(60), b: split(49), cap: { a: 'Start', b: 'Halfway down' } },
    'rev-lunge': { step: 1, a: stand(), b: split(36, -26), cap: { a: 'Start', b: 'Step back and down' } },
    'kick-squat': { a: { h: [0, 68], s: [0, 108], arms: [[5, 65], [3, 65]], legs: [[6, 3, 'f'], [-19, 12, 't']] }, b: { h: [-24, 37], s: [-2, 70.4], hd: 76, arms: [[40, 74], [42, 73]], legs: [[6, 3, 'f'], [-19, 12, 't']] }, cap: DOWN },
    'calf': { a: stand(), b: onToes(), cap: UP },
    'calf-wall': { wall: 44, a: stand({ arms: [[37, 103], [37, 100]] }), b: onToes({ arms: [[37, 103], [37, 100]] }), cap: UP },
    'calf-one': { wall: 44, a: stand({ arms: [[37, 103], [37, 100]], legs: [FEET[0], [-26, 34, 'p']] }), b: onToes({ arms: [[37, 103], [37, 100]], legs: [toe(48, 0), [-22, 42.4, 'p']] }), cap: UP },

    'bridge': { a: back(), b: bridge(27), cap: UP },
    'bridge-small': { a: back(), b: bridge(16), cap: { a: 'Start', b: 'Up a little' } },
    'bridge-hold': { a: bridge(27) },
    'bridge-march': { a: bridge(27), b: bridge(27, { legs: [[38, 60, 'p'], [44, 3, 'f']] }), cap: { a: 'Hips up', b: 'Lift one knee' } },
    'bridge-one': { a: back({ legs: [[60, 48, 'p'], [40, 3, 'f']] }), b: bridge(27, { legs: [[60, 63, 'p'], [40, 3, 'f']] }), cap: UP },
    'hinge': { a: stand({ arms: [[3, 75], [5, 75]] }), b: { h: [-18, 64], s: [17, 83.4], arms: [[-10, 72], [-8, 73]], legs: FEET }, cap: { a: 'Start', b: 'Bottom back, lean' } },
    'hinge-one': { a: stand({ legs: [FEET[0], [-12, 12, 't']] }), b: { h: [-5, 67], s: [34, 75], arms: [[38, 32], [41, 33]], legs: [FEET[0], [-70, 76, 'p']] }, cap: { a: 'Start', b: 'Lean, leg goes back' } },
    'side-leg': { note: 'Seen from the front', a: lieSide(15), b: lieSide(44), cap: UP },
    'side-leg-small': { note: 'Seen from the front', a: lieSide(15), b: lieSide(29), cap: { a: 'Start', b: 'Up a little' } },

    'deadbug': { a: back({ arms: [[-30, 50], [-26, 50]], legs: TABLE }), b: back({ arms: [[-30, 50], [-73, 13]], legs: [[75, 16, 'p'], TABLE[1]] }), cap: { a: 'Start', b: 'Reach' } },
    'heel-tap': { a: back({ legs: TABLE }), b: back({ legs: [[43, 4, 'h'], TABLE[1]] }), cap: { a: 'Start', b: 'Touch one heel down' } },
    'leg-lower': { a: back({ legs: [[14, 72, 'p'], [18, 71, 'p']] }), b: back({ legs: [[70, 33, 'p'], [69, 36, 'p']] }), cap: { a: 'Start', b: 'Lower slowly' } },
    'hollow': { a: back({ s: [-29, 16], hd: 155, arms: [[-68, 36], [-70, 32]], legs: [[74, 22, 'p'], [73, 26, 'p']] }) },
    'hollow-tuck': { a: back({ s: [-28, 18], hd: 145, arms: [[15, 26], [16, 30]], legs: [[46, 38, 'p'], [50, 40, 'p']] }) },
    'plank': { a: { ...push(26.5, planksArm(45)), hd: 4 } },
    'knee-plank': { a: { ...onKnees(26.5, planksArm(47)), hd: 8 } },
    'plank-long': { a: { ...push(23, [[78, 4, [56, 5]], [81, 4, [59, 5]]]), hd: 4 } },
    'side-plank': { note: 'Seen from the front', a: sidePlank() },
    'side-plank-knee': { note: 'Seen from the front', a: sidePlank(0, 1) },
    'side-plank-leg': { note: 'Seen from the front', a: sidePlank(1) },

    'birddog': { a: four(), b: four({ arms: [[30, 3], [73, 52]], legs: [[-74, 44, 'p'], KNEES[1]] }), cap: { a: 'Start', b: 'Reach and hold' } },
    'birddog-leg': { a: four(), b: four({ legs: [[-74, 44, 'p'], KNEES[1]] }), cap: { a: 'Start', b: 'Reach one leg back' } },
    'back-lift': { a: prone(), b: prone({ s: [28, 20], hd: 8, arms: [[-14, 25]], legs: [[-74, 20, 'p']] }), cap: { a: 'Start', b: 'Chest and legs up' } },
    'chest-lift': { a: prone(), b: prone({ s: [28, 20], hd: 8, arms: [[-14, 25]] }), cap: { a: 'Start', b: 'Only the chest up' } },
    'angel': { note: 'Seen from above', a: top({ arms: [[69, 17], [69, -17]] }), b: top({ arms: [[-16, 18], [-16, -18]] }), cap: { a: 'Arms in front', b: 'Sweep to your hips' }, inset: { cap: 'Chest a little up', pose: prone({ s: [28, 17], hd: 4, arms: [[70, 24]] }) } },
    'table-hold': { a: { h: [6, 8], s: [-17, 40.7], hd: 110, arms: [[-28, 3]], legs: [[49, 3, 'f']] }, b: { h: [17, 40], s: [-23, 43], hd: 155, arms: [[-28, 3]], legs: [[49, 3, 'f']] }, cap: { a: 'Start', b: 'Lift and hold' } },
    'rev-plank': { a: { h: [10, 8], s: [-14, 40], hd: 110, arms: [[-31, 3]], legs: [[75.7, 5, 'u']] }, b: { h: [12.8, 25.4], s: [-25.3, 37.7], hd: 160, arms: [[-31, 3]], legs: [[75.7, 5, 'u']] }, cap: { a: 'Start', b: 'Lift and hold' } },

    'march': { a: stand({ arms: [[3, 66], [3, 66]] }), b: stand({ arms: [[-16, 76], [24, 88]], legs: [[26, 36, 'f'], FEET[1]] }), cap: { a: 'One knee up', b: 'Then the other' } },
    'arm-circles': { circle: 1, a: stand(), cap: { a: 'Up and around', b: 'Up and around' } },
    'arm-circles#easy': { note: 'Seen from the front', circle: 2, a: front({ h: [0, 69], s: [0, 109], arms: [[-55, 109], [55, 109]], legs: [[-9, 3, 'o'], [9, 3, 'o']] }), cap: { a: 'Small slow circles', b: 'Small slow circles' } },
    'cat-cow': { a: four({ curve: 15, hd: -70 }), b: four({ curve: -8, hd: 42 }), cap: { a: 'Round your back', b: 'Let your belly sink' } },
    'child': { a: { h: [-36, 21], s: [3, 14], hd: -6, arms: [[46, 4]], legs: [[-43, 4, 'p', [-10, 5]]] } },
    'child#easy': { a: { h: [-25, 34], s: [9, 13], hd: -3, arms: [[30, 4, [17, 5]]], legs: [[-43, 4, 'p', [-10, 5]]] } },
    'hip-stretch': { arrow: [[-30, 48], [-13, 48]], a: { h: [-4, 36], s: [-2, 76], arms: [[20, 43], [23, 43]], legs: [[28, 3, 'f'], [-49, 5, 'p', [-16, 5]]] } },
    'hip-stretch#easy': { arrow: [[-34, 50], [-17, 50]], a: { h: [-8, 37], s: [-8, 77], arms: [[14, 43], [17, 43]], legs: [[22, 3, 'f'], [-44, 5, 'p', [-12, 5]]] } },
    'open-side': { a: four(), b: four({ hd: 62, arms: [[31, 90, null, 'z'], [34, 3]] }), cap: { a: 'Bring it down', b: 'Reach up and look up' } },
    'open-side#easy': { a: four(), b: four({ hd: 45, arms: [[37, 50, [32, 68], 'z'], [34, 3]] }), cap: { a: 'Bring it down', b: 'Turn the elbow up' } },
    'ham-stretch': { a: { h: [-20, 8], s: [8, 36.5], hd: 32, arms: [[45, 15]], legs: [[46, 5, 'u']] } },
    'ham-stretch#easy': { a: { h: [-20, 8], s: [0, 42.6], hd: 45, arms: [[26, 21]], legs: [[41, 5, 'u']] } },
    'cobra': { a: prone({ s: [25.7, 26], hd: 60, arms: [[48.5, 4, [27, 4.5]]] }) },
    'cobra#easy': { a: prone({ s: [30, 9], hd: 17, arms: [[50, 4, [37, 4]]] }) },
    'knees-chest': { a: back({ arms: [[0, 36, [-19, 25]]], legs: [[25, 20, 'p', [-2, 38]]] }) },
    'knees-chest#easy': { a: back({ arms: [[0, 36, [-19, 25]], [2, 35, [-17, 24]]], legs: [[25, 20, 'p', [-2, 38]], [44, 3, 'f']] }) },
    'deep-squat': { a: { h: [-22, 21], s: [-2, 55.6], hd: 72, arms: [[32, 58], [34, 57]], legs: FEET } },
    'deep-squat#easy': { a: { h: [-25, 33], s: [-5, 67.6], hd: 74, arms: [[9, 37], [12, 37]], legs: FEET } },
    'chest-open': { arrow: [[-32, 88], [-40, 70]], a: stand({ hd: 95, arms: [[-25, 74], [-24, 73]] }) },
    'chest-open#easy': { a: stand({ arms: [[-6, 78], [-4, 78]] }) },
    'calf-stretch': { wall: 54, a: { h: [-4, 60], s: [10, 97.5], arms: [[47, 100], [47, 97]], legs: [[20, 3, 'f'], [-31, 3, 'f']] } },
    'calf-stretch#easy': { wall: 50, a: { h: [-2, 64], s: [6, 103.2], arms: [[43, 104], [43, 101]], legs: [[17, 3, 'f'], [-18, 3, 'f']] } }
  };
  const AMP = { 'march#easy': 0.5, 'hinge#easy': 0.5, 'cat-cow#easy': 0.5 };
  const get = id => FIG[id] || FIG[id.replace('#easy', '')];

  /* ---------- skeleton ---------- */
  function ik(r, e, len, sg) { // middle joint; close to full reach the limb is eased straight, so it never snaps
    const d = dist(r, e) || 0.01, full = 2 * len, k = 0.88 * full, q = Math.min(full, d < k ? d : k + (d - k) * 1.6), w = Math.sqrt(Math.max(0, len * len - q * q / 4));
    return [(r[0] + e[0]) / 2 - sg * w * (e[1] - r[1]) / d, (r[1] + e[1]) / 2 + sg * w * (e[0] - r[0]) / d];
  }
  const slope = y => -Math.asin(Math.max(0, Math.min(1, (y - 3) / FOOT)));
  function roots(K) { // shoulders and hips
    const n = K.g + Math.PI / 2, f = K.view !== 'side', u = K.lying ? 11 : 11.5;
    K.arms.forEach((l, i) => { l.r = K.view === 'low' ? [K.s[0] + (i ? 12 : -12), K.s[1]] : f ? at(K.s, n, i ? -u : u) : l.o ? [K.s[0] + 2.5, K.s[1] + 0.8] : K.s; });
    K.legs.forEach((l, i) => { l.r = f ? at(K.h, n, i ? -5 : 5) : l.o ? [K.h[0] + 2.5, K.h[1] + 0.8] : K.h; });
  }
  const sign = (K, i, leg) => K.view === 'side' ? (leg ? 1 : -1) : i ? 1 : -1;
  function resolve(p) {
    const K = { view: p.view || 'side', lying: p.lying, knees: p.knees, palms: p.palms, s: p.s, h: p.h || p.s, curve: p.curve || 0 };
    K.g = K.view === 'low' ? Math.PI / 2 : dir(K.h, K.s); if (K.view !== 'low') K.s = at(K.h, K.g, T); K.hd = p.hd != null ? p.hd * RAD : K.g;
    const limb = (l, o) => ({ e: [l[0] + (o ? 2.5 : 0), l[1] + (o ? 0.8 : 0)], l, o });
    const two = a => a.length > 1 ? a.map(l => limb(l)) : [limb(a[0]), limb(a[0], 1)]; // a missing far limb runs next to the near one
    K.arms = two(p.arms); K.legs = p.legs ? two(p.legs) : []; roots(K);
    const shift = (m, o) => o ? [m[0] + 2.5, m[1] + 0.8] : m;
    K.arms.forEach((l, i) => { l.m = l.l[2] ? shift(l.l[2], l.o) : ik(l.r, l.e, ARM, sign(K, i)); l.z = l.l[3]; l.fix = !!l.l[2]; });
    K.legs.forEach((l, i) => {
      l.m = l.l[3] ? shift(l.l[3], l.o) : ik(l.r, l.e, LEG, sign(K, i, 1)); l.fix = !!l.l[3]; const f = l.l[2], g = dir(l.m, l.e), y = l.e[1];
      l.kind = f; l.f = f === 'f' ? 0 : f === 't' || f === 'c' ? slope(y) : f === 'u' ? 80 * RAD : f === 'h' ? 22 * RAD : f === 'o' ? (i ? 0 : Math.PI) : f === 'q' ? g : g + 25 * RAD * Math.max(0, Math.min(1, (y - 6) / 8));
      l.toe = at(l.e, l.f, FOOT);
    });
    return K;
  }
  function between(A, B, p, step) {
    const K = { view: A.view, lying: A.lying, knees: A.knees, palms: A.palms, curve: num(A.curve, B.curve, p), g: turn(A.g, B.g, p), hd: turn(A.hd, B.hd, p) };
    const still = (a, b) => dist(a, b) < 0.7;
    K.legs = A.legs.map((a, i) => { // feet first: they decide where the body is
      const b = B.legs[i], l = { o: a.o, kind: p < 0.5 ? a.kind : b.kind, f: turn(a.f, b.f, p) };
      if (still(a.e, b.e) && (a.e[1] < 14 || a.view === 'top')) { l.e = a.e; l.foot = 1; } // stays on the floor
      else if (/[fc]/.test(a.kind) && /[fc]/.test(b.kind) && dist(a.toe, b.toe) < 1) { l.e = at(a.toe, l.f + Math.PI, FOOT); l.foot = 1; } // only the heel lifts
      else if (step && b.e[1] < 14) l.e = [num(a.e[0], b.e[0], p), num(a.e[1], b.e[1], p) + 7 * Math.sin(Math.PI * p)];
      if (a.fix && b.fix && still(a.m, b.m) && a.m[1] < 7) l.knee = a.m;
      return l;
    });
    const j = K.legs.findIndex(l => l.foot);
    if (K.view === 'low') K.s = mix(A.s, B.s, p);
    else if (still(A.h, B.h)) K.h = A.h;
    else if (dist(A.s, B.s) < 2) { K.s = mix(A.s, B.s, p); K.h = at(K.s, K.g + Math.PI, T); }
    else if (j >= 0) { const kn = K.legs[j].knee, pa = kn || A.legs[j].e, pb = kn || B.legs[j].e, off = A.legs[j].o ? 0 : 0; K.h = at(kn || K.legs[j].e, turn(dir(pa, A.h), dir(pb, B.h), p), num(dist(pa, A.h), dist(pb, B.h), p) + off); }
    else K.h = mix(A.h, B.h, p);
    if (!K.s) K.s = at(K.h, K.g, T); if (!K.h) K.h = K.s;
    K.arms = A.arms.map(a => ({ o: a.o })); roots(K);
    const swing = (l, a, b, soft = 0) => { // rotate both bones from pose to pose
      const a1 = dir(a.r, a.m), b1 = dir(b.r, b.m), a2 = wrap(dir(a.m, a.e) - a1), b2 = wrap(dir(b.m, b.e) - b1), g = turn(a1, b1, p);
      l.m = at(l.r, g - soft / 2, num(dist(a.r, a.m), dist(b.r, b.m), p)); l.e = at(l.m, g + num(a2, b2, p) + soft / 2, num(dist(a.m, a.e), dist(b.m, b.e), p));
    };
    K.legs.forEach((l, i) => {
      const a = A.legs[i], b = B.legs[i];
      if (!l.e) swing(l, a, b); else if (l.knee) l.m = l.knee; else if (a.fix || b.fix) l.m = mix(a.m, b.m, p); else l.m = ik(l.r, l.e, LEG, sign(K, i, 1));
      if (!l.foot && !step && l.e[1] < 3) l.e[1] = 3;
      if (l.kind === 'o') l.f = i ? 0 : Math.PI;
    });
    K.arms.forEach((l, i) => {
      const a = A.arms[i], b = B.arms[i];
      if (b.z && !still(a.e, b.e)) { // the arm opens towards you: it looks shorter on the way
        const g = (-90 + 180 * p) * RAD, f = (r, c) => [l.r[0] + c * Math.cos(g) + num(a[r][0] - a.r[0], b[r][0] - b.r[0], p), l.r[1] + num(a[r][1] - a.r[1], b[r][1] - b.r[1], (1 + Math.sin(g)) / 2)];
        l.m = f('m', 9); l.e = f('e', 15);
      } else if (still(a.e, b.e) && !(A.view === 'front' && !a.fix && a.e[1] > 20)) { l.e = a.e; l.m = a.fix && b.fix ? mix(a.m, b.m, p) : ik(l.r, l.e, ARM, sign(K, i)); }
      else if (K.view === 'low') { l.e = [num(a.e[0], b.e[0], Math.pow(p, 1.7)), num(a.e[1], b.e[1], Math.pow(p, 0.8))]; l.m = ik(l.r, l.e, ARM, sign(K, i)); } // up first, then across, elbow out
      else swing(l, a, b, K.view === 'side' && (a.e[1] < 5) ? -sign(K, i) * Math.sin(Math.PI * p) : 0); // a hand that leaves the floor is lifted with a soft elbow
    });
    return K;
  }
  // o: p 0..1 from start pose to end pose, side 0/1 (exercises with two sides), rep (for exercises that change side each time)
  function skeleton(id, o = {}) {
    const d = get(id), alt = !!(o.alt != null ? o.alt : (o.rep || 0) % 2), A = resolve(d.a); let p = o.p == null ? 1 : o.p, K, flip = false;
    if (d.circle) {
      K = A; const g = o.p == null ? 0.42 : p;
      if (d.circle === 1) K.arms.forEach((l, i) => { const q = (g * 360 - 90 - i * 9) * RAD; l.m = at(l.r, q, ARM); l.e = at(l.r, q, 2 * ARM); });
      else K.arms.forEach((l, i) => { const q = 12 * RAD * Math.sin(g * 2 * Math.PI), w = 1 - 0.04 * (1 + Math.cos(g * 2 * Math.PI)), m = i ? q : Math.PI - q; l.m = at(l.r, m, ARM * w); l.e = at(l.r, m, 2 * ARM * w); });
    } else if (!d.b) K = A;
    else {
      const amp = AMP[id]; if (amp) p = id.startsWith('cat') ? 0.5 + (p - 0.5) * amp : p * amp;
      const B = resolve(d.b);
      if (alt && A.view === 'side') { // the other arm and leg do the work; what stays on the floor stays exactly there
        for (const k of ['arms', 'legs']) { const b = B[k].slice(); B[k] = b.map((x, i) => { const n = 1 - i, q = dist(A[k][n].e, b[n].e) < 0.7 ? A[k][i] : b[n]; return Object.assign({}, q); }); }
      } else flip = alt;
      K = between(A, B, p, d.step);
    }
    if (o.side) { if (K.view === 'side') ['arms', 'legs'].forEach(k => { if (!K[k][1].o) K[k] = [K[k][1], K[k][0]]; }); else flip = !flip; }
    K.flip = flip; K.wall = d.wall; K.breath = o.breath || 0; return K;
  }

  /* ---------- drawing ---------- */
  function render(K, o = {}) {
    const out = [], box = [1e9, 1e9, -1e9, -1e9], mx = K.flip ? -1 : 1, f1 = n => +n.toFixed(1);
    const see = (a, r = 0) => { const x = mx * a[0], y = -a[1]; box[0] = Math.min(box[0], x - r); box[1] = Math.min(box[1], y - r); box[2] = Math.max(box[2], x + r); box[3] = Math.max(box[3], y + r); return [x, y]; };
    const xy = a => f1(a[0]) + ' ' + f1(a[1]);
    const part = (d, fill, w = 2.4) => out.push({ d, fill, stroke: C.out, 'stroke-width': w, 'paint-order': 'stroke' });
    const ink = (pts, col, w) => out.push({ d: 'M' + pts.map(a => xy(see(a, w / 2))).join('L'), fill: 'none', stroke: col, 'stroke-width': w, 'paint-order': 'normal' });
    function taper(a, r, b, s) { // two circles and the skin around them
      const p = see(a, r), q = see(b, s), d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d <= Math.abs(r - s) + 0.05) { const [c, k] = r > s ? [p, r] : [q, s]; return `M${f1(c[0] - k)} ${f1(c[1])}A${k} ${k} 0 1 0 ${f1(c[0] + k)} ${f1(c[1])}A${k} ${k} 0 1 0 ${f1(c[0] - k)} ${f1(c[1])}Z`; }
      const g = Math.atan2(q[1] - p[1], q[0] - p[0]), w = Math.acos((r - s) / d);
      return `M${xy(at(p, g + w, r))}L${xy(at(q, g + w, s))}A${f1(s)} ${f1(s)} 0 ${w > Math.PI / 2 ? 1 : 0} 0 ${xy(at(q, g - w, s))}L${xy(at(p, g - w, r))}A${f1(r)} ${f1(r)} 0 ${w < Math.PI / 2 ? 1 : 0} 0 ${xy(at(p, g + w, r))}Z`;
    }
    function smooth(pts) { // soft closed outline through the points
      const q = pts.map(a => see(a)), n = q.length; let d = 'M' + xy(q[0]);
      for (let i = 0; i < n; i++) { const a = q[(i + n - 1) % n], b = q[i], c = q[(i + 1) % n], e = q[(i + 2) % n]; d += `C${f1(b[0] + (c[0] - a[0]) / 6)} ${f1(b[1] + (c[1] - a[1]) / 6)} ${f1(c[0] - (e[0] - b[0]) / 6)} ${f1(c[1] - (e[1] - b[1]) / 6)} ${xy(c)}`; }
      return d + 'Z';
    }
    const frame = (c, g, left = 1) => (x, y) => [c[0] + Math.cos(g) * x - Math.sin(g) * y * left, c[1] + Math.sin(g) * x + Math.cos(g) * y * left];
    const dot = (a, r, col) => out.push({ d: taper(a, r, a, r), fill: col, stroke: 'none', 'stroke-width': 0, 'paint-order': 'normal' });

    function arm(l, P, big) {
      const g = dir(l.m, l.e), side = K.view === 'side', onFloor = K.view !== 'top' && l.e[1] < 9 && Math.sin(g) < 0.15, w = onFloor ? Math.min(1, (9 - l.e[1]) / 5) : 0;
      const flat = K.view === 'side' || K.lying ? (Math.cos(g) < -0.75 ? Math.PI : 0) : g, hand = K.view === 'low' && onFloor ? -90 * RAD : turn(g, flat, w), k = big || 1;
      const tip = at(l.e, hand, K.view === 'low' && onFloor ? 0.5 : 5.5 * k);
      part(taper(l.m, 3.7, l.e, 2.5 * k) + taper(l.e, 2.8 * k, tip, 2.3 * k) + (K.view === 'low' && onFloor ? taper([l.e[0] - 2.5, 2.4], 2.2, [l.e[0] + 2.5, 2.4], 2.2) : taper(l.e, 1.6, at(l.e, hand + (side ? 0.75 : 0.6) * (w > 0.5 ? 0.6 : 1), 4.6 * k), 1.2)) + taper(l.r, 4.4, l.m, 3.7), P.skin);
      part(taper(l.r, side ? 5.9 : 5.4, mix(l.r, l.m, 0.56), 5.2), P.shirt);
    }
    function shoe(l, P) {
      if (l.kind === 'o' || l.kind === 'q') { const t = l.kind === 'q' ? at(l.e, l.f, 5) : [l.e[0] + Math.cos(l.f) * 5.5, l.e[1] - 0.2]; part(taper(l.e, 3.3, t, 3), P.shoe); if (l.kind === 'o') ink([[l.e[0] - Math.cos(l.f) * 2, 0.7], [t[0] + Math.cos(l.f) * 2, 0.7]], P.sole, 1.5); else { const n = l.f + Math.PI / 2; ink([at(at(t, l.f, 2.4), n, 1.8), at(at(t, l.f, 2.4), n, -1.8)], P.sole, 1.5); } return; }
      const F = frame(l.e, l.f, K.view === 'top' ? 0.7 : 1);
      part(smooth([F(-4.4, -2.4), F(-4.4, 1.6), F(-2.6, 4.6), F(2.6, 4.2), F(7, 1.8), F(11.2, 0.9), F(12.6, -1.4), F(10.6, -2.9), F(3, -2.9)]), P.shoe);
      ink([F(-3.6, -2.5), F(10.8, -2.5)], P.sole, 1.4);
    }
    function leg(l, P, i) {
      const g = dir(l.m, l.e), side = K.view === 'side', calf = side ? at(at(l.m, g, dist(l.m, l.e) * 0.3), g - Math.PI / 2, 1.3) : at(l.m, g, dist(l.m, l.e) * 0.3);
      part(taper(l.m, 4.7, calf, 4.7) + taper(calf, 4.7, l.e, 2.8) + taper(l.r, 6, l.m, 4.9), P.skin); shoe(l, P);
      part(taper(l.r, side ? 7.6 : 6.4, mix(l.r, l.m, 0.66), side ? 6.6 : 6.3), P.shorts);
    }
    function torsoSide(shorts) {
      const { h, s, g } = K, m = mix(h, s, 0.5), c = at(m, g + Math.PI / 2, K.curve * 2), b = K.breath;
      const spine = t => { const u = 1 - t, q = t > 1 ? null : [u * u * h[0] + 2 * u * t * c[0] + t * t * s[0], u * u * h[1] + 2 * u * t * c[1] + t * t * s[1]], e = Math.min(1, t), z = [2 * (1 - e) * (c[0] - h[0]) + 2 * e * (s[0] - c[0]), 2 * (1 - e) * (c[1] - h[1]) + 2 * e * (s[1] - c[1])], k = Math.atan2(z[1], z[0]); return [q || at(s, k, (t - 1) * T), k]; };
      const off = (t, w) => { const [q, k] = spine(t); return at(q, k + Math.PI / 2, w); }; // + = back, - = front
      if (shorts) return part(taper(h, 7.6, spine(0.22)[0], 6.6), C.near.shorts);
      part(smooth([off(0.06, 7.3), off(0.34, 5.9), off(0.62, 6.9), off(0.88, 6.8), off(1.06, 3.6), off(1.07, -2.6), off(0.93, -7.2 - b * 0.7), off(0.68, -8.4 - b * 1.5), off(0.36, -6.9 - b * 0.9), off(0.06, -7.3), off(0.03, 0)]), C.near.shirt);
    }
    function torsoFront() {
      const { h, s, g } = K, b = K.breath * 0.7, q = (t, w) => at(at(h, g, t * T), g + Math.PI / 2, w), P = C.near;
      part(smooth([q(-0.1, 8), q(0.25, 8.6), q(0.25, -8.6), q(-0.1, -8), q(-0.16, 0)]), P.shorts);
      part(smooth([q(0.12, 8.8), q(0.4, 8.6 + b * 0.6), q(0.72, 11 + b), q(0.94, 13.5), q(1.07, 8), q(1.11, 0), q(1.07, -8), q(0.94, -13.5), q(0.72, -11 - b), q(0.4, -8.6 - b * 0.6), q(0.12, -8.8)]), P.shirt);
    }
    function headSide() {
      const g = K.hd, c = at(K.s, g, 18), F = (x, y) => [c[0] + Math.cos(g) * y + Math.sin(g) * x, c[1] + Math.sin(g) * y - Math.cos(g) * x]; // x = towards the face, y = towards the top
      part(taper(at(K.s, K.g, 1), 4.6, F(-1.6, -5), 4.1), C.near.skin);
      part(smooth([F(-6.5, -3.5), F(-7.6, 2.5), F(-4, 8), F(2, 8.7), F(6.4, 5.8), F(7.1, 2), F(7.2, 0.9), F(10, -1.9), F(8, -3), F(8, -5), F(7, -8.2), F(3.6, -8.8), F(-1, -6)]), C.near.skin);
      part(smooth([F(7.6, 5), F(7.4, 8.4), F(2.6, 11), F(-4, 10.2), F(-8.6, 5.6), F(-8.6, -0.6), F(-6.6, -4.8), F(-4.6, -3.6), F(-3.9, 0.6), F(-1.2, 3.4), F(2, 4.4)]), C.hair, 1.6);
      part(taper(F(-1.9, 0.4), 1.7, F(-1.6, -1.5), 1), C.near.skin, 1);
      dot(F(4.6, 1.3), 1.05, C.dark); ink([F(3.2, 3.7), F(6, 3.6)], C.dark, 0.9); ink([F(7.2, -5.2), F(5.6, -5.5), F(4.5, -4.8)], '#8c4a35', 0.9);
    }
    function headFront(back) {
      const low = K.view === 'low', g = K.view === 'front' && !K.lying ? K.g : low ? Math.PI / 2 : K.hd, c = at(K.s, g, low ? 13 : 18.5), F = (x, y) => [c[0] + Math.cos(g) * y + Math.sin(g) * x, c[1] + Math.sin(g) * y - Math.cos(g) * x], S = C.near.skin;
      if (!low) part(taper(at(K.s, K.g, K.lying ? 4.5 : 1.5), 4.6, F(0, -5), 4.2), S);
      part(taper(F(-7.2, 0.3), 1.6, F(-6.9, -1.6), 1.2) + taper(F(7.2, 0.3), 1.6, F(6.9, -1.6), 1.2), S, 1.6);
      part(smooth([F(0, -9.2), F(4.2, -7.8), F(6.7, -3.2), F(7.2, 2.5), F(5.2, 7.6), F(0, 9.4), F(-5.2, 7.6), F(-7.2, 2.5), F(-6.7, -3.2), F(-4.2, -7.8)]), S);
      if (back) return part(smooth([F(0, -7.6), F(4.6, -6), F(6.9, -1), F(7.5, 3.5), F(5.6, 8.6), F(0, 10.6), F(-5.6, 8.6), F(-7.5, 3.5), F(-6.9, -1), F(-4.6, -6)]), C.hair, 1.2);
      part(smooth([F(-7.4, 1.4), F(-7.7, 5.8), F(-4.6, 10), F(1, 11.1), F(6, 9), F(7.8, 5), F(7.4, 1.4), F(6.1, 4), F(3, 5.6), F(-2.6, 4.8), F(-6, 4.2)]), C.hair, 1.4);
      dot(F(-2.8, 0.6), 1, C.dark); dot(F(2.8, 0.6), 1, C.dark); ink([F(-4.2, 2.9), F(-1.7, 3)], C.dark, 0.9); ink([F(1.7, 3), F(4.2, 2.9)], C.dark, 0.9);
      ink([F(0.2, 0), F(0.9, -2.4), F(-0.4, -2.6)], '#b9785a', 0.9); ink([F(-2.2, -4.9), F(0, -5.8), F(2.2, -4.9)], '#8c4a35', 1);
    }
    function low() { // push-up position seen from the front: the body goes away from you
      const s = K.s, P = C.far, hip = [s[0] * 0.75, s[1] * 0.58 + 2], end = K.knees ? 6 : 4.5;
      [-1, 1].forEach(i => { const h = [hip[0] + i * 4.2, hip[1]], e = [i * 6.5, end]; part(taper(h, 4.2, e, K.knees ? 3.8 : 2.6), P.skin); if (!K.knees) part(taper(e, 2.8, [e[0], 3], 2.8), P.shoe); part(taper(h, 5, mix(h, e, 0.5), 4.2), P.shorts); });
      part(smooth([[s[0] - 9, s[1] - 4], [hip[0] - 8, hip[1] + 1], [hip[0], hip[1] - 2.5], [hip[0] + 8, hip[1] + 1], [s[0] + 9, s[1] - 4], [s[0], s[1]]]), P.shirt);
      part(smooth([[s[0] - 14, s[1] - 1], [s[0] - 9, s[1] + 4.6], [s[0], s[1] + 5.4], [s[0] + 9, s[1] + 4.6], [s[0] + 14, s[1] - 1], [s[0] + 9.5, s[1] - 9 - K.breath], [s[0], s[1] - 10.5 - K.breath], [s[0] - 9.5, s[1] - 9 - K.breath]]), C.near.shirt);
    }

    if (K.wall) { see([K.wall, 138]); ink([[K.wall + 2, 0], [K.wall + 2, 136]], C.floor, 4); }
    const N = C.near, Fa = C.far;
    if (K.view === 'side') { arm(K.arms[1], Fa); leg(K.legs[1], Fa); torsoSide(1); leg(K.legs[0], N); torsoSide(); headSide(); arm(K.arms[0], N); }
    else if (K.view === 'low') { low(); const [a, b] = K.arms, up = l => l.e[1] > 12; [a, b].filter(l => !up(l)).forEach(l => arm(l, N)); headFront(); [a, b].filter(up).forEach(l => arm(l, N)); }
    else if (K.view === 'top') { K.legs.forEach(l => leg(l, N)); torsoFront(); headFront(1); K.arms.forEach(l => arm(l, N)); if (K.palms) K.arms.forEach(l => out.push({ d: taper(at(l.e, dir(l.m, l.e), 2), 6, at(l.e, dir(l.m, l.e), 2), 6), fill: 'none', stroke: C.mark, 'stroke-width': 2, 'paint-order': 'normal' })); }
    else if (K.lying) { arm(K.arms[1], Fa); leg(K.legs[1], Fa); leg(K.legs[0], N); torsoFront(); headFront(); arm(K.arms[0], N); }
    else { K.legs.forEach(l => leg(l, N)); torsoFront(); headFront(); K.arms.forEach(l => arm(l, N)); }
    if (o.arrow) { const [a, b] = o.arrow, g = dir(a, b); ink([a, b], C.mark, 3.6); ink([at(b, g + 2.5, 7), b, at(b, g - 2.5, 7)], C.mark, 3.6); }
    return { parts: out, box };
  }

  /* ---------- pictures ---------- */
  const NS = 'http://www.w3.org/2000/svg', esc = o => Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(' ');
  const cache = {};
  function area(id) { // one picture area that holds the whole movement, both sides included, so the view never jumps
    if (cache[id]) return cache[id]; const d = get(id), b = [1e9, 1e9, -1e9, -1e9];
    for (const side of [0, 1]) for (const alt of [0, 1]) for (let p = 0; p <= 1.001; p += 0.125) { const q = render(skeleton(id, { p, side: hasSides(id) ? side : 0, alt: hasAlt(id) ? alt : 0 }), { arrow: d.arrow }).box; b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[2]); b[3] = Math.max(b[3], q[3]); }
    return cache[id] = fit(b, d.a.view === 'top');
  }
  const fit = (b, noFloor) => [b[0] - 5, b[1] - 4, b[2] - b[0] + 10, Math.max(noFloor ? -1e9 : 3, b[3] + 2) - b[1] + 4];
  const ex = id => (root.EXERCISES || (typeof require !== 'undefined' ? require('./exercises.js') : {}))[id.replace('#easy', '')] || {};
  const hasSides = id => ex(id).sides === 2, hasAlt = id => !!ex(id).alt || id.startsWith('march') || id.startsWith('open-side');
  const floorLine = v => `<path class="floor" d="M${v[0] + 2} 1.2H${v[0] + v[2] - 2}" stroke="${C.floor}" stroke-width="2.6" fill="none"/>`;
  const wrapSvg = (v, label, inner) => `<svg class="fig" role="img" aria-label="${label}" viewBox="${v.map(n => n.toFixed(1)).join(' ')}" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  const label = id => { const d = get(id); return 'Drawing: ' + (d.b ? d.cap.a + ', then ' + d.cap.b : d.cap ? d.cap.a : 'Hold'); };
  function still(id, o = {}) { // one picture as text
    const d = get(id), r = render(skeleton(id, o), { arrow: o.small ? null : d.arrow }), v = o.small ? fit(r.box, d.a.view === 'top') : area(id);
    return wrapSvg(v, label(id), (d.a.view === 'top' ? '' : floorLine(v)) + r.parts.map(p => `<path ${esc(p)}/>`).join(''));
  }
  const figure = (id, o) => still(id, Object.assign({}, o && o.small ? { small: 1 } : {}));
  function inset(id, side) {
    const d = get(id).inset; if (!d) return ''; const K = resolve(d.pose); K.breath = 0; K.flip = false; if (side && K.view === 'top') K.arms = K.arms.map((l, i) => ({ ...K.arms[1 - i], r: l.r, e: [K.arms[1 - i].e[0], -K.arms[1 - i].e[1]], m: [K.arms[1 - i].m[0], -K.arms[1 - i].m[1]] }));
    const r = render(K), v = fit(r.box, d.pose.view === 'top');
    return wrapSvg(v, d.cap, (d.pose.view === 'top' ? '' : floorLine(v)) + r.parts.map(p => `<path ${esc(p)}/>`).join(''));
  }
  function paintInto(svg, id, o) { // moves the paths of a picture that is already on the page
    const parts = render(skeleton(id, o), { arrow: get(id).arrow }).parts, els = svg._parts || (svg._parts = [...svg.querySelectorAll('path:not(.floor)')]), old = svg._old || (svg._old = []);
    while (els.length < parts.length) els.push(svg.appendChild(document.createElementNS(NS, 'path')));
    while (els.length > parts.length) els.pop().remove();
    parts.forEach((p, i) => { const was = old[i] || {}; for (const k in p) if (p[k] !== was[k]) els[i].setAttribute(k, p[k]); }); svg._old = parts;
  }
  const api = { FIG, get, skeleton, render, still, figure, inset, paintInto, hasAlt, hasSides, T, ARM, LEG };
  if (typeof module !== 'undefined') module.exports = api;
  root.FIGURES = api;
})(typeof self !== 'undefined' ? self : globalThis);
