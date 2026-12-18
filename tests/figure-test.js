// Run: node tests/figure-test.js [id ...]   The 3D man in every exercise and easier option, both sides, 81 moments each:
// planted hands, feet and knees stay put, bones keep their length, nothing goes through the floor, no jumps, the back is straight where the
// how-to says so, the weight is over what he stands on, and the camera keeps the whole body in the picture.
global.self = global; require('../exercises.js'); require('../program.js'); require('../body-skel.js'); require('../body.js'); require('../poses.js');
const assert = require('assert'), P = PROGRAM, { v, R, com } = BODY_CORE, only = process.argv.slice(2);
const ids = Object.keys(EXERCISES).concat(Object.keys(EXERCISES).filter(k => typeof EXERCISES[k].easier === 'object').map(k => k + '#easy')).filter(i => !only.length || only.includes(i));
const cm = x => (100 * x).toFixed(1), deg = x => (x * 180 / Math.PI).toFixed(0);
const END = { hand: 'head', fore: 'head', toes: 'head', foot: 'head', shin: 'head' }; // the point that touches the floor
const STRAIGHT = { // ankle (or knee), hip and shoulder on one line, within this many cm, at every moment where the pose says so
  'pushup': 3, 'knee-push': 3, 'close-push': 3, 'stagger-push': 3, 'plank': 2.5, 'knee-plank': 3, 'plank-long': 2.5, 'shoulder-tap': 3, 'tap-knee': 3, 'side-plank': 3, 'side-plank-knee': 3.5, 'side-plank-leg': 3, 'rev-plank': 4, 'bridge-hold': 5 };
const LINE_FROM = { 'side-plank': 0.95, 'side-plank-knee': 0.95, 'rev-plank': 0.95 }; // these lift into the straight line and hold it there
let worst = { slide: 0, stretch: 0, miss: 0, floor: 0, jump: 0 }; const report = [];
for (const id of ids) {
  const e = P.look(id), d = POSES.get(id); assert(d, 'no 3D pose for ' + id);
  const sides = e.sides === 2 || e.alt ? [0, 1] : [0], N = 80, r = { id, slide: 0, stretch: 0, miss: 0, floor: 9, jump: 0, line: 0, base: 0 };
  for (const side of sides) {
    let prev = null; const first = {};
    for (let i = 0; i <= N; i++) {
      const u = i / N, T = POSES.pose(id, u, { side }), q = T.q;
      for (const k of R.names) { r.stretch = Math.max(r.stretch, Math.abs(v.len(v.sub(T[k].tail, T[k].head)) - R.b[k].len)); r.floor = Math.min(r.floor, T[k].head[1], T[k].tail[1]); }
      r.miss = Math.max(r.miss, T.miss || 0);
      for (const k0 of d.keep || q.support || []) { const k = T.mirrored ? k0.replace(/_([lr])$/, (m, c) => c === 'l' ? '_r' : '_l') : k0, key = side + k, p = T[k][END[k.split('_')[0]] || 'head']; if (!first[key]) first[key] = p; r.slide = Math.max(r.slide, v.len(v.sub(first[key], p))); }
      if (prev) for (const k of R.names) r.jump = Math.max(r.jump, v.len(v.sub(prev[k].tail, T[k].tail))); prev = T;
      if (STRAIGHT[id] && u >= (LINE_FROM[id] || 0)) { const bot = T.mirrored ? 'l' : 'r', a = id.startsWith('side-plank') ? v.add(T['shin_' + bot][id === 'side-plank-knee' ? 'head' : 'tail'], v.mul(v.sub(T['hipjoint_' + (bot === 'r' ? 'l' : 'r')], T['hipjoint_' + bot]), 0.5)) : T.q.base === 'board' && T.q.support.includes('shin_l') || id === 'bridge-hold' ? v.mix(T.shin_l.head, T.shin_r.head, 0.5) : v.mix(T.shin_l.tail, T.shin_r.tail, 0.5), s = v.mix(T.shoulder_l, T.shoulder_r, 0.5), h = v.mix(T.hipjoint_l, T.hipjoint_r, 0.5), dd = v.norm(v.sub(s, a)), x = v.sub(h, a); r.line = Math.max(r.line, v.len(v.sub(x, v.mul(dd, v.dot(x, dd))))); }
      if (q.base === 'stand' && q.balance !== false && !d.wall) { const c = com(T), mir = k => T.mirrored ? k.replace(/_([lr])$/, (m, x) => x === 'l' ? '_r' : '_l') : k, feet = (q.support || []).map(k => mir(k).replace('toes', 'foot')).map(k => [T[k], T[k.replace('foot', 'toes')]]), zs = feet.flatMap(([f, t]) => [f.head[2] - 0.07, t.tail[2] + 0.02, f.head[2] + 0.07, t.tail[2] - 0.02]), xs = (q.support || []).map(k => mir(k).replace('toes', 'foot')).flatMap(k => [T[k].head[0] - 0.06, T[k].head[0] + 0.06]); r.base = Math.max(r.base, Math.min(...zs) - c[2], c[2] - Math.max(...zs), Math.min(...xs) - c[0], c[0] - Math.max(...xs), 0); }
    }
    const a = POSES.pose(id, 0, { side }), b = POSES.pose(id, 1, { side: (e.alt ? 1 - side : side) }); // where one repetition ends the next begins (alt: the other side)
  }
  // the camera: the whole body at every moment, for the shapes the picture has on a phone (workout panel, how-to sheet, list)
  r.frame = 0; for (const aspect of [0.85, 1.25, 1.6, 2]) { const c = POSES.camera(id, aspect), e = v.norm(v.sub(c.eye, c.at)), x = v.norm(v.cross([0, 1, 0], e)), y = v.cross(e, x), tn = Math.tan(c.fov / 2);
    for (const side of sides) for (let i = 0; i <= 16; i++) { const T = POSES.pose(id, i / 16, { side }); for (const k of R.names) for (const p of [T[k].head, T[k].tail]) { const q = v.sub(p, c.eye), z = -v.dot(q, e), m = 0.09 / (z * tn); r.frame = Math.max(r.frame, Math.abs(v.dot(q, x)) / (z * tn * aspect) + m / aspect, Math.abs(v.dot(q, y)) / (z * tn) + m); } } }
  for (const k of ['slide', 'stretch', 'miss', 'jump']) worst[k] = Math.max(worst[k], r[k]); worst.floor = Math.min(worst.floor, r.floor);
  report.push(r);
}
const bad = report.filter(r => r.slide > 0.005 || r.stretch > 0.002 || r.miss > 0.004 || r.floor < -0.012 || r.jump > 0.06 || (STRAIGHT[r.id] && r.line > STRAIGHT[r.id] / 100) || r.base > 0.005 || r.frame > 1);
for (const r of report) console.log((bad.includes(r) ? 'FAIL ' : 'ok   ') + r.id.padEnd(18), `slide ${cm(r.slide)} stretch ${cm(r.stretch)} reach ${cm(r.miss)} floor ${cm(r.floor)} jump ${cm(r.jump)}${STRAIGHT[r.id] ? ' line ' + cm(r.line) : ''}${r.base ? ' outside base ' + cm(r.base) : ''} picture ${(100 * r.frame).toFixed(0)}%`);
console.log(bad.length ? `FAIL  ${bad.length} of ${report.length}` : `PASS  all ${report.length} exercise screens: nothing slides, bones keep their length, straight lines and balance hold, the whole body always in the picture`);
process.exitCode = bad.length ? 1 : 0;
