/* Spike: how a real body moves through push-up, squat and bird-dog. Used by both routes (2D drawing and 3D man).
   Units: metres. Axes as in the 3D model: y up, the man faces +z when standing, his left is +x. The floor is y = 0.
   A pose is built from a few body-language numbers (where the pelvis is, how far the trunk leans, where hands and feet are planted).
   Each number has its own key poses and its own timing inside one repetition, so joints do not all move at once.
   Planted hands and feet are fixed points: arms and legs reach them by two-bone IK, so they cannot slide. */
(function (root) {
  const v = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]), mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  };
  v.norm = a => { const l = v.len(a) || 1; return v.mul(a, 1 / l); }; v.perp = (a, d) => v.norm(v.sub(a, v.mul(d, v.dot(a, d))));
  // rotation matrices as [x, y, z] columns: the man's left, up and forward
  const M = { id: () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]], apply: (m, p) => v.add(v.add(v.mul(m[0], p[0]), v.mul(m[1], p[1])), v.mul(m[2], p[2])) };
  M.rot = (m, axis, ang) => { const k = v.norm(axis), c = Math.cos(ang), s = Math.sin(ang), r = p => v.add(v.add(v.mul(p, c), v.mul(v.cross(k, p), s)), v.mul(k, v.dot(k, p) * (1 - c))); return m.map(r); };
  M.euler = (m, pitch = 0, yaw = 0, roll = 0) => { let r = M.rot(m, m[0], pitch); r = M.rot(r, r[1], yaw); return M.rot(r, r[2], roll); }; // pitch: bend forward (+), yaw: turn left (+), roll: lean right (+)
  const D = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = x => x * x * (3 - 2 * x);

  let R = null; // the rest skeleton of the model
  function setup(meta) {
    const b = {}; meta.bones.forEach(x => { b[x.name] = { head: x.head, tail: x.tail, parent: x.parent }; });
    const floor = meta.box[0][1] + 0.004, up = p => [p[0], p[1] - floor, p[2]];
    for (const k in b) { b[k].head = up(b[k].head); b[k].tail = up(b[k].tail); b[k].vec = v.sub(b[k].tail, b[k].head); b[k].len = v.len(b[k].vec); }
    const L = k => b[k].len, mid = (a, c) => v.mix(a, c, 0.5);
    R = { b, floor, arm: L('arm_l'), fore: L('fore_l'), thigh: L('thigh_l'), shin: L('shin_l'), hip: Math.abs(b.thigh_l.head[0]), height: meta.height, eyes: meta.eyes ? { l: up(meta.eyes.l), r: up(meta.eyes.r) } : null };
    // ankle, ball of the foot and heel, relative to the ankle in the rest pose
    R.ankleH = b.foot_l.head[1];
    return R;
  }

  /* ---------- solving one pose ---------- */
  function ik(S, E, a, c, pole) { // shoulder/hip S, hand/ankle E, bone lengths, direction the elbow/knee points to
    let d = v.sub(E, S), n = v.len(d); const x = v.mul(d, 1 / (n || 1)), reach = n;
    n = clamp(n, Math.abs(a - c) + 1e-4, a + c - 1e-4); const p = v.perp(pole, x), cosA = (a * a + n * n - c * c) / (2 * a * n), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    return { mid: v.add(S, v.add(v.mul(x, a * cosA), v.mul(p, a * sinA))), end: v.add(S, v.mul(x, n)), miss: Math.max(0, reach - n) };
  }
  // trunk by forward kinematics: pelvis frame, then spine, chest, neck, head each bend a little on top of the one below
  function trunk(q) {
    const b = R.b, out = {}, frames = {};
    let F = M.euler(M.id(), q.pelvisPitch, q.yaw || 0, q.pelvisRoll || 0); frames.hips = F;
    const at = (k, head, Fk) => { out[k] = { head, tail: v.add(head, M.apply(Fk, b[k].vec)), front: Fk[2], left: Fk[0] }; frames[k] = Fk; return out[k].tail; };
    let p = at('hips', q.pelvis, F);
    F = M.euler(F, q.spine || 0, q.spineYaw || 0, q.spineRoll || 0); p = at('spine', p, F);
    F = M.euler(F, (q.spine || 0) * 0.6 + (q.chest || 0), (q.spineYaw || 0) * 0.5, (q.spineRoll || 0) * 0.5); const chestHead = p; p = at('chest', p, F); const Fc = F;
    F = M.euler(F, q.neck || 0); p = at('neck', p, F); F = M.euler(F, q.head || 0); at('head', p, F);
    for (const s of 'lr') { // shoulder blades: forward/back (protract) and up/down
      const sg = s === 'l' ? 1 : -1, Fs = M.euler(Fc, 0, sg * (q.protract || 0), -sg * (q.shrug || 0)), h = v.add(chestHead, M.apply(Fc, v.sub(b['clav_' + s].head, b.chest.head)));
      out['clav_' + s] = { head: h, tail: v.add(h, M.apply(Fs, b['clav_' + s].vec)), front: Fs[2], left: Fs[0] };
      out['shoulder_' + s] = v.add(h, M.apply(Fs, v.sub(b['arm_' + s].head, b['clav_' + s].head)));
      out['hipjoint_' + s] = v.add(q.pelvis, M.apply(frames.hips, v.sub(b['thigh_' + s].head, b.hips.head)));
    }
    out.frames = frames; return out;
  }
  function limbs(q, T) {
    const b = R.b; let miss = 0;
    for (const s of 'lr') {
      const sg = s === 'l' ? 1 : -1, A = q['arm_' + s], Lg = q['leg_' + s];
      // arm: hand position, elbow direction, palm direction
      const S = T['shoulder_' + s], k = ik(S, A.hand, R.arm, R.fore, A.pole); miss = Math.max(miss, k.miss);
      const ua = v.norm(v.sub(k.mid, S)), fa = v.norm(v.sub(k.end, k.mid)), bend = clamp(1 - v.dot(ua, fa), 0, 1) * 4;
      const back = v.mul(A.pole, -1), ant = v.norm(v.mix(v.perp(back, ua), v.perp(fa, ua), clamp(bend, 0, 1))); // the elbow points to the pole, the biceps the other way
      T['arm_' + s] = { head: S, tail: k.mid, front: ant, bend }; T['fore_' + s] = { head: k.mid, tail: k.end, front: v.norm(v.mix(v.perp(back, fa), v.perp(v.mul(ua, -1), fa), clamp(bend, 0, 1))), palm: A.palm };
      const hd = A.dir ? v.norm(A.dir) : fa; T['hand_' + s] = { head: k.end, tail: v.add(k.end, v.mul(hd, b['hand_' + s].len)), front: v.perp(A.palm || [0, -1, 0], hd) };
      // leg: ankle from the planted foot, knee direction
      const foot = Lg.foot, H = T['hipjoint_' + s];
      const kk = Lg.knee ? { mid: Lg.knee, end: v.add(Lg.knee, v.mul(v.norm(Lg.shinDir), R.shin)), miss: Math.abs(v.len(v.sub(Lg.knee, H)) - R.thigh) } : ik(H, foot.ankle, R.thigh, R.shin, Lg.pole);
      miss = Math.max(miss, kk.miss);
      const th = v.norm(v.sub(kk.mid, H)), sh = v.norm(v.sub(kk.end, kk.mid)), kb = clamp((1 - v.dot(th, sh)) * 4, 0, 1);
      T['thigh_' + s] = { head: H, tail: kk.mid, front: v.norm(v.mix(v.perp(Lg.pole, th), v.perp(v.mul(sh, -1), th), kb)) };
      T['shin_' + s] = { head: kk.mid, tail: kk.end, front: v.norm(v.mix(v.perp(Lg.pole, sh), v.perp(th, sh), kb)) };
      T['foot_' + s] = { head: kk.end, tail: v.add(kk.end, M.apply(foot.F, v.sub(b['foot_' + s].tail, b['foot_' + s].head))), front: foot.F[1] };
      const tf = foot.toes || foot.F, tt = T['foot_' + s].tail; T['toes_' + s] = { head: tt, tail: v.add(tt, M.apply(tf, b['toes_' + s].vec)), front: tf[1] };
      T['ankleErr_' + s] = foot.ankle && !Lg.knee ? v.len(v.sub(kk.end, foot.ankle)) : 0;
    }
    T.miss = miss; return T;
  }
  // a foot standing flat at "ball" (point under the ball of the foot), turned out by "out" degrees; pitch lifts the heel about the ball
  function footAt(s, ball, out = 0, pitch = 0, toesFlat = true, F0) {
    const sg = s === 'l' ? 1 : -1; let F = F0 || M.euler(M.id(), 0, sg * out * D, 0); if (pitch) F = M.rot(F, F[0], pitch); // toes down, heel up
    const restBall = v.sub(R.b['toes_' + s].head, R.b['foot_' + s].head), mtp = v.add(ball, [0, R.b['toes_' + s].head[1], 0]); // the joint at the ball of the foot stays put
    const ankle = v.sub(mtp, M.apply(F, restBall)); const toes = toesFlat && pitch ? M.euler(M.id(), 0, sg * out * D, 0) : F;
    return { ankle: v.add(ankle, [0, 0, 0]), F, toes };
  }

  /* ---------- timing: keys with their own curve per body part ---------- */
  // keys: [[u, value], ...] for u in 0..1 of one repetition; monotone cubic, so no overshoot unless a key asks for it
  function curve(keys, u) {
    if (u <= keys[0][0]) return keys[0][1]; const n = keys.length; if (u >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0; while (u > keys[i + 1][0]) i++;
    const [x0, y0] = keys[i], [x1, y1] = keys[i + 1], h = x1 - x0, t = (u - x0) / h, slope = j => { if (j <= 0 || j >= n - 1) return 0; const a = (keys[j][1] - keys[j - 1][1]) / (keys[j][0] - keys[j - 1][0]), c = (keys[j + 1][1] - keys[j][1]) / (keys[j + 1][0] - keys[j][0]); return a * c <= 0 ? 0 : 2 * a * c / (a + c); };
    const m0 = slope(i) * h, m1 = slope(i + 1) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1;
  }
  const SEG = { hips: 0.11, spine: 0.1, chest: 0.2, neck: 0.03, head: 0.07, arm_l: 0.028, arm_r: 0.028, fore_l: 0.022, fore_r: 0.022, hand_l: 0.006, hand_r: 0.006, thigh_l: 0.1, thigh_r: 0.1, shin_l: 0.047, shin_r: 0.047, foot_l: 0.014, foot_r: 0.014 }; // share of body weight
  const com = T => { let m = 0, p = [0, 0, 0]; for (const k in SEG) { const c = v.mix(T[k].head, T[k].tail, 0.5); p = v.add(p, v.mul(c, SEG[k])); m += SEG[k]; } return v.mul(p, 1 / m); };
  const lag = (u, d) => clamp(u - d, 0, 1); // a body part that follows a little later

  /* ---------- the three exercises ---------- */
  // u: 0 top ... 0.5 bottom ... 1 top. breath: -1..1
  const solve = (f, lo, hi) => { for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (f(m) > 0) hi = m; else lo = m; } return (lo + hi) / 2; }; // f rising: where it crosses 0
  const WRIST = 0.032; // wrist joint above the floor with the palm flat
  const EX = {
    pushup(u, o) {
      const feet = (s, ang) => footAt(s, [s === 'l' ? R.hip * 0.85 : -R.hip * 0.85, 0, 0], 0, (62 + 18 * (1 - ang)) * D, true);
      const board = (th, thH, ang, extra = {}) => { // straight body turning about the balls of the feet
        const ankle = v.mix(feet('l', ang).ankle, feet('r', ang).ankle, 0.5), dirH = [0, Math.sin(thH), Math.cos(thH)];
        const pelvis = v.add(ankle, v.mul(dirH, R.b.hips.head[1] - R.ankleH + 0.005));
        const q = Object.assign({ pelvis, pelvisPitch: 90 * D - thH + (EX.pushup.fold || 0), spine: -(th - thH) * 0.8, chest: -(th - thH) * 0.3 - 0.01 * o.breath, neck: -12 * D, head: -4 * D, protract: 0, shrug: 0 }, extra);
        for (let i = 0; i < 3; i++) { const T = trunk(q), d = v.len(v.sub(T.hipjoint_l, feet('l', ang).ankle)); q.pelvis = v.sub(q.pelvis, v.mul(dirH, d - (R.thigh + R.shin) * 0.995)); } // legs exactly long enough
        return q;
      };
      const P = EX.pushup; if (P.fold == null) { P.fold = 0; for (let i = 0; i < 4; i++) { const T = trunk(board(20 * D, 20 * D, 0)), a = feet('l', 0).ankle, x = v.sub(T.hipjoint_l, a), d = v.norm(v.sub(T.shoulder_l, a)), off = v.sub(x, v.mul(d, v.dot(x, d))); P.fold -= off[1] / v.len(v.sub(T.shoulder_l, T.hipjoint_l)); } } // the trunk turned a little, so ankle, hip and shoulder make one straight line
      if (!P.top) { // once: the top angle puts straight arms under the shoulders, the bottom leaves the chest a fist above the floor
        const arm = (R.arm + R.fore) * 0.985;
        P.top = solve(th => trunk(board(th, th, 0, { protract: 9 * D })).shoulder_l[1] - WRIST - arm, 0, 60 * D);
        const S = trunk(board(P.top, P.top, 0, { protract: 9 * D }));
        P.hands = { l: [S.shoulder_l[0] + 0.07, WRIST, S.shoulder_l[2] + 0.01], r: [S.shoulder_r[0] - 0.07, WRIST, S.shoulder_r[2] + 0.01] };
        P.bottom = solve(th => trunk(board(th, th, 1)).shoulder_l[1] - 0.15, 0, P.top);
      }
      // down: the chest leads; up: the chest leads and the hips follow a moment later. Shoulder blades move back on the way down, forward at the top
      const ang = curve([[0, 0], [0.08, 0.05], [0.42, 0.93], [0.5, 1], [0.56, 0.95], [0.88, 0.03], [1, 0]], u), angH = curve([[0, 0], [0.085, 0.045], [0.425, 0.93], [0.5, 1], [0.58, 0.955], [0.9, 0.025], [1, 0]], u);
      const th = P.top + (P.bottom - P.top) * ang; let thH = P.top + (P.bottom - P.top) * angH;
      const q = board(th, thH, ang, { protract: curve([[0, 9 * D], [0.14, 3 * D], [0.5, -6 * D], [0.66, -1 * D], [0.9, 9.5 * D], [1, 9 * D]], u), neck: -(12 + 3 * ang) * D });
      for (const s of 'lr') { const sg = s === 'l' ? 1 : -1; q['arm_' + s] = { hand: P.hands[s], pole: v.norm([sg * 0.7, 0.2, -0.7]), palm: [0, -1, 0], dir: [sg * 0.12, 0, 1] }; q['leg_' + s] = { foot: feet(s, ang), pole: [0, -1, 0] }; }
      q.contacts = { hand_l: P.hands.l, hand_r: P.hands.r }; return q;
    },
    squat(u, o) {
      const k = curve([[0, 0], [0.06, 0.02], [0.3, 0.55], [0.46, 0.97], [0.5, 1], [0.56, 0.96], [0.82, 0.25], [0.96, 0.01], [1, 0]], u); // knees
      const h = curve([[0, 0], [0.04, 0.05], [0.3, 0.6], [0.47, 0.98], [0.5, 1], [0.55, 0.97], [0.8, 0.3], [0.97, 0.02], [1, 0]], u); // hips back and trunk lean start a moment earlier
      const a = curve([[0, 0], [0.12, 0.15], [0.35, 0.8], [0.5, 1], [0.62, 0.95], [0.9, 0.12], [1, 0]], lag(u, 0.02)); // arms forward for balance, a little later
      const out = 15, fw = 0.13, feet = s => footAt(s, [s === 'l' ? fw : -fw, 0, 0.12], out, 0), ank = v.mix(feet('l').ankle, feet('r').ankle, 0.5);
      const lean = 42 * D * h, mid = EX.squat.stand != null ? EX.squat.stand + (feet('l').ankle[2] + 0.06 - EX.squat.stand) * k : null;
      let q, T0;
      const build = shinLean => { const thighAng = Math.min(95 * D, 84 * D * k + (shinLean - 30 * D * k) * 0.0), knee = v.add(ank, [0, R.shin * Math.cos(shinLean), R.shin * Math.sin(shinLean)]), hipj = v.add(knee, [0, R.thigh * Math.cos(thighAng), -R.thigh * Math.sin(thighAng)]);
        q = { pelvis: v.add(hipj, [0, R.b.hips.head[1] - R.b.thigh_l.head[1], 0]), pelvisPitch: lean * 0.6, spine: lean * 0.25, chest: lean * 0.12 - 0.015 * o.breath, neck: -lean * 0.45, head: -lean * 0.15, protract: 7 * D * a }; T0 = trunk(q); arms(); return q; };
      const arms = () => { for (const s of 'lr') { const sg = s === 'l' ? 1 : -1, S = T0['shoulder_' + s], L = (R.arm + R.fore) * 0.97, down = v.add(S, [sg * 0.03, -L * 0.99, 0.07]), fwd = v.add(S, [sg * 0.03, -0.03, L]);
        const hand = v.add(S, v.mul(v.norm(v.sub(v.mix(down, fwd, a), S)), L));
        q['arm_' + s] = { hand, pole: v.norm([sg * 0.3, -0.2, -1]), palm: v.mix([-sg, 0, 0], [0, -1, 0], a), dir: v.norm(v.sub(hand, S)) };
        q['leg_' + s] = { foot: feet(s), pole: v.norm([sg * Math.sin((out + 3) * D), 0, Math.cos(out * D)]) }; } }; // knees over the toes
      if (mid == null) { build(0); const T = trunk(q); limbs(q, T); EX.squat.stand = com(T)[2]; return EX.squat(u, o); } // standing tall: where the weight is
      const lean0 = solve(sl => { build(sl); const T = trunk(q); limbs(q, T); return com(T)[2] - mid; }, 0, 42 * D); build(lean0); // balance: shins lean until the weight is over the middle of the foot
      q.contacts = {}; return q;
    },
    birddog(u, o) { // one repetition: the right arm and left leg reach (o.side = 1: the other pair). Weight moves onto the other hand and knee first
      const reach = curve([[0, 0], [0.14, 0], [0.42, 0.94], [0.5, 1], [0.72, 1], [0.88, 0.06], [1, 0]], u), shift = curve([[0, 0], [0.12, 1], [0.88, 1], [1, 0]], u);
      const legReach = curve([[0, 0], [0.17, 0], [0.44, 0.95], [0.52, 1], [0.7, 1], [0.86, 0.05], [1, 0]], u), sgn = o.side ? 1 : -1;
      const KNEE = 0.055, hipY = KNEE + R.thigh, P = EX.birddog;
      const base = (pitch, sh) => ({ pelvis: [-sgn * 0.022 * sh, hipY + R.b.hips.head[1] - R.b.thigh_l.head[1], 0], pelvisPitch: pitch, spine: -3 * D - 0.015 * o.breath, chest: 3 * D, neck: -10 * D, head: -12 * D, protract: 5 * D, pelvisRoll: sgn * 2 * D * sh });
      if (!P.pitch) { const arm = (R.arm + R.fore) * 0.97; P.pitch = solve(p => -(trunk(base(p, 0)).shoulder_l[1] - WRIST - arm), 60 * D, 100 * D); const T = trunk(base(P.pitch, 0)); P.hands = { l: [T.shoulder_l[0] + 0.03, WRIST, T.shoulder_l[2]], r: [T.shoulder_r[0] - 0.03, WRIST, T.shoulder_r[2]] }; P.knees = { l: [T.hipjoint_l[0], T.hipjoint_l[1] - R.thigh, T.hipjoint_l[2]], r: [T.hipjoint_r[0], T.hipjoint_r[1] - R.thigh, T.hipjoint_r[2]] }; }
      const q = base(P.pitch, shift), T0 = trunk(q), arm = (R.arm + R.fore) * 0.985, leg = (R.thigh + R.shin) * 0.985;
      for (const s of 'lr') {
        const sg = s === 'l' ? 1 : -1, armUp = s === (o.side ? 'l' : 'r'), legUp = s === (o.side ? 'r' : 'l'), S = T0['shoulder_' + s], H = T0['hipjoint_' + s];
        const handOut = v.add(S, [sg * 0.02, 0.02, arm]), handLift = v.add(P.hands[s], [0, 0.05, 0.03]);
        q['arm_' + s] = armUp ? { hand: v.add(v.mix(P.hands[s], handOut, reach), [0, 0.07 * Math.sin(Math.PI * Math.min(1, reach * 1.6)) * (1 - reach), 0]), pole: v.norm(v.mix([sg * 0.7, 0.2, -0.7], [sg * 0.15, -1, 0], reach)), palm: v.norm(v.mix([0, -1, 0], [-sg, 0, 0], reach)), dir: [0, 0.02, 1] }
          : { hand: P.hands[s], pole: v.norm([sg * 0.7, 0.2, -0.7]), palm: [0, -1, 0], dir: [sg * 0.1, 0, 1] };
        const kneeDown = P.knees[s], ankleDown = v.add(kneeDown, [0, 0.015, -R.shin]);
        if (legUp) { const out = v.add(H, [0, 0.0, -leg]), knee = v.mix(kneeDown, v.add(H, [0, 0, -R.thigh]), legReach), shinDir = v.norm(v.mix([0, 0.03, -1], [0, 0, -1], legReach));
          q['leg_' + s] = { knee: v.add(H, v.mul(v.norm(v.sub(knee, H)), R.thigh)), shinDir, foot: { F: M.euler(M.id(), (165 - 75 * legReach) * D, 0, 0) }, pole: [0, -1, 0] }; } // top of the foot on the floor, then the foot flexed, toes down
        else q['leg_' + s] = { knee: kneeDown, shinDir: [0, 0.03, -1], foot: { F: M.euler(M.id(), 165 * D, 0, 0) }, pole: [0, -1, 0] };
      }
      q.contacts = { hand: P.hands, knee: P.knees }; return q;
    }
  };

  function pose(id, u, o = {}) {
    const breath = o.breath || 0, q = EX[id](clamp(u, 0, 1), { breath, side: o.side || 0 });
    const T = trunk(q); limbs(q, T); T.q = q; return T;
  }
  root.MOTION3D = { setup, pose, curve, com, v, M, EX, get R() { return R; } };
})(typeof self !== 'undefined' ? self : globalThis);
