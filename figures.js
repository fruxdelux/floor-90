/* Drawings. Each pose is a small list of points (x right, y up, floor = 0); limb lengths are fixed
   so every figure has the same proportions, and elbows/knees are worked out from hand/foot position. */
(function (root) {
  const T = 40, ARM = 22, LEG = 33, HEAD = 9;
  const C = { near: '#f6f4ea', far: '#8fa7a2', floor: '#557a74', mark: '#ffd23f', bg: '#17302d', text: '#cfe0dc' };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  function joint(a, b, len, dir) { // middle joint of a two-part limb
    const d = Math.min(dist(a, b), 2 * len - 0.01) || 0.01; if (d > 2 * len - 2.6) return mix(a, b, 0.5); // nearly straight: draw it straight
    const m = mix(a, b, 0.5), h = Math.sqrt(len * len - d * d / 4);
    const nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d, p = [m[0] + nx * h, m[1] + ny * h], q = [m[0] - nx * h, m[1] - ny * h];
    const v = { u: [0, 1], d: [0, -1], l: [-1, 0], r: [1, 0] }[dir || 'd'], s = z => z[0] * v[0] + z[1] * v[1];
    return s(p) >= s(q) ? p : q;
  }
  // straight body: shoulder + ankle height -> hip and ankle
  const straight = (s, ay, side = -1) => { const L = T + 2 * LEG, a = [s[0] + side * Math.sqrt(L * L - (s[1] - ay) ** 2), ay]; return { s, h: mix(s, a, T / L), a }; };
  const kneel = s => { const L = T + LEG, k = [s[0] - Math.sqrt(L * L - (s[1] - 4) ** 2), 4]; return { s, h: mix(s, k, T / L), k, a: [k[0] - LEG, 5] }; };
  // limbs: arm [x, y, bend, elbow?]   leg [x, y, bend, foot, knee?]
  const pl = (s, arms, foot = 't') => { const b = straight(s, foot === 't' ? 10 : 6); return { h: b.h, s, arms, legs: [[...b.a, 'd', foot]] }; };
  const kn = (s, arms) => { const b = kneel(s); return { h: b.h, s, arms, legs: [[...b.a, 'd', 'p', b.k]] }; };
  const stand = (o = {}) => Object.assign({ h: [0, 69], s: [0, 109], arms: [[4, 67, 'l'], [2, 67, 'l']], legs: [[0, 3, 'r', 'f'], [4, 3, 'r', 'f']] }, o);
  const four = (o = {}) => Object.assign({ h: [-9, 38], s: [30, 46], arms: [[30, 2, 'l'], [34, 2, 'l']], legs: [[-43, 4, 'd', 'p', [-10, 4]], [-39, 4, 'd', 'p', [-6, 4]]] }, o);
  const back = (o = {}) => Object.assign({ h: [10, 6], s: [-30, 6], hd: 180, arms: [[13, 4, 'd']], legs: [[40, 3, 'u', 'f'], [44, 3, 'u', 'f']] }, o);
  const prone = (o = {}) => Object.assign({ h: [-10, 7], s: [30, 8], arms: [[-13, 6, 'u']], legs: [[-75, 7, 'd', 'p']] }, o);
  const front = (o = {}) => Object.assign({ front: 1 }, o);
  const top = o => Object.assign({ top: 1 }, o);
  const F = (cap, pose, arrow) => ({ cap, pose, arrow });

  const PU = pl([40, 45], [[41, 2, 'l'], [44, 2, 'l']]), PD = pl([43, 17], [[41, 2, 'l'], [44, 2, 'l']]);
  const SPL = (h, lean = 0) => ({ h: [-4, h], s: [-4 + lean, h + T], arms: [[4, h + 2, 'l']], legs: [[26, 3, 'r', 'f'], [-41, 12, h < 45 ? 'd' : 'r', 't']] });
  const PIKE = { h: [-10, 70], s: [13, 37], arms: [[38, 2, 'l']], legs: [[-30, 8, 'r', 't'], [-27, 8, 'r', 't']] };
  const TAP = front({ low: 1, up: 1, sc: [0, 45], arms: [[10, 41, 'd'], [15, 2, 'r']], mark: 0 });
  const UPB = (hy, o) => back(Object.assign({ h: [10 - hy * 0.16, hy], s: [-29, 7] }, o));
  const sideArm = (s, up) => [[s[0] + 9, 3, 'd', [s[0], 4]], up];

  const FIG = {
    'pushup': [F('Start', PU), F('Down', PD, [[78, 46], [78, 22]])],
    'knee-push': [F('Start', kn([40, 45], PU.arms)), F('Down', kn([43, 17], PU.arms), [[78, 46], [78, 22]])],
    'close-push': [F('Start', PU), F('Down', PD, [[78, 46], [78, 22]]), F('Hands, from above', top({ hands: [[26, 5], [26, -5]] }))],
    'stagger-push': [F('Start', pl([40, 45], [[32, 2, 'l'], [52, 4, 'l']])), F('Down', pl([43, 17], [[32, 2, 'l'], [54, 2, 'l']]), [[78, 46], [78, 22]]), F('Hands, from above', top({ hands: [[42, 19], [10, -19]] }))],
    'archer-push': [F('Start, from the front', front({ low: 1, sc: [0, 38], up: 1, arms: [[-34, 2, 'l'], [34, 2, 'r']] })), F('Down to one side', front({ low: 1, up: 1, sc: [20, 15], arms: [[-34, 2, 'd'], [36, 2, 'r']] }), [[-14, 56], [2, 40]])],
    'pike-push': [F('Start', PIKE), F('Down', { h: [2, 65], s: [24, 31.6], arms: PIKE.arms, legs: PIKE.legs }, [[58, 50], [58, 24]])],
    'downdog': [F('Hold', { h: [-12, 68], s: [12, 36], arms: PIKE.arms, legs: [[-33, 4, 'r', 'f'], [-29, 4, 'r', 'f']] })],
    'shoulder-tap': [F('Start', PU), F('Tap, from the front', TAP)],
    'tap-knee': [F('Start', kn([40, 45], PU.arms)), F('Tap, from the front', TAP)],

    'squat': [F('Start', stand()), F('Down', { h: [-24, 34], s: [-6, 69.7], arms: [[36, 74, 'd']], legs: [[0, 3, 'r', 'f'], [4, 3, 'r', 'f']] }, [[-44, 78], [-44, 46]])],
    'squat-half': [F('Start', stand()), F('Halfway down', { h: [-17, 51], s: [-3, 88.5], arms: [[39, 90, 'd']], legs: [[0, 3, 'r', 'f'], [4, 3, 'r', 'f']] }, [[-38, 88], [-38, 68]])],
    'side-squat': [F('Start', front({ hc: [0, 61], sc: [0, 101], arms: [[-3, 86, 'd'], [3, 86, 'd']], legs: [[-38, 3, 'l', 'o'], [38, 3, 'r', 'o']] })),
      F('Sit to one side', front({ hc: [23, 35], sc: [20, 73], arms: [[17, 58, 'd'], [23, 58, 'd']], legs: [[-38, 3, 'u', 'o'], [38, 3, 'r', 'o', [47, 34]]] }), [[-8, 88], [-8, 60]])],
    'side-small': [F('Start', front({ hc: [0, 61], sc: [0, 101], arms: [[-3, 86, 'd'], [3, 86, 'd']], legs: [[-38, 3, 'l', 'o'], [38, 3, 'r', 'o']] })),
      F('Lean, small bend', front({ hc: [13, 53], sc: [11, 92], arms: [[8, 77, 'd'], [14, 77, 'd']], legs: [[-38, 3, 'u', 'o'], [38, 3, 'r', 'o', [38, 34]]] }), [[-16, 98], [-16, 82]])],
    'split-squat': [F('Start', SPL(60)), F('Down', SPL(36), [[-34, 82], [-34, 54]])],
    'split-small': [F('Start', SPL(60)), F('Halfway down', SPL(49), [[-34, 88], [-34, 70]])],
    'rev-lunge': [F('Start', stand()), F('Step back and down', SPL(36), [[-14, 88], [-40, 60]])],
    'kick-squat': [F('Start', { h: [0, 68], s: [0, 108], arms: [[5, 66, 'l']], legs: [[6, 3, 'r', 'f'], [-17, 10, 'r', 't']] }),
      F('Down', { h: [-24, 37], s: [-2, 70.4], arms: [[40, 74, 'd']], legs: [[6, 3, 'r', 'f'], [-17, 10, 'r', 't']] }, [[-46, 80], [-46, 48]])],
    'calf': [F('Start', stand()), F('Up', stand({ h: [0, 80], s: [0, 120], arms: [[4, 78, 'l']], legs: [[-2, 14, 'r', 'c'], [2, 14, 'r', 'c']] }), [[-22, 60], [-22, 86]])],
    'calf-wall': [F('Start', stand({ arms: [[36, 98, 'd']], wall: 40 })), F('Up', stand({ h: [0, 80], s: [0, 120], arms: [[36, 106, 'd']], legs: [[-2, 14, 'r', 'c'], [2, 14, 'r', 'c']], wall: 40 }), [[-22, 60], [-22, 86]])],
    'calf-one': [F('Start', stand({ arms: [[36, 98, 'd']], legs: [[0, 3, 'r', 'f'], [-26, 34, 'r', 'p']], wall: 40 })), F('Up', stand({ h: [0, 80], s: [0, 120], arms: [[36, 106, 'd']], legs: [[-2, 14, 'r', 'c'], [-26, 45, 'r', 'p']], wall: 40 }), [[-38, 66], [-38, 92]])],

    'bridge': [F('Start', back()), F('Up', UPB(27), [[-8, 34], [-8, 54]])],
    'bridge-small': [F('Start', back()), F('Up a little', UPB(16), [[-8, 26], [-8, 42]])],
    'bridge-hold': [F('Hold', UPB(27))],
    'bridge-march': [F('Hips up', UPB(27)), F('Lift one knee', UPB(27, { legs: [[38, 60, 'u', 'p'], [42, 3, 'u', 'f']] }), [[58, 28], [58, 52]])],
    'bridge-one': [F('Start', back({ legs: [[60, 48, 'd', 'p'], [40, 3, 'u', 'f']] })), F('Up', UPB(27, { legs: [[60, 63, 'd', 'p'], [40, 3, 'u', 'f']] }), [[-10, 36], [-10, 58]])],
    'hinge': [F('Start', stand({ arms: [[4, 74, 'l']] })), F('Bottom back, lean', { h: [-18, 64], s: [17, 83], arms: [[-10, 72, 'u']], legs: [[0, 3, 'r', 'f'], [4, 3, 'r', 'f']] }, [[-28, 78], [-46, 70]])],
    'hinge-one': [F('Start', stand({ legs: [[0, 3, 'r', 'f'], [-10, 8, 'r', 't']] })), F('Lean, leg goes back', { h: [-5, 67], s: [34, 75], arms: [[38, 32, 'l']], legs: [[0, 3, 'r', 'f'], [-70, 76, 'd', 'p']] }, [[-56, 42], [-56, 66]])],
    'side-leg': [F('Start', { h: [-10, 9], s: [30, 10], arms: [[22, 3, 'u', [34, 18]], [73, 5, 'd']], legs: [[-75, 12, 'd', 'p'], [-75, 5, 'd', 'p']] }),
      F('Lift the top leg', { h: [-10, 9], s: [30, 10], arms: [[22, 3, 'u', [34, 18]], [73, 5, 'd']], legs: [[-68, 40, 'd', 'p'], [-75, 5, 'd', 'p']] }, [[-84, 18], [-84, 42]])],
    'side-leg-small': [F('Start', { h: [-10, 9], s: [30, 10], arms: [[22, 3, 'u', [34, 18]], [73, 5, 'd']], legs: [[-75, 12, 'd', 'p'], [-75, 5, 'd', 'p']] }),
      F('Lift a little', { h: [-10, 9], s: [30, 10], arms: [[22, 3, 'u', [34, 18]], [73, 5, 'd']], legs: [[-73, 26, 'd', 'p'], [-75, 5, 'd', 'p']] }, [[-86, 12], [-86, 30]])],

    'deadbug': [F('Start', back({ arms: [[-30, 49, 'l'], [-26, 49, 'l']], legs: [[45, 40, 'u', 'p'], [49, 42, 'u', 'p']] })), F('Reach', back({ arms: [[-30, 49, 'l'], [-73, 12, 'u']], legs: [[75, 16, 'd', 'p'], [47, 41, 'u', 'p']] }))],
    'heel-tap': [F('Start', back({ legs: [[45, 40, 'u', 'p'], [49, 42, 'u', 'p']] })), F('Touch one heel down', back({ legs: [[43, 4, 'u', 'f'], [49, 42, 'u', 'p']] }), [[64, 36], [64, 12]])],
    'leg-lower': [F('Start', back({ legs: [[14, 71, 'r', 'p'], [18, 71, 'r', 'p']] })), F('Lower slowly', back({ legs: [[70, 33, 'd', 'p'], [68, 37, 'd', 'p']] }), [[48, 66], [70, 50]])],
    'hollow': [F('Hold', back({ s: [-28, 15], hd: 160, arms: [[-68, 33, 'u']], legs: [[74, 22, 'd', 'p'], [73, 26, 'd', 'p']] }))],
    'hollow-tuck': [F('Hold', back({ s: [-27, 18], hd: 145, arms: [[16, 26, 'u']], legs: [[46, 38, 'u', 'p'], [50, 40, 'u', 'p']] }))],
    'plank': [F('Hold', pl([38, 25], [[59, 3, 'd', [38, 3]]]))],
    'knee-plank': [F('Hold', kn([38, 25], [[59, 3, 'd', [38, 3]]]))],
    'plank-long': [F('Hold', pl([38, 22], [[76, 3, 'd', [54, 4]]]))],
    'side-plank': [F('Hold, seen from the front', pl([38, 27], sideArm([38, 27], [40, 70, 'l']), 'p'))],
    'side-plank-knee': [F('Hold, seen from the front', kn([38, 27], sideArm([38, 27], [40, 70, 'l'])))],
    'side-plank-leg': [F('Hold, seen from the front', (() => { const p = pl([38, 27], sideArm([38, 27], [40, 70, 'l']), 'p'); p.legs = [[p.h[0] - 60, 44, 'd', 'p'], p.legs[0]]; return p; })())],

    'birddog': [F('Start', four()), F('Reach and hold', four({ arms: [[30, 2, 'l'], [73, 52, 'd']], legs: [[-74, 44, 'd', 'p'], [-43, 4, 'd', 'p', [-10, 4]]] }))],
    'birddog-leg': [F('Start', four()), F('Reach one leg back', four({ legs: [[-74, 44, 'd', 'p'], [-43, 4, 'd', 'p', [-10, 4]]] }))],
    'back-lift': [F('Start', prone()), F('Chest and legs up', prone({ s: [28, 20], hd: 8, arms: [[-14, 24, 'u']], legs: [[-74, 20, 'd', 'p']] }), [[68, 8], [68, 28]])],
    'chest-lift': [F('Start', prone()), F('Only the chest up', prone({ s: [28, 20], hd: 8, arms: [[-14, 24, 'u']] }), [[68, 8], [68, 28]])],
    'angel': [F('Chest a little up', prone({ s: [28, 17], hd: 4, arms: [[70, 24, 'd']] })), F('Arms in front, from above', top({ hands: [[69, 17], [69, -17]] })), F('Sweep to your hips', top({ hands: [[-16, 18], [-16, -18]] }))],
    'table-hold': [F('Start', { h: [6, 7], s: [-17, 39.7], hd: 110, arms: [[-30, 2, 'l']], legs: [[49, 3, 'u', 'f']] }), F('Lift and hold', { h: [17, 40], s: [-23, 43], hd: 160, arms: [[-26, 2, 'l']], legs: [[49, 3, 'u', 'f']] }, [[14, 8], [14, 28]])],
    'rev-plank': [F('Start', { h: [10, 7], s: [-14, 39], hd: 110, arms: [[-34, 2, 'l']], legs: [[75, 6, 'd', 'u']] }), F('Lift and hold', (() => { const b = straight([-38, 44], 6, 1); return { h: b.h, s: b.s, hd: 165, arms: [[-42, 2, 'l']], legs: [[...b.a, 'd', 'u']] }; })(), [[4, 4], [4, 22]])],

    'march': [F('One knee up', stand({ arms: [[-16, 76, 'l'], [24, 88, 'd']], legs: [[26, 36, 'u', 'f'], [0, 3, 'r', 'f']] })), F('Then the other', stand({ arms: [[24, 88, 'd'], [-16, 76, 'l']], legs: [[0, 3, 'r', 'f'], [26, 36, 'u', 'f']] }))],
    'arm-circles': [F('Arms wide', front({ hc: [0, 68], sc: [0, 108], arms: [[-56, 108, 'd'], [56, 108, 'd']], legs: [[-10, 3, 'l', 'o'], [10, 3, 'r', 'o']] })), F('Up and around', front({ hc: [0, 68], sc: [0, 108], arms: [[-30, 148, 'l'], [30, 148, 'r']], legs: [[-10, 3, 'l', 'o'], [10, 3, 'r', 'o']] }), [[50, 100], [44, 134]])],
    'cat-cow': [F('Round your back', four({ curve: 15, hd: -70 })), F('Let your belly sink', four({ curve: -10, hd: 50 }))],
    'child': [F('Hold', { h: [-36, 21], s: [3, 15], hd: -8, arms: [[46, 3, 'd']], legs: [[-43, 4, 'd', 'p', [-10, 5]]] })],
    'hip-stretch': [F('Hold', { h: [-4, 36], s: [-2, 76], arms: [[20, 42, 'l']], legs: [[28, 3, 'u', 'f'], [-49, 5, 'd', 'p', [-16, 5]]] }, [[-30, 48], [-12, 48]])],
    'open-side': [F('Start', four()), F('Reach up and look up', four({ hd: 60, arms: [[28, 90, 'l'], [32, 2, 'l']] }))],
    'ham-stretch': [F('Hold', { h: [-20, 7], s: [8, 35.5], hd: 35, arms: [[44, 14, 'u']], legs: [[46, 6, 'd', 'u']] })],
    'cobra': [F('Hold', prone({ s: [21, 32], hd: 70, arms: [[46, 3, 'd', [25, 4]]] }))],
    'knees-chest': [F('Hold', back({ arms: [[-2, 40, 'u', [-20, 27]]], legs: [[25, 20, 'u', 'p', [-2, 38]]] }))],
    'deep-squat': [F('Hold', { h: [-22, 21], s: [-2, 55.6], arms: [[34, 62, 'd']], legs: [[0, 3, 'r', 'f'], [4, 3, 'r', 'f']] })],
    'chest-open': [F('Hold', stand({ hd: 95, arms: [[-25, 74, 'l']] }), [[-32, 88], [-40, 70]])],
    'calf-stretch': [F('Hold', { h: [-4, 60], s: [10, 97.5], arms: [[46, 98, 'd']], legs: [[20, 3, 'r', 'f'], [-36, 4, 'l', 'f']], wall: 50 })]
  };

  function build(pose) { // -> { shapes, pts, over } ; over = limbs that cannot reach (checked by tests)
    const shapes = [], pts = [], over = [];
    const P = a => { pts.push(a); return a[0].toFixed(1) + ' ' + (-a[1]).toFixed(1); };
    const line = (ps, col, w = 7) => { const d = 'M' + ps.map(P).join('L'); shapes.push(`<path d="${d}" stroke="${C.bg}" stroke-width="${w + 3.5}"/><path d="${d}" stroke="${col}" stroke-width="${w}"/>`); };
    const dot = (c, r, col) => { P([c[0] - r, c[1] - r]); P([c[0] + r, c[1] + r]); shapes.push(`<circle cx="${c[0].toFixed(1)}" cy="${(-c[1]).toFixed(1)}" r="${r}" fill="${col}" stroke="${C.bg}" stroke-width="1.8"/>`); };
    const arm = (s, a, col) => { if (!a[3] && dist(s, a) > 2 * ARM + 1.5) over.push('arm ' + dist(s, a).toFixed(1)); line([s, a[3] || joint(s, a, ARM, a[2]), a.slice(0, 2)], col, 6); dot(a, 4, col); };
    const leg = (h, l, col) => {
      const a = l.slice(0, 2), k = l[4] || joint(h, a, LEG, l[2]);
      if (!l[4] && dist(h, a) > 2 * LEG + 1.5) over.push('leg ' + dist(h, a).toFixed(1));
      const n = dist(k, a) || 1, u = [(a[0] - k[0]) / n, (a[1] - k[1]) / n];
      const toe = { f: [a[0] + 12, a[1]], t: [a[0] + 4, 2.5], c: [a[0] + 9, 3], p: [a[0] + u[0] * 9, Math.max(3, a[1] + u[1] * 9)], u: [a[0] + 2, a[1] + 11], o: [a[0] + Math.sign(a[0]) * 7, a[1]] }[l[3]];
      line([h, k, a, toe], col, 7);
    };
    if (pose.top) {
      [[-1], [1]].forEach(([s]) => line([[-16, 6 * s], [-74, 9 * s]], C.far, 7));
      shapes.push(`<path d="M${P([26, 13])}L${P([-16, 7])}L${P([-16, -7])}L${P([26, -13])}Z" fill="${C.far}" stroke="${C.far}" stroke-width="5"/>`);
      dot([43, 0], HEAD, C.near);
      pose.hands.forEach((h, i) => { const s = [26, i ? -14 : 14], far = dist(s, h); line(far < 2 * ARM - 3 && Math.abs(h[1]) > 8 ? [s, [(s[0] + h[0]) / 2 - 3, s[1] + (i ? -9 : 9)], h] : [s, h], C.near, 5.5); dot(h, 5, C.mark); });
    } else if (pose.front) {
      const sl = [pose.sc[0] - 12, pose.sc[1]], sr = [pose.sc[0] + 12, pose.sc[1]];
      if (!pose.low) {
        const hl = [pose.hc[0] - 6, pose.hc[1]], hr = [pose.hc[0] + 6, pose.hc[1]];
        leg(hl, pose.legs[0], C.near); leg(hr, pose.legs[1], C.near);
        shapes.push(`<path d="M${P(sl)}L${P(sr)}L${P(hr)}L${P(hl)}Z" fill="${C.near}" stroke="${C.near}" stroke-width="7"/>`);
      }
      if (pose.low) { line([[sl[0] + 4, sl[1] - 5], [sr[0] - 4, sr[1] - 5]], C.far, 12); line([sl, sr], C.near, 9); }
      dot([pose.sc[0], pose.sc[1] + (pose.low ? 14 : 19)], HEAD, C.near);
      arm(sr, pose.arms[1], C.near); arm(sl, pose.arms[0], C.near);
      if (pose.mark != null) dot(pose.arms[pose.mark], 5, C.mark);
    } else {
      const { h, s } = pose, ang = pose.hd != null ? pose.hd * Math.PI / 180 : Math.atan2(s[1] - h[1], s[0] - h[0]);
      if (Math.abs(dist(h, s) - T) > 3) over.push('torso ' + dist(h, s).toFixed(1));
      if (pose.wall) { P([pose.wall, 0]); P([pose.wall, 128]); shapes.push(`<path d="M${pose.wall} 0V-128" stroke="${C.floor}" stroke-width="4"/>`); }
      if (pose.legs[1]) leg(h, pose.legs[1], C.far);
      if (pose.arms[1]) arm(s, pose.arms[1], C.far);
      leg(h, pose.legs[0], C.near);
      if (pose.curve) { const m = mix(h, s, 0.5), c = [m[0], m[1] + pose.curve * 2]; P([m[0], m[1] + pose.curve]); shapes.push(`<path d="M${P(h)}Q${c[0]} ${-c[1]} ${P(s)}" stroke="${C.near}" stroke-width="11"/>`); }
      else line([h, s], C.near, 11);
      dot([s[0] + Math.cos(ang) * 17, s[1] + Math.sin(ang) * 17], HEAD, C.near);
      arm(s, pose.arms[0], C.near);
    }
    return { shapes: shapes.join(''), pts, over };
  }
  function arrow([a, b]) {
    const n = dist(a, b), u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n], w = (s, k) => `${(b[0] - u[0] * k - u[1] * s).toFixed(1)} ${(-(b[1] - u[1] * k + u[0] * s)).toFixed(1)}`;
    return `<path d="M${a[0]} ${-a[1]}L${b[0]} ${-b[1]}M${w(6, 7)}L${b[0]} ${-b[1]}L${w(-6, 7)}" stroke="${C.mark}" stroke-width="4"/>`;
  }
  function figure(id, opts) {
    const frames = FIG[id.replace('#easy', '')], small = opts && opts.small, use = small ? frames.slice(-1) : frames;
    const b = use.map(f => build(f.pose));
    const n = use.length, gap = 8, capH = small ? 0 : 15;
    const span = use.map((f, i) => { // left and right edge of each frame, with room for the caption
      const xs = b[i].pts.concat(f.arrow && !small ? f.arrow : []).map(p => p[0]), q = [Math.min(...xs) - 7, Math.max(...xs) + 7];
      const m = (small ? 0 : Math.max(n === 1 ? 140 : 0, f.cap.length * 5.4 + 22)) - q[1] + q[0];
      return m > 0 ? [q[0] - m / 2, q[1] + m / 2] : q;
    });
    const all = [Math.min(...span.map(q => q[0])), Math.max(...span.map(q => q[1]))], W = all[1] - all[0];
    const box = use.map((f, i) => {
      const ys = b[i].pts.concat(f.arrow && !small ? f.arrow : []).map(p => p[1]);
      return { top: Math.max(...ys) + 7, low: Math.min(0, Math.min(...ys)) - 4 };
    });
    const h = box.map(q => q.top - q.low + capH), tall = Math.max(...box.map(q => q.top)), rowH = tall + capH - Math.min(...box.map(q => q.low));
    const rowW = span.reduce((a, q) => a + q[1] - q[0] + gap, -gap), colH = h.reduce((a, c) => a + c + gap, -gap);
    const row = n > 1 && Math.min(350 / rowW, 300 / rowH) > Math.min(350 / W, 300 / colH);
    let y = 0, x = 0;
    const inner = use.map((f, i) => {
      const [x0, x1] = row ? span[i] : all, t = row ? tall : box[i].top, dx = (row ? x : 0) - x0, dy = (row ? 0 : y) + t + capH;
      y += h[i] + gap; x += x1 - x0 + gap;
      const cap = small ? '' : `<text x="${(x0 + 2).toFixed(1)}" y="${(-t - 3).toFixed(1)}" font-size="10" font-weight="700" fill="${C.text}">${n > 1 ? `<tspan fill="${C.mark}">${i + 1}</tspan> ` : ''}${f.cap}</text>`;
      const floor = f.pose.top ? '' : `<path d="M${(x0 + 2).toFixed(1)} 1H${(x1 - 2).toFixed(1)}" stroke="${C.floor}" stroke-width="3"/>`;
      return `<g transform="translate(${dx.toFixed(1)} ${dy.toFixed(1)})">${floor}${b[i].shapes}${f.arrow && !small ? arrow(f.arrow) : ''}${cap}</g>`;
    }).join('');
    const vw = row ? rowW : W, vh = row ? rowH : colH;
    const label = 'Drawing: ' + use.map(f => f.cap).join(', then ');
    return `<svg class="fig" role="img" aria-label="${label}" viewBox="0 0 ${vw.toFixed(1)} ${vh.toFixed(1)}" fill="none" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  }
  const check = id => FIG[id].map(f => build(f.pose).over);
  const api = { figure, FIG, check };
  if (typeof module !== 'undefined') module.exports = api;
  root.FIGURES = api;
})(typeof self !== 'undefined' ? self : globalThis);
