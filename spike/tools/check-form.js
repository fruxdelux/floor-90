// node spike/tools/check-form.js   Numbers for correct form and for "nothing slides", from the movement code itself
global.self = global; require('../motion3d.js'); const M = MOTION3D, v = M.v, R = M.setup(require('../model/man.json')), D = 180 / Math.PI;
const dist = (a, b) => v.len(v.sub(a, b)), cm = x => (100 * x).toFixed(1) + ' cm', deg = x => (x * D).toFixed(0) + '°';
const SEG = { hips: 0.11, spine: 0.1, chest: 0.2, neck: 0.03, head: 0.07, arm_l: 0.028, arm_r: 0.028, fore_l: 0.022, fore_r: 0.022, hand_l: 0.006, hand_r: 0.006, thigh_l: 0.1, thigh_r: 0.1, shin_l: 0.047, shin_r: 0.047, foot_l: 0.014, foot_r: 0.014 };
const com0 = T => { let m = 0, p = [0, 0, 0]; for (const k in SEG) { const c = v.mix(T[k].head, T[k].tail, 0.5); p = v.add(p, v.mul(c, SEG[k])); m += SEG[k]; } return v.mul(p, 1 / m); };
const bones = Object.keys(R.b), N = 400, out = {};
for (const [id, sides] of [['pushup', [0]], ['squat', [0]], ['birddog', [0, 1]]]) {
  let midOff = 0, stretch = 0, slip = 0, jump = 0, line = 0, kneeOut = 1, comOff = 0, lowHip = 9, lean = 0, armTilt = 0, legTilt = 0, hipsRoll = 0, low = 9; const first = {};
  for (const side of sides) { let prev = null;
    for (let i = 0; i <= N; i++) {
      const u = i / N, T = M.pose(id, u, { side });
      for (const k of bones) if (!(id === 'birddog' && k.startsWith('thigh'))) stretch = Math.max(stretch, Math.abs(dist(T[k].head, T[k].tail) - R.b[k].len));
      const planted = id === 'pushup' ? ['hand_l.head', 'hand_r.head', 'toes_l.head', 'toes_r.head'] : id === 'squat' ? ['foot_l.head', 'foot_r.head', 'toes_l.tail', 'toes_r.tail'] : (side ? ['hand_r.head', 'shin_l.head'] : ['hand_l.head', 'shin_r.head']);
      for (const pth of planted) { const [k, e] = pth.split('.'), p = T[k][e]; const key = side + pth; if (!first[key]) first[key] = p; slip = Math.max(slip, dist(first[key], p)); }
      if (prev) for (const k of bones) jump = Math.max(jump, dist(prev[k].tail, T[k].tail)); prev = T;
      for (const k of bones) low = Math.min(low, T[k].tail[1], T[k].head[1]);
      if (id === 'pushup') { const a = v.mix(T.shin_l.tail, T.shin_r.tail, 0.5), s = v.mix(T.shoulder_l, T.shoulder_r, 0.5), h = v.mix(T.hipjoint_l, T.hipjoint_r, 0.5), d = v.norm(v.sub(s, a)); line = Math.max(line, v.len(v.sub(v.sub(h, a), v.mul(d, v.dot(v.sub(h, a), d))))); lowHip = Math.min(lowHip, s[1]); }
      if (id === 'squat') { const c = M.com(T), mid = v.mix(v.mix(T.foot_l.head, T.toes_l.tail, 0.45), v.mix(T.foot_r.head, T.toes_r.tail, 0.45), 0.5); const heel = T.foot_l.head[2] - 0.06, ball = T.toes_l.head[2]; comOff = Math.max(comOff, Math.max(heel - c[2], c[2] - ball, 0)); midOff = Math.max(midOff, Math.abs(c[2] - (heel + ball) / 2)); kneeOut = Math.min(kneeOut, T.shin_l.head[0] - T.thigh_l.head[0]); lean = Math.max(lean, Math.acos(v.norm(v.sub(T.chest.tail, T.hips.head))[1])); lowHip = Math.min(lowHip, T.hipjoint_l[1] - T.shin_l.head[1]); }
      if (id === 'birddog' && Math.abs(u - 0.6) < 0.1) { const s = side ? 'l' : 'r', o = side ? 'r' : 'l', a = v.norm(v.sub(T['hand_' + s].head, T['shoulder_' + s])), l = v.norm(v.sub(T['shin_' + o].tail, T['hipjoint_' + o])); armTilt = Math.max(armTilt, Math.abs(Math.asin(a[1]))); legTilt = Math.max(legTilt, Math.abs(Math.asin(l[1]))); hipsRoll = Math.max(hipsRoll, Math.abs(Math.asin(v.norm(v.sub(T.hipjoint_l, T.hipjoint_r))[1]))); }
    }
    const a = M.pose(id, 0, { side }), b = M.pose(id, 1, { side }); jump = Math.max(jump, ...bones.map(k => dist(a[k].tail, b[k].tail))); // a repetition ends where the next begins
  }
  out[id] = { 'bones keep their length (worst)': cm(stretch), 'planted hands/feet/knees slide (worst)': cm(slip), 'biggest move between two of 400 steps': cm(jump), 'lowest point (floor = 0)': cm(low) };
  if (id === 'pushup') Object.assign(out[id], { 'hips off the shoulder-ankle line (worst)': cm(line), 'shoulders above floor at the bottom': cm(lowHip) });
  if (id === 'squat') Object.assign(out[id], { 'centre of mass outside the foot, heel to ball (worst)': cm(comOff), 'centre of mass from the middle of the foot (worst)': cm(midOff), 'knees track outward of hips (least)': cm(kneeOut), 'trunk lean (most)': deg(lean), 'hip above knee at the bottom': cm(lowHip) });
  if (id === 'birddog') Object.assign(out[id], { 'reaching arm off level during the hold': deg(armTilt), 'reaching leg off level': deg(legTilt), 'hips tilt': deg(hipsRoll) });
}
console.log(JSON.stringify(out, null, 1));
