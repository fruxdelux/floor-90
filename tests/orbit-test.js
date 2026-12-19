// Run: node tests/orbit-test.js   The slow walk round the man (version 6), for every exercise and easier option, both sides, at a tall phone and a wide picture:
// at every one of 72 angles the whole body (every bone end, plus room for flesh) stays inside the picture, the camera never goes through the floor or too close,
// the distance changes smoothly (no jumps), 360 degrees later it is the first picture again. Also the two bodies of the man (belly and trained) stay small and finite.
global.self = global; require('../exercises.js'); require('../program.js'); require('../body-skel.js'); require('../body.js'); require('../poses.js');
const assert = require('assert'), { v, R } = BODY_CORE;
const ids = Object.keys(EXERCISES).concat(Object.keys(EXERCISES).filter(k => typeof EXERCISES[k].easier === 'object').map(k => k + '#easy'));
function project(cam, p, asp) { const z = v.norm(v.sub(cam.eye, cam.at)), x = v.norm(v.cross([0, 1, 0], z)), y = v.cross(z, x), r = v.sub(p, cam.eye), f = 1 / Math.tan(cam.fov / 2), d = -v.dot(r, z); return [f / asp * v.dot(r, x) / d, f * v.dot(r, y) / d, d]; }
let worstEdge = 0, minH = 9, maxJump = 0, n = 0;
for (const asp of [0.46, 1.25]) for (const id of ids) {
  const pts = []; for (const side of [0, 1]) for (let i = 0; i <= 8; i++) { const T = POSES.pose(id, i / 8, { side }); for (const k of R.names) pts.push(T[k].head, T[k].tail); }
  let prev = null;
  for (let a = 0; a <= 360; a += 5) {
    const cam = POSES.orbit(id, asp, a); n++;
    let edge = 0; for (const p of pts) { const q = project(cam, p, asp); assert(q[2] > 0.5, `${id}: a point is behind or at the camera at ${a}`); edge = Math.max(edge, Math.abs(q[0]), Math.abs(q[1])); }
    assert(edge <= 1.0, `${id} @${a} aspect ${asp}: body leaves the picture (${edge.toFixed(2)})`); worstEdge = Math.max(worstEdge, edge);
    assert(cam.eye[1] > 0.25, `${id}: camera too low`); minH = Math.min(minH, cam.eye[1]);
    const d = v.len(v.sub(cam.eye, cam.at)); if (prev != null) { const j = Math.abs(d - prev) / prev; maxJump = Math.max(maxJump, j); assert(j < 0.08, `${id} @${a}: distance jumps ${(100 * j).toFixed(1)}%`); } prev = d;
  }
  const c0 = POSES.orbit(id, asp, 0), c1 = POSES.orbit(id, asp, 360); assert(v.len(v.sub(c0.eye, c1.eye)) < 1e-6, id + ': 360 degrees is not the start again');
}
console.log(`PASS  orbit: ${ids.length} screens x 2 pictures x 73 angles (${n} cameras): whole body in picture (worst ${(100 * worstEdge).toFixed(0)}% of the way to the edge), lowest camera ${minH.toFixed(2)} m, biggest distance step ${(100 * maxJump).toFixed(1)}%`);
// the intro's own pose
for (let i = 0; i <= 10; i++) { const T = POSES.pose('intro-stand', i / 10, {}); for (const k of R.names) for (const p of [T[k].head, T[k].tail]) assert(p.every(Number.isFinite) && p[1] > -0.02, 'intro pose broken at ' + i); }
console.log('PASS  intro pose: finite, above the floor, 11 moments');
// the camera path of the intro: smooth, one full turn, starts in front, ends in front (360 degrees)
require('../intro.js'); const S = INTRO.scene; let last = S(0).deg, top = 0, zmin = 1;
assert.equal(S(0).morph, 0); assert.equal(S(1.99).morph, 0, 'the first 2 s are the normal guy'); assert(S(2.2).morph > 0 && S(2.2).morph < 1.2);
for (let t = 0; t <= 5.5001; t += 0.02) { const s = S(t); top = Math.max(top, s.morph); assert(s.deg >= last - 1e-9, 'camera goes backwards at ' + t); assert(Math.abs(s.deg - last) / 0.02 < 135 || t === 0, 'camera too fast at ' + t); last = s.deg; assert(s.zoom > 0.8 && s.zoom <= 1);  zmin = Math.min(zmin, s.zoom); }
assert(Math.abs(S(3.9).morph - 1) < 0.01 && Math.abs(S(5.5).morph - 1) < 0.01, 'ends trained'); assert(top > 1.08 && top < 1.2, 'a little pump above 1: ' + top); assert(Math.abs(S(5.5).deg - 360) < 0.01 && Math.abs(S(0).deg) < 0.01 && S(2.75).deg > 90 && S(2.75).deg < 200 && S(3.6).deg > 180 && S(3.6).deg < 270); assert.equal(S(0).flex, 0); assert(S(4).flex > 0.99);
console.log('PASS  intro timeline: normal guy for 2 s, pump to ' + top.toFixed(2) + ', trained at the end; one smooth full turn, 0 to 360 degrees (with side and back views), never faster than 135 deg/s');
