/* How the 3D man moves. Every exercise is a start pose (a) and an end pose (b) written as body-language numbers
   (how far the hips drop, how much the trunk leans, where the hands are planted ...). A "base" turns those numbers into
   a full skeleton: it plants hands, feet and knees on the floor and reaches them with two-bone IK, so they cannot slide,
   and it keeps every bone at its real length. Body parts follow their own timing, so the joints do not all move at once.
   Units: metres. y up, floor y = 0. Standing, the man faces +z and his left is +x. */
(function (root) {
  const SK = root.BODY_SKEL || require('./body-skel.js');
  const D = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mixn = (a, b, t) => a + (b - a) * t;
  const v = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]), mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  };
  v.norm = a => { const l = v.len(a) || 1; return v.mul(a, 1 / l); }; v.perp = (a, d) => { const p = v.sub(a, v.mul(d, v.dot(a, d))); return v.len(p) < 1e-6 ? v.norm(v.cross(d, [0.31, 0.83, 0.47])) : v.norm(p); };
  v.rot = (p, axis, ang) => { const k = v.norm(axis), c = Math.cos(ang), s = Math.sin(ang); return v.add(v.add(v.mul(p, c), v.mul(v.cross(k, p), s)), v.mul(k, v.dot(k, p) * (1 - c))); };
  // a frame is [left, up, forward]
  const M = { id: () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]], apply: (m, p) => v.add(v.add(v.mul(m[0], p[0]), v.mul(m[1], p[1])), v.mul(m[2], p[2])) };
  M.rot = (m, axis, ang) => m.map(x => v.rot(x, axis, ang));
  M.euler = (m, pitch = 0, yaw = 0, roll = 0) => { let r = M.rot(m, m[0], pitch); r = M.rot(r, r[1], yaw); return M.rot(r, r[2], roll); }; // pitch: bend forward, yaw: turn left, roll: lean to the right
  M.from = (up, fwd) => { const u = v.norm(up), f = v.perp(fwd, u); return [v.cross(u, f), u, f]; };

  /* ---------- the rest skeleton ---------- */
  const R = (() => {
    const b = {}, floor = SK.box[0][1] + 0.004, up = p => [p[0], p[1] - floor, p[2]];
    SK.bones.forEach(x => { b[x.name] = { head: up(x.head), tail: up(x.tail), parent: x.parent }; });
    for (const k in b) { b[k].vec = v.sub(b[k].tail, b[k].head); b[k].len = v.len(b[k].vec); }
    return { b, floor, arm: b.arm_l.len, fore: b.fore_l.len, thigh: b.thigh_l.len, shin: b.shin_l.len, hip: Math.abs(b.thigh_l.head[0]), ankleH: b.foot_l.head[1], height: SK.height,
      hipDrop: b.hips.head[1] - b.thigh_l.head[1], names: Object.keys(b) };
  })();
  const WRIST = 0.032, ELBOW = 0.045, KNEE = 0.055; // joint centres above the floor when that part rests on it

  /* ---------- solving ---------- */
  function ik(S, E, a, c, pole) { // root, end, bone lengths, the direction the middle joint points to
    const d = v.sub(E, S), n0 = v.len(d), x = v.mul(d, 1 / (n0 || 1)), n = clamp(n0, Math.abs(a - c) + 1e-4, a + c - 1e-4);
    const p = v.perp(pole, x), cosA = (a * a + n * n - c * c) / (2 * a * n), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    return { mid: v.add(S, v.add(v.mul(x, a * cosA), v.mul(p, a * sinA))), end: v.add(S, v.mul(x, n)), miss: Math.max(0, n0 - n) };
  }
  const solve = (f, lo, hi, n = 40) => { const flo = f(lo) > 0; for (let i = 0; i < n; i++) { const m = (lo + hi) / 2; if ((f(m) > 0) === flo) lo = m; else hi = m; } return (lo + hi) / 2; };
  // trunk: pelvis frame, then spine, chest, neck, head, each bending a little on the one below
  function trunk(q) {
    const b = R.b, out = { frames: {} };
    let F = q.frame ? M.euler(q.frame, q.pitch || 0, q.yaw || 0, q.roll || 0) : M.euler(M.id(), q.pitch || 0, q.yaw || 0, q.roll || 0); out.frames.hips = F;
    const at = (k, head, Fk) => { out[k] = { head, tail: v.add(head, M.apply(Fk, b[k].vec)), front: Fk[2] }; out.frames[k] = Fk; return out[k].tail; };
    let p = at('hips', q.pelvis, F);
    F = M.euler(F, q.spine || 0, q.twist || 0, q.side || 0); p = at('spine', p, F);
    F = M.euler(F, (q.spine || 0) * 0.6 + (q.chest || 0), (q.twist || 0) * 0.6, (q.side || 0) * 0.6); const chestHead = p, Fc = F; p = at('chest', p, F);
    F = M.euler(F, q.neck || 0, (q.look || 0) * 0.5, (q.tilt || 0) * 0.5); p = at('neck', p, F); F = M.euler(F, q.head || 0, (q.look || 0) * 0.5, (q.tilt || 0) * 0.5); at('head', p, F);
    for (const s of 'lr') {
      const sg = s === 'l' ? 1 : -1, Fs = M.euler(Fc, 0, sg * (q.protract || 0), -sg * (q.shrug || 0)), h = v.add(chestHead, M.apply(Fc, v.sub(b['clav_' + s].head, b.chest.head)));
      out['clav_' + s] = { head: h, tail: v.add(h, M.apply(Fs, b['clav_' + s].vec)), front: Fs[2] };
      out['shoulder_' + s] = v.add(h, M.apply(Fs, v.sub(b['arm_' + s].head, b['clav_' + s].head)));
      out['hipjoint_' + s] = v.add(q.pelvis, M.apply(out.frames.hips, v.sub(b['thigh_' + s].head, b.hips.head)));
    }
    return out;
  }
  // free limbs by angles in the trunk's own frame. Arm: flex 0 = hanging along the body, 90 = straight ahead, 180 = overhead; abd = out to the side
  function armDir(F, s, flex, abd = 0, across = 0) {
    const sg = s === 'l' ? 1 : -1; let d = v.mul(F[1], -1); d = v.rot(d, F[0], -flex * D); d = v.rot(d, F[2], sg * abd * D); return across ? v.rot(d, F[1], -sg * across * D) : d;
  }
  function armFK(T, s, o) { // o: flex, abd, across, elbow (bend), twist of the elbow direction
    const F = T.frames.chest, S = T['shoulder_' + s], u = armDir(F, s, o.flex || 0, o.abd || 0, o.across || 0), sg = s === 'l' ? 1 : -1;
    let h = v.rot(F[0], F[2], sg * (o.abd || 0) * D); if (o.across) h = v.rot(h, F[1], -sg * o.across * D); if (o.out) h = v.rot(h, u, sg * o.out * D); // the elbow's hinge
    const mid = v.add(S, v.mul(u, R.arm)), fd = v.rot(u, h, -(o.elbow || 0) * D), end = v.add(mid, v.mul(fd, R.fore)), ant = v.perp(v.sub(fd, u), u);
    return { hand: end, pole: v.mul(ant, -1), palm: o.palm || v.mul(F[0], -sg), dir: o.hand ? o.hand : fd, fk: { mid, end } };
  }
  // leg: flex 0 = straight down along the trunk, 90 = thigh forward; abd = out; knee = bend; ankle: + points the toes
  function legFK(T, s, o) {
    const F = T.frames.hips, H = T['hipjoint_' + s], sg = s === 'l' ? 1 : -1; let u = v.mul(F[1], -1); u = v.rot(u, F[0], -(o.flex || 0) * D); u = v.rot(u, F[2], sg * (o.abd || 0) * D);
    const hg = v.rot(F[0], F[2], sg * (o.abd || 0) * D), knee = v.add(H, v.mul(u, R.thigh)), sd = v.rot(u, hg, (o.knee || 0) * D), ankle = v.add(knee, v.mul(sd, R.shin)), back = v.perp(v.sub(sd, u), u);
    let ff = v.rot(sd, hg, -90 * D); ff = v.rot(ff, hg, (o.ankle || 0) * D); // the foot at a right angle to the shin, toes forward; ankle > 0 points the toes
    return { knee, ankle, foot: { F: footFrame(sd, ff) }, pole: back.map(x => -x), fk: true };
  }
  const footBy = (toes, dorsum) => { const f = v.norm(toes), u = v.perp(dorsum, f); return [v.cross(u, f), u, f]; };
  const footFrame = (shinDir, toes) => { const f = v.norm(toes), u = v.perp(v.mul(shinDir, -1), f); return [v.cross(u, f), u, f]; };
  // a foot resting on the floor: ball = point on the floor under the ball of the foot; out = toes turned out (deg); pitch = heel lifted (deg); F0 = which way it points
  function footAt(s, ball, out = 0, pitch = 0, F0) {
    const sg = s === 'l' ? 1 : -1; let F = M.euler(F0 || M.id(), 0, sg * out * D, 0); const flat = F; if (pitch) F = M.rot(F, F[0], pitch * D);
    const restBall = v.sub(R.b['toes_' + s].head, R.b['foot_' + s].head), mtp = v.add(ball, [0, R.b['toes_' + s].head[1], 0]);
    return { ankle: v.sub(mtp, M.apply(F, restBall)), F, toes: flat, ball };
  }
  function limbs(q, T) {
    const b = R.b; let miss = 0;
    for (const s of 'lr') {
      const A = q['arm_' + s], L = q['leg_' + s], S = T['shoulder_' + s], H = T['hipjoint_' + s];
      // arm
      let mid, end; if (A.fk && !A.planted) { mid = A.fk.mid; end = A.fk.end; } else { const k = ik(S, A.hand, R.arm, R.fore, A.pole); mid = k.mid; end = k.end; miss = Math.max(miss, k.miss); }
      const ua = v.norm(v.sub(mid, S)), fa = v.norm(v.sub(end, mid)), bend = clamp((1 - v.dot(ua, fa)) * 4, 0, 1), back = v.mul(A.pole, -1);
      T['arm_' + s] = { head: S, tail: mid, front: v.norm(v.mix(v.perp(back, ua), v.perp(fa, ua), bend)) };
      T['fore_' + s] = { head: mid, tail: end, front: v.norm(v.mix(v.perp(back, fa), v.perp(v.mul(ua, -1), fa), bend)) };
      const hd = A.dir ? v.norm(A.dir) : fa; T['hand_' + s] = { head: end, tail: v.add(end, v.mul(hd, b['hand_' + s].len)), front: v.perp(A.palm || [0, -1, 0], hd) };
      // leg
      let kn, an;
      if (L.fk) { kn = L.knee; an = L.ankle; }
      else if (L.knee) { kn = L.knee; an = v.add(L.knee, v.mul(v.norm(L.shinDir), R.shin)); miss = Math.max(miss, Math.abs(v.len(v.sub(kn, H)) - R.thigh)); }
      else { const k = ik(H, L.foot.ankle, R.thigh, R.shin, L.pole); kn = k.mid; an = k.end; miss = Math.max(miss, k.miss); }
      const th = v.norm(v.sub(kn, H)), sh = v.norm(v.sub(an, kn)), kb = clamp((1 - v.dot(th, sh)) * 4, 0, 1), pole = L.pole || [0, 0, 1];
      T['thigh_' + s] = { head: H, tail: kn, front: v.norm(v.mix(v.perp(pole, th), v.perp(v.mul(sh, -1), th), kb)) };
      T['shin_' + s] = { head: kn, tail: an, front: v.norm(v.mix(v.perp(pole, sh), v.perp(th, sh), kb)) };
      const F = L.foot.F; T['foot_' + s] = { head: an, tail: v.add(an, M.apply(F, b['foot_' + s].vec)), front: F[1] };
      const tf = L.foot.toes || F, tt = T['foot_' + s].tail; T['toes_' + s] = { head: tt, tail: v.add(tt, M.apply(tf, b['toes_' + s].vec)), front: tf[1] };
    }
    T.miss = miss; return T;
  }
  const SEG = { hips: 0.11, spine: 0.1, chest: 0.2, neck: 0.03, head: 0.07, arm_l: 0.028, arm_r: 0.028, fore_l: 0.022, fore_r: 0.022, hand_l: 0.006, hand_r: 0.006, thigh_l: 0.1, thigh_r: 0.1, shin_l: 0.047, shin_r: 0.047, foot_l: 0.014, foot_r: 0.014 };
  const com = T => { let m = 0, p = [0, 0, 0]; for (const k in SEG) { const c = v.mix(T[k].head, T[k].tail, 0.5); p = v.add(p, v.mul(c, SEG[k])); m += SEG[k]; } return v.mul(p, 1 / m); };
  const full = q => limbs(q, trunk(q));

  /* ---------- bases ---------- */
  const STAND = M.id(), FACE_DOWN = M.from([0, 0, 1], [0, -1, 0]), FACE_UP = M.from([0, 0, 1], [0, 1, 0]), TOES_BACK = M.euler(M.id(), 0, 180 * D, 0);
  const hang = (T, s, o = {}) => armFK(T, s, Object.assign({ flex: 4, abd: 6, elbow: 12 }, o));
  const BASES = {
    /* standing. feet: [x, z, out, heel lift] each; drop: how far the hips go down; lean: hip bend (deg); back: extra rounding; arms: per side, or a function
       lift_l / lift_r: a free leg by angles. balance: the hips move forward or back until the weight is over the feet */
    stand(o) {
      const feet = {}, sides = 'lr';
      for (const s of sides) { const f = o['foot_' + s] || [s === 'l' ? 0.1 : -0.1, 0, 8, 0]; feet[s] = o['lift_' + s] ? null : footAt(s, [f[0], f[4] || 0, f[1]], f[2], f[3]); if (feet[s]) feet[s].air = (f[4] || 0) > 0.003; }
      const planted = sides.split('').filter(s => feet[s] && !feet[s].air), lean = (o.lean || 0) * D, lowest = Math.min(...planted.map(s => feet[s].ankle[1]));
      const make = (y, z, x) => {
        const q = { pelvis: [x, y, z], pitch: lean * 0.62 + (o.tuck || 0) * D, yaw: (o.turn || 0) * D, roll: (o.hipRoll || 0) * D, spine: lean * 0.25 + (o.round || 0) * D, chest: lean * 0.13 + (o.chest || 0) * D, neck: -lean * 0.45 + (o.neck || 0) * D, head: -lean * 0.12 + (o.nod || 0) * D, protract: (o.protract || 0) * D, side: (o.bendSide || 0) * D, look: (o.look || 0) * D };
        const T = trunk(q);
        for (const s of sides) {
          q['leg_' + s] = feet[s] ? { foot: feet[s], pole: v.norm(v.add(v.rot([0, 0, 1], [0, 1, 0], (s === 'l' ? 1 : -1) * ((o['foot_' + s] || [0, 0, 8])[2] + 4) * D), [0, 0.02, 0])) } : legFK(T, s, o['lift_' + s]);
          const a = o['arm_' + s]; q['arm_' + s] = typeof a === 'function' ? a(T, s, q) : a && a.hand ? { hand: a.hand, pole: a.pole || [s === 'l' ? 0.3 : -0.3, -0.3, -1], palm: a.palm, dir: a.dir, planted: true } : o.arms ? ARMS[o.arms](T, s, o, q) : hang(T, s, a || {});
        }
        return q;
      };
      // hip height from how far they drop: legs reach the planted feet; the hips go forward/back for balance
      const top = Math.min(...planted.map(s => feet[s].ankle[1])) + (R.thigh + R.shin) * 0.985 + R.hipDrop + 0.005;
      const x = o.shift || 0, mid = s => v.add(feet[s].ankle, M.apply(feet[s].F, [0, 0, 0.055])), base = planted.map(mid);
      const reachable2 = (yy, zz, x1) => sides.split('').filter(s => feet[s]).every(s => { const T = trunk(make(yy, zz, x1)); return v.len(v.sub(T['hipjoint_' + s], feet[s].ankle)) <= (R.thigh + R.shin) * 0.99; });
      let y = top - (o.drop || 0);
      const target = v.mix(v.mul(base.reduce((a, b) => v.add(a, b), [0, 0, 0]), 1 / base.length), o.on ? mid(o.on) : [0, 0, 0], o.on ? (o.onW != null ? o.onW : 1) : 0); // weight between the feet, or onto one
      let z = o.z != null ? o.z : 0; const one = planted.length === 1;
      const sideways = () => { if (one && o.shift == null) { const f = feet[o.on || planted[0]]; xx = solve(x1 => com(full(make(y, z, x1)))[0] - f.ankle[0] - (o.weightX || 0), -0.3, 0.3, 24); } }; let xx = x;
      for (let i = 0; i < 2; i++) { if (o.balance !== false) { z = solve(zz => com(full(make(y, zz, xx)))[2] - target[2] - (o.weight || 0), -0.6, 0.6, 26); sideways(); } if (!reachable2(y, z, xx)) y = solve(yy => reachable2(yy, z, xx) ? 1 : -1, y - 0.5, y, 30); } // weight over the feet; the hips go only as low and as far as the legs reach
      const q = make(y, z, xx); q.base = 'stand'; q.balance = o.balance; q.support = planted.map(s => 'toes_' + s); q.on = o.on; q.wall = o.wall; return q;
    },
    /* plank family: on toes or knees, palms or forearms. down 0..1 from arms straight to chest near the floor */
    board(o) {
      BASES.board.fold(o.on === 'knees'); const P = o, knees = o.on === 'knees', fore = o.hands === 'forearms', sw = o.width != null ? o.width : 0.07;
      const pivotY = knees ? KNEE : 0, feetZ = 0;
      const fw = o.feetW != null ? o.feetW : R.hip * 0.85, support = s => knees ? null : footAt(s, [s === 'l' ? fw : -fw, 0, feetZ], 0, 70);
      const body = (th, extra = {}) => { // straight board turning about the toes or knees
        const yw = Math.asin(clamp((extra.x || 0) / 1.35, -0.5, 0.5)), dir = v.rot([0, Math.sin(th), Math.cos(th)], [0, 1, 0], -yw), up = dir, fwd = v.rot([0, -Math.cos(th), Math.sin(th)], [0, 1, 0], -yw); // moving sideways: the whole board turns about the feet
        let pivot = knees ? [0, KNEE, feetZ] : v.mix(support('l').ankle, support('r').ankle, 0.5), dist = knees ? R.thigh : (R.thigh + R.shin) * 0.995;
        const q = { frame: M.from(up, fwd), pitch: (BASES.board.fold(knees) + (o.fold || 0)) * D + (extra.pike || 0) * D, pelvis: [extra.x || 0, 0, 0], spine: (extra.spine || 0) * D, chest: 0, neck: -(o.neck != null ? o.neck : 14) * D, head: -4 * D, protract: (extra.protract || 0) * D, side: (extra.roll || 0) * D, roll: (extra.roll || 0) * D * 0.4 };
        const hip = v.add(pivot, v.mul(dir, dist)); q.pelvis = [0, 0, 0]; const t = trunk(q), h = v.mix(t.hipjoint_l, t.hipjoint_r, 0.5); q.pelvis = v.sub(hip, h); // hips exactly at leg length
        return q;
      };
      const key = JSON.stringify([o.on, o.hands, o.width, o.handZ, o.fold, o.wideBy, o.feetW, o.depth]), C = BASES.board.cache || (BASES.board.cache = {});
      if (!C[key]) { // where the hands are planted, and the top and bottom angles
        const reach = fore ? R.arm * 0.995 : (R.arm + R.fore) * 0.975, yJ = fore ? ELBOW : WRIST;
        const hz = o.handZ || [0, 0], off = s => [(s === 'l' ? 1 : -1) * (sw + (o.wideBy || 0)), (hz[s === 'l' ? 0 : 1] || 0)], low = s => Math.sqrt(Math.max(0, reach * reach - off(s)[0] ** 2 - off(s)[1] ** 2)); // how high the shoulder is above a straight arm's hand
        const top = solve(th => trunk(body(th, { protract: 9 })).shoulder_l[1] - yJ - Math.min(low('l'), low('r')), 2 * D, 70 * D), T = trunk(body(top, { protract: 9 }));
        const plant = s => { const S = T['shoulder_' + s], f = off(s); return [S[0] + f[0], yJ, S[2] + f[1]]; };
        const bottom = solve(th => trunk(body(th)).shoulder_l[1] - (o.depth || 0.15), 0, top);
        const hands = { l: plant('l'), r: plant('r') }, far = th => Math.max(...'lr'.split('').map(s => v.len(v.sub(trunk(body(th, { protract: 9 }))['shoulder_' + s], hands[s])))) - reach;
        C[key] = { top: far(top) > 0 ? solve(far, bottom, top) : top, bottom, hands }; // hands planted: lower the top until both arms reach
      }
      const c = C[key], ex = th => ({ x: o.x, spine: o.sag, roll: o.roll, protract: o.protract != null ? o.protract : 9 - 15 * (o.down || 0), pike: o.pike }); let th = mixn(c.top, c.bottom, o.down || 0);
      if (o.x) { const far = o.x < 0 ? 'l' : 'r', fits = t => v.len(v.sub(trunk(body(t, ex())).shoulder_l && trunk(body(t, ex()))['shoulder_' + far], c.hands[far])) - (R.arm + R.fore) * 0.985; if (fits(th) > 0) th = solve(fits, c.bottom * 0.5, th); }
      const q = body(th, ex());
      const T = trunk(q);
      for (const s of 'lr') {
        const sg = s === 'l' ? 1 : -1, lifted = o.lift === s;
        if (fore) { const el = c.hands[s], S = T['shoulder_' + s], ua = v.norm(v.sub(el, S)); q['arm_' + s] = { hand: v.add(el, [-sg * 0.05, WRIST - ELBOW, Math.sqrt(R.fore ** 2 - 0.0025 - (WRIST - ELBOW) ** 2)]), pole: v.norm(v.add(v.mul(ua, 1), [0, 0, -0.3])), palm: [0, -1, 0], dir: [-sg * 0.25, 0, 1], planted: true }; }
        else q['arm_' + s] = lifted ? Object.assign(armToward(T, s, T['shoulder_' + (s === 'l' ? 'r' : 'l')], o.liftBy != null ? o.liftBy : 1, c.hands[s]), {}) : { hand: c.hands[s], pole: v.norm([sg * 0.7, 0.2, -0.7]), palm: [0, -1, 0], dir: [sg * 0.12, 0, 1], planted: true };
        if (knees) { const k = [sg * R.hip * 0.9, KNEE, 0], H = T['hipjoint_' + s]; q['leg_' + s] = { knee: v.add(H, v.mul(v.norm(v.sub(k, H)), R.thigh)), shinDir: v.norm([0, o.feetUp ? 0.35 : 0.04, -1]), foot: { F: footFrame(v.norm([0, o.feetUp ? 0.35 : 0.04, -1]), [0, -0.3, -1]) }, pole: [0, -1, 0] }; }
        else q['leg_' + s] = { foot: support(s), pole: [0, -1, 0] };
      }
      q.base = 'board'; q.support = (fore ? ['fore_l', 'fore_r'] : ['hand_l', 'hand_r']).filter(k => !(o.lift && k.endsWith(o.lift))).concat(knees ? ['shin_l', 'shin_r'] : ['toes_l', 'toes_r']); return q;
    },
    /* upside-down V: hands and feet planted, hips high. bend: elbow bend 0..1 (head goes down), knees: knee bend (deg) */
    pike(o) {
      const feet = s => footAt(s, [s === 'l' ? R.hip * 0.9 : -R.hip * 0.9, 0, 0], 0, o.heel || 0), reach = (R.arm + R.fore) * 0.975, handsZ = 1.08 - (o.short || 0);
      const hands = { l: [0.2, WRIST, handsZ], r: [-0.2, WRIST, handsZ] }, ank = v.mix(feet('l').ankle, feet('r').ankle, 0.5);
      const legL = Math.sqrt(R.thigh ** 2 + R.shin ** 2 + 2 * R.thigh * R.shin * Math.cos((o.knees || 0) * D)) * 0.99;
      const frameFor = dir => M.from(dir, v.cross(dir, [1, 0, 0]).map(x => -x)); // up = along the trunk towards the head, front = towards the legs
      const place = (q, H) => { q.pelvis = [0, 0, 0]; const T = trunk(q), h = v.mix(T.hipjoint_l, T.hipjoint_r, 0.5); q.pelvis = v.sub(H, h); };
      const q = { pelvis: [0, 0, 0], frame: frameFor([0, -0.7, 0.7]), neck: (o.neck != null ? o.neck : 6) * D, head: (o.nod != null ? o.nod : -6) * D, protract: 6 * D };
      if (!BASES.pike.Lt) { place(q, [0, 1, 0]); const T = trunk(q); BASES.pike.Lt = v.len(v.sub(v.mix(T.shoulder_l, T.shoulder_r, 0.5), v.mix(T.hipjoint_l, T.hipjoint_r, 0.5))); }
      // two circles in the side view: around the ankles (leg length) and around the hands (trunk + arms)
      const hc = [0, WRIST, handsZ], r1 = legL, r2 = BASES.pike.Lt + reach * (1 - 0.2 * (o.bend || 0)), // bending the elbows: the hips go forward over the hands and the head goes down
        dy = hc[1] - ank[1], dz = hc[2] - ank[2], dd = Math.hypot(dy, dz), aa = (r1 * r1 - r2 * r2 + dd * dd) / (2 * dd), hh = Math.sqrt(Math.max(0, r1 * r1 - aa * aa));
      const H = [0, ank[1] + aa * dy / dd + hh * dz / dd, ank[2] + aa * dz / dd - hh * dy / dd];
      const dir = v.norm(v.sub(hc, H));
      q.frame = frameFor(dir); place(q, H);
      for (const s of 'lr') { const sg = s === 'l' ? 1 : -1; q['arm_' + s] = { hand: hands[s], pole: [sg * 0.5, 0.5, -0.7], palm: [0, -1, 0], dir: [sg * 0.12, 0, 1], planted: true }; q['leg_' + s] = { foot: feet(s), pole: [0, 0.3, 1] }; }
      q.base = 'pike'; q.support = ['hand_l', 'hand_r', 'foot_l', 'foot_r']; return q;
    },
    /* hands and knees. arm_l / arm_r and leg_l / leg_r may be "reach" (0..1); cat: rounding (+) or hollow (-) of the back */
    quad(o) {
      const hipY = KNEE + R.thigh, P = BASES.quad, rnd = (o.cat || 0) * D;
      const base = (pitch, sh) => ({ pelvis: [o.x || 0, hipY + R.hipDrop, -0.0], frame: FACE_DOWN, pitch: pitch - rnd * 0.5, spine: rnd * 0.9 - 2 * D, chest: rnd * 0.6 + 2 * D, neck: (o.neck != null ? o.neck : -8) * D - rnd * 0.4, head: (o.nod != null ? o.nod : -10) * D - rnd * 0.3, protract: (4 + (o.cat || 0) * 0.3) * D, roll: (o.roll || 0) * D, twist: (o.twist || 0) * D });
      if (!P.c) { const arm = (R.arm + R.fore) * 0.97; const pitch = solve(p => trunk(base(p, 0)).shoulder_l[1] - WRIST - arm, -30 * D, 30 * D); const T = trunk(base(pitch, 0)); P.c = { pitch, hands: { l: [T.shoulder_l[0] + 0.03, WRIST, T.shoulder_l[2]], r: [T.shoulder_r[0] - 0.03, WRIST, T.shoulder_r[2]] }, knees: { l: [T.hipjoint_l[0], T.hipjoint_l[1] - R.thigh, T.hipjoint_l[2]], r: [T.hipjoint_r[0], T.hipjoint_r[1] - R.thigh, T.hipjoint_r[2]] } }; }
      const q = base(P.c.pitch), arm = (R.arm + R.fore) * 0.985;
      const fixH = () => { for (let i = 0; i < 3; i++) { const t = trunk(q), d = v.len(v.sub(t.hipjoint_l, P.c.knees.l)) - R.thigh; q.pelvis = v.add(q.pelvis, [0, -d, 0]); } };
      const far = () => { fixH(); const t = trunk(q); return Math.max(...'lr'.split('').filter(s => !o['arm_' + s] && o['up_' + s] == null).map(s => v.len(v.sub(t['shoulder_' + s], P.c.hands[s])))) - arm * 0.99; };
      if (far() > 0) { const p0 = q.pitch; q.pitch = solve(pp => { q.pitch = pp; return far(); }, p0, p0 + 0.6, 30); far(); } // rounding or turning the back: the trunk tips a little so the planted hands stay in reach
      fixH();
      const T2 = trunk(q);
      for (const s of 'lr') {
        const sg = s === 'l' ? 1 : -1, ra = o['arm_' + s] || 0, rl = o['leg_' + s] || 0, S = T2['shoulder_' + s], H = T2['hipjoint_' + s];
        if (o['up_' + s] != null) { const u = o['up_' + s], ax = T2.frames.chest[1], d = v.rot([0, -1, 0.05], ax, sg * Math.PI * smooth(u)), len = (R.arm + R.fore) * (o.upElbow ? 0.55 : 0.97); q['arm_' + s] = { hand: v.add(v.mix(v.add(S, v.mul(d, len)), P.c.hands[s], (1 - smooth(Math.min(1, u * 4))) ), [0, 0, 0]), pole: v.norm(v.mix([sg * 0.7, 0.2, -0.7], o.upElbow ? d : [0, 0, -1], smooth(u))), palm: v.norm(v.mix([0, -1, 0], [0, 0, 1], u)), dir: v.norm(v.mix([sg * 0.1, 0, 1], d, smooth(Math.min(1, u * 2)))), planted: true }; }
        else if (ra) { const out = v.add(S, [sg * 0.02, 0.02, arm]); q['arm_' + s] = { hand: v.add(v.mix(P.c.hands[s], out, ra), [0, 0.07 * Math.sin(Math.PI * Math.min(1, ra * 1.6)) * (1 - ra), 0]), pole: v.norm(v.mix([sg * 0.7, 0.2, -0.7], [sg * 0.15, -1, 0], ra)), palm: v.norm(v.mix([0, -1, 0], [-sg, 0, 0], ra)), dir: [0, 0.02, 1], planted: true }; }
        else q['arm_' + s] = { hand: P.c.hands[s], pole: v.norm([sg * 0.7, 0.2, -0.7]), palm: [0, -1, 0], dir: [sg * 0.1, 0, 1], planted: true };
        const kd = P.c.knees[s];
        const toes = rl => v.rot([0, 0, -1], [1, 0, 0], (-8 - 82 * rl) * D), foot = rl => ({ F: footBy(toes(rl), v.rot(toes(rl), [1, 0, 0], -90 * D)) });
        if (rl) { const knee = v.mix(kd, v.add(H, [0, 0, -R.thigh]), rl), sd = v.norm(v.mix([0, 0.03, -1], [0, 0, -1], rl)); q['leg_' + s] = { knee: v.add(H, v.mul(v.norm(v.sub(knee, H)), R.thigh)), shinDir: sd, foot: foot(rl), pole: [0, -1, 0] }; }
        else q['leg_' + s] = { knee: kd, shinDir: [0, 0.03, -1], foot: foot(0), pole: [0, -1, 0] };
      }
      q.base = 'quad'; q.support = ['hand_l', 'hand_r', 'shin_l', 'shin_r'].filter(k => !(o['arm_' + k.slice(-1)] || o['up_' + k.slice(-1)] || o['leg_' + k.slice(-1)]) || !k.startsWith(o['leg_' + k.slice(-1)] ? 'shin' : 'hand')); return q;
    },
    /* lying on the back, head towards +z. lift: hips up (m); feet planted (knees bent) or legs by angles; curl: head and shoulders up (deg) */
    supine(o) {
      const curl = (o.curl || 0) * D, hipY = 0.105 + (o.lift || 0), shY = 0.11;
      const shoulderZ = 0.5, feetZ = o.feetZ != null ? o.feetZ : -0.42;
      const q = { frame: FACE_UP, pelvis: [0, hipY, 0], pitch: 0, spine: 0, chest: curl * 0.6, neck: (o.neck != null ? o.neck : -4) * D + curl * 0.5, head: curl * 0.3 + (o.nod || 0) * D };
      // shoulder blades stay on the floor while the hips lift: the trunk tilts
      const T0 = trunk(q), S0 = v.mix(T0.shoulder_l, T0.shoulder_r, 0.5), H0 = v.mix(T0.hipjoint_l, T0.hipjoint_r, 0.5), len = v.len(v.sub(S0, H0));
      const tilt = Math.asin(clamp((o.lift || 0) / len, -0.95, 0.95)); q.pitch = 0; q.frame = M.from([0, -Math.sin(tilt), Math.cos(tilt)], [0, Math.cos(tilt), Math.sin(tilt)]);
      const T1 = trunk(q), S1 = v.mix(T1.shoulder_l, T1.shoulder_r, 0.5); q.pelvis = v.add(q.pelvis, [0, shY - S1[1] + (o.lift ? 0 : 0) , 0]);
      if (!o.lift) q.pelvis[1] = hipY;
      q.spine = curl * 0.4 - (o.arch || 0) * D; q.neck += tilt * 1.1; const T = trunk(q); // in a hip lift the neck bends so the head stays down
      for (const s of 'lr') {
        const sg = s === 'l' ? 1 : -1, L = o['leg_' + s], A = o['arm_' + s];
        if (L && L.foot) { const f = footAt(s, [sg * (L.foot[0] != null ? L.foot[0] : 0.12), 0, L.foot[1] != null ? L.foot[1] : feetZ], 4, 0, TOES_BACK), u = smooth(L.up || 0);
          if (u > 0) { const H = T['hipjoint_' + s], high = v.add(H, [0, R.thigh * 0.97, -R.shin * 0.3]), path = v.add(v.mix(f.ankle, high, u), [0, 0.06 * Math.sin(Math.PI * u), 0]); q['leg_' + s] = { foot: { ankle: path, F: M.rot(f.F, [1, 0, 0], -40 * D * u), toes: null }, pole: [sg * 0.15, 1, 0] }; }
          else q['leg_' + s] = { foot: f, pole: [sg * 0.15, 1, 0] }; }
        else q['leg_' + s] = legFK(T, s, L || { flex: 0, knee: 3, ankle: 20 });
        if (A && A.floor) { const S0 = T0['shoulder_' + s]; q['arm_' + s] = { hand: [S0[0] + sg * 0.1, WRIST, S0[2] - 0.47], pole: [sg * 0.3, 1, 0], palm: [0, -1, 0], dir: [sg * 0.1, 0, -1], planted: true }; }
        else if (A && A.shin) { const Lq = q['leg_' + s], kn = Lq.knee, an = Lq.ankle; q['arm_' + s] = { hand: v.add(v.mix(kn, an, 0.25), [sg * 0.05, 0.03, 0.02]), pole: [sg * 0.8, -0.2, -0.3], palm: [-sg, 0, 0], dir: v.norm(v.sub(an, kn)), planted: true }; }
        else q['arm_' + s] = armFK(T, s, Object.assign({ flex: 8, abd: 12, elbow: 8 }, A || {}));
      }
      q.base = 'supine'; q.support = 'lr'.split('').filter(s => o['leg_' + s] && o['leg_' + s].foot && !(o['leg_' + s].up > 0)).map(s => 'toes_' + s); return q;
    },
    /* lying on the front, head towards +z. chest: lift of the chest (deg), legs: lift of the legs (deg); forearms: resting on the forearms */
    prone(o) {
      let lift = (o.chest || 0) * D; const q = { frame: FACE_DOWN, pelvis: [0, 0.1, 0], pitch: 0, spine: -lift * 0.55, chest: -lift * 0.45, neck: -(o.neck || 4) * D + lift * 0.3, head: (o.nod || 0) * D };
      if (o.fore) { lift = solve(l => { q.spine = -l * 0.55; q.chest = -l * 0.45; return trunk(q).shoulder_l[1] - ELBOW - R.arm * 0.98; }, 0, 60 * D); q.spine = -lift * 0.55; q.chest = -lift * 0.45; q.neck = lift * 0.5 - 6 * D; }
      const T = trunk(q);
      for (const s of 'lr') {
        const sg = s === 'l' ? 1 : -1;
        q['leg_' + s] = legFK(T, s, { flex: -(o.legs || 0) - 2, abd: 3, knee: 2, ankle: 70 });
        const A = o['arm_' + s] || {}, Tn = trunk(q), S = Tn['shoulder_' + s];
        if (o.fore) { const el = [S[0] + sg * 0.03, ELBOW, S[2] + 0.02]; q['arm_' + s] = { hand: v.add(el, [-sg * 0.06, WRIST - ELBOW, Math.sqrt(R.fore ** 2 - 0.0036 - (WRIST - ELBOW) ** 2)]), pole: [sg * 0.15, -1, -0.3], palm: [0, -1, 0], dir: [-sg * 0.2, 0, 1], planted: true }; }
        else if (o.pillow) { const H = Tn.head.head; q['arm_' + s] = { hand: [sg * 0.05, 0.07, H[2] + 0.12], pole: [sg, -0.2, 0.2], palm: [0, -1, 0], dir: [-sg, 0, 0.2], planted: true }; }
        else q['arm_' + s] = armFK(Tn, s, Object.assign({ flex: -(o.chest || 0) * 0.8 - 8, abd: 8, elbow: 5, palm: [0, 1, 0] }, A));
      }
      q.base = 'prone'; q.support = o.fore ? ['fore_l', 'fore_r'] : []; return q;
    },
    /* lying on the right side, head towards +z, facing +x. lift: hips up for the side plank (0..1); knees: knees bent; top: top leg lift (deg) */
    side(o) {
      const fr = M.from([0, 0, 1], [1, 0, 0]); // up along the body, facing +x, the left side is up
      const knees = !!o.knees, top = o.top || 0, pivot = knees ? [0, KNEE * 0.9, -0.03] : [0, 0.06, -0.02];
      const dist = knees ? R.thigh * 0.98 : (R.thigh + R.shin) * 0.99;
      const at = (q, Hr) => { q.pelvis = [0, 0, 0]; const t = trunk(q); q.pelvis = v.sub(Hr, t.hipjoint_r); }; // the lower hip at Hr
      const straight = th => { const dir = [0, Math.sin(th), Math.cos(th)], q = { frame: M.from(dir, [1, 0, 0]), neck: (o.neck || 0) * D, tilt: (o.tilt != null ? o.tilt : 8) * D }; at(q, v.add(pivot, v.mul(dir, dist))); return q; };
      let q;
      if (o.plank) {
        const C = BASES.side.c || (BASES.side.c = {}), k = knees ? 'k' : 's';
        if (!C[k]) { const th = solve(t => trunk(straight(t)).shoulder_r[1] - ELBOW - R.arm * 0.99, 3 * D, 60 * D), qt = straight(th), T = trunk(qt); C[k] = { th, S: T.shoulder_r, H: T.hipjoint_r, legs: {} }; const L = limbs(Object.assign(qt, side2(qt, T)), T); for (const s2 of 'lr') C[k].legs[s2] = { ankle: L['shin_' + s2].tail, knee: L['shin_' + s2].head }; }
        // the elbow stays under the shoulder and the feet stay put; the hips rise from the floor to the straight line
        const c = C[k], hy = mixn(0.12, c.H[1], o.lift != null ? o.lift : 1), Hr = [c.H[0], hy, pivot[2] + Math.sqrt(Math.max(0, dist * dist - (hy - pivot[1]) ** 2))];
        q = { frame: fr, neck: (o.neck || 0) * D, tilt: (o.tilt != null ? o.tilt : 8) * D };
        let dir = v.norm(v.sub(c.S, Hr)); for (let i = 0; i < 4; i++) { q.frame = M.from(dir, [1, 0, 0]); at(q, Hr); const S = trunk(q).shoulder_r, e = v.sub(v.norm(v.sub(c.S, Hr)), v.norm(v.sub(S, Hr))); dir = v.norm(v.add(dir, e)); }
        const T = trunk(q), el = [c.S[0] - 0.01, ELBOW, c.S[2] - 0.02];
        q.arm_r = { hand: v.add(el, [R.fore * 0.96, WRIST - ELBOW, R.fore * 0.2]), pole: [-1, 0.3, 0.1], palm: [0, -1, 0], dir: [1, 0, 0.2], planted: true };
        q.arm_l = armFK(T, 'l', { flex: 0, abd: o.armUp || 0, elbow: 10, palm: [0, -1, 0] });
        for (const s2 of 'lr') { const g = c.legs[s2];
          if (knees) { const sd = v.norm([-0.25, s2 === 'r' ? 0 : 0.02, -1]), H = T['hipjoint_' + s2]; q['leg_' + s2] = { knee: v.add(H, v.mul(v.norm(v.sub(g.knee, H)), R.thigh)), shinDir: sd, foot: { F: footBy(v.norm(v.add(sd, [0, 0.12, 0])), [1, 0, 0]) }, pole: [1, 0, 0] }; }
          else if (s2 === 'l' && top) q.leg_l = legFK(T, 'l', { flex: 2, abd: top, knee: 2, ankle: 10 });
          else q['leg_' + s2] = { foot: { ankle: g.ankle, F: footBy([1, 0, 0], [0, 0, 1]), toes: null }, pole: [1, 0, 0] }; }
        q.support = ['fore_r', knees ? 'shin_r' : 'foot_r'];
      } else { // lying on the side, head on the lower arm, the top leg lifts
        q = { frame: fr, pelvis: [0, 0.17, 0], neck: 4 * D, tilt: 22 * D, side: -6 * D }; const T = trunk(q), S = T.shoulder_r;
        q.arm_r = { hand: [S[0] - 0.02, WRIST + 0.01, S[2] + 0.46], pole: [-1, 0.3, 0], palm: [0, -1, 0], dir: [0, 0, 1], planted: true };
        q.arm_l = { hand: v.add(T.shoulder_l, [0.18, -0.12, 0.02]).map((x, i) => i === 1 ? Math.max(WRIST, x) : x), pole: [0, 1, -0.3], palm: [0, -1, 0], dir: [0.3, 0, 0.9], planted: true };
        q.leg_l = legFK(T, 'l', { flex: 2, abd: top, knee: 2, ankle: 10 }); q.leg_r = legFK(T, 'r', { flex: 2, abd: 0, knee: 2, ankle: 10 });
      }
      function side2(qt, T) { const out = {}; for (const s2 of 'lr') out['leg_' + s2] = knees ? (() => { const H = T['hipjoint_' + s2], kk = s2 === 'r' ? [0.04, KNEE, pivot[2]] : [0.04, KNEE + 0.12, pivot[2] + 0.01], knee = v.add(H, v.mul(v.norm(v.sub(kk, H)), R.thigh)), sd = v.norm([-0.25, s2 === 'r' ? 0 : 0.02, -1]); return { knee, shinDir: sd, foot: { F: footBy(v.norm(v.add(sd, [0, 0.12, 0])), [1, 0, 0]) }, pole: [1, 0, 0] }; })() : legFK(T, s2, { flex: 2, abd: 0, knee: 2, ankle: 10 }); out.arm_l = armFK(T, 'l', {}); out.arm_r = armFK(T, 'r', {}); return out; }
      q.base = 'side'; return q;
    },
    /* sitting on the floor facing +z. fold: lean forward (deg); legs straight or knees bent; table: hips up on hands and feet (0..1) */
    sit(o) {
      if (o.table != null) { // hands behind, feet planted (table) or heels down with straight legs (face-up plank)
        const straight = !!o.straight, hands = { l: [0.17, WRIST, -0.2], r: [-0.17, WRIST, -0.2] }, lift = o.table, heel = 0.07, legL = (R.thigh + R.shin) * 0.99;
        const feetZ = straight ? 0.02 + Math.sqrt(legL * legL - (0.115 - heel) ** 2) : 0.42, feet = s => straight ? { ankle: [s === 'l' ? 0.1 : -0.1, heel, feetZ], F: footFrame([0, 0.05, 1], [0, 0.95, 0.3]), toes: null } : footAt(s, [s === 'l' ? 0.14 : -0.14, 0, feetZ + 0.12], 4, 0);
        const make = (hy, ang) => { const q = { frame: M.from([0, Math.sin(ang), -Math.cos(ang)], [0, Math.cos(ang), Math.sin(ang)]), pelvis: [0, hy, 0.02], neck: (o.neck != null ? o.neck : 10) * D, head: 0, protract: -8 * D }; return q; };
        // trunk angle: shoulders above the hands with straight arms; hips from sitting (0) to lifted (1)
        let hy = mixn(0.11, straight ? 0.47 : 0.5, lift);
        if (straight && lift > 0) { const line = h => { const hz = feetZ - Math.sqrt(Math.max(0, legL * legL - (h + 0.005 - heel) ** 2)), q2 = make(h, 0); q2.pelvis[2] = hz; q2.frame = make(h, solve(a => { const t = trunk(Object.assign(make(h, a), { pelvis: [0, h, hz] })); return v.len(v.sub(t.shoulder_l, hands.l)) - (R.arm + R.fore) * 0.975; }, -60 * D, 80 * D)).frame; const t = trunk(q2), A = [0, heel, feetZ], S = v.mix(t.shoulder_l, t.shoulder_r, 0.5), H = v.mix(t.hipjoint_l, t.hipjoint_r, 0.5), d = v.norm(v.sub(S, A)), x = v.sub(H, A); return v.sub(x, v.mul(d, v.dot(x, d)))[1]; }; const top = solve(line, 0.2, 0.6, 30); hy = mixn(0.11, top, lift); } // face-up plank: hips on the line from heels to shoulders
        const ang = solve(a => { const T = trunk(make(hy, a)); return v.len(v.sub(T.shoulder_l, hands.l)) - (R.arm + R.fore) * 0.975; }, -60 * D, 80 * D); // shoulders over straight arms
        const q = make(hy, ang); if (straight) { const hz = feetZ - Math.sqrt(Math.max(0, legL * legL - (hy + 0.005 - heel) ** 2)); q.pelvis[2] = hz; q.frame = make(hy, solve(a => { const t = trunk(Object.assign(make(hy, a), { pelvis: [0, hy, hz] })); return v.len(v.sub(t.shoulder_l, hands.l)) - (R.arm + R.fore) * 0.975; }, -60 * D, 80 * D)).frame; } const T = trunk(q);
        // the hips sit at leg length from the feet: move them forward or back
        if (!straight) { for (const s of 'lr') q['leg_' + s] = { foot: feet(s), pole: [0, 1, 0.3] }; }
        else for (const s of 'lr') q['leg_' + s] = { foot: feet(s), pole: [0, 1, 0] };
        for (const s of 'lr') { const sg = s === 'l' ? 1 : -1; q['arm_' + s] = { hand: hands[s], pole: [sg * 0.3, 0.2, 1], palm: [0, -1, 0], dir: [sg * 0.2, 0, -1], planted: true }; }
        q.base = 'table'; return q;
      }
      const fold = (o.fold || 0) * D, q = { frame: M.from([0, 1, -0.25], [0, 0, 1]), pelvis: [0, 0.115, 0], pitch: fold * 0.6, spine: fold * 0.25 + (o.round || 0) * D, chest: fold * 0.15, neck: -fold * 0.2 + 4 * D, head: 0 };
      const T = trunk(q);
      for (const s of 'lr') { const sg = s === 'l' ? 1 : -1, H = T['hipjoint_' + s], bend = (o.knees || 0) * D, reach = Math.sqrt(R.thigh ** 2 + R.shin ** 2 + 2 * R.thigh * R.shin * Math.cos(bend)) * 0.995, dy = H[1] - 0.075, ankle = [H[0] + sg * 0.02, 0.075, H[2] + Math.sqrt(Math.max(0, reach * reach - dy * dy))];
        q['leg_' + s] = { foot: { ankle, F: footFrame(v.norm(v.sub(ankle, H)), [0, 1, 0.25]), toes: null }, pole: [0, 1, 0] };
        if (o.thighs) { const k = ik(H, ankle, R.thigh, R.shin, [0, 1, 0]).mid; q['arm_' + s] = { hand: v.add(v.mix(H, k, 0.62), [sg * 0.01, 0.075, 0]), pole: [sg, 0.3, -0.5], palm: [0, -1, 0], dir: v.norm(v.sub(k, H)), planted: true }; } // hands resting on the thighs
        else q['arm_' + s] = armFK(T, s, Object.assign({ flex: 75, abd: 4, elbow: 6, palm: [0, -1, 0] }, o['arm_' + s] || {})); }
      q.base = 'sit'; return q;
    },
    /* half kneeling: right knee down, left foot in front. push: hips forward (m) */
    kneel(o) {
      const backKnee = [-0.1, KNEE, -0.18], frontFoot = footAt('l', [0.11, 0, 0.42 + (o.step || 0)], 6, 0);
      const make = (z, y) => ({ pelvis: [0, y, z], pitch: (o.lean || 0) * D, spine: -(o.arch || 0) * D, chest: 0, neck: -2 * D, head: 0 });
      const y = solve(yy => { const T = trunk(make(o.push || 0, yy)); return v.len(v.sub(T.hipjoint_r, backKnee)) - R.thigh * 0.995; }, 0.3, 1.0);
      const q = make(o.push || 0, y), T = trunk(q);
      q.leg_l = { foot: frontFoot, pole: [0.15, 0, 1] };
      q.leg_r = { knee: v.add(T.hipjoint_r, v.mul(v.norm(v.sub(backKnee, T.hipjoint_r)), R.thigh)), shinDir: [0, 0.04, -1], foot: { F: footFrame([0, 0.04, -1], [0, -0.2, -1]) }, pole: [0, 0, 1] };
      for (const s of 'lr') q['arm_' + s] = typeof o.arms === 'function' ? o.arms(T, s) : hang(T, s);
      q.base = 'kneel'; return q;
    },
    /* kneeling and folded forward (rest position): sitting back on the heels, arms forward */
    fold(o) {
      const sitBack = o.high ? 0.36 : 0.08, knee = (s) => [s === 'l' ? 0.11 : -0.11, KNEE, 0.25];
      const q = { frame: M.from([0, -0.3, 1], [0, -1, -0.3]), pelvis: [0, 0, 0], pitch: (o.low || 0) * D, spine: 14 * D, chest: 10 * D, neck: -6 * D, head: -10 * D };
      // hips back over the heels at thigh length from the knees, trunk down onto the thighs
      const place = (ang) => { q.frame = M.from([0, -Math.sin(ang), Math.cos(ang)], [0, -Math.cos(ang), -Math.sin(ang)]); q.pelvis = [0, 0, 0]; const t = trunk(q), h = v.mix(t.hipjoint_l, t.hipjoint_r, 0.5), want = [0, KNEE + sitBack + 0.02, 0.25 - Math.sqrt(Math.max(0.01, R.thigh ** 2 - (sitBack + 0.02) ** 2))]; q.pelvis = v.sub(want, h); };
      const ang = solve(a => { place(a); const T = trunk(q); return Math.min(T.head.tail[1], T.head.head[1] + 0.03) - (o.high ? 0.17 : 0.08); }, -50 * D, 70 * D); place(ang);
      const T = trunk(q);
      for (const s of 'lr') {
        const sg = s === 'l' ? 1 : -1, k = knee(s), H = T['hipjoint_' + s];
        q['leg_' + s] = { knee: v.add(H, v.mul(v.norm(v.sub(k, H)), R.thigh)), shinDir: [0, 0.02, -1], foot: { F: footFrame([0, 0.02, -1], [0, -0.25, -1]) }, pole: [0, 0, 1] };
        const S = T['shoulder_' + s]; q['arm_' + s] = o.high ? { hand: [sg * 0.12, 0.17, T.head.tail[2] - 0.02], pole: [sg * 0.8, 0.2, -0.4], palm: [0, -1, 0], dir: [-sg * 0.8, 0, 0.4], planted: true } : { hand: [sg * 0.2, WRIST, S[2] + Math.sqrt(Math.max(0, ((R.arm + R.fore) * 0.96) ** 2 - (S[1] - WRIST) ** 2))], pole: [sg * 0.3, 1, 0], palm: [0, -1, 0], dir: [0, 0, 1], planted: true };
      }
      q.base = 'fold'; return q;
    }
  };
  // arms while standing, by mode
  const reachW = (T, s, dir, bend = 0.03, more = {}) => { const S = T['shoulder_' + s], sg = s === 'l' ? 1 : -1, d = v.norm(dir); return Object.assign({ hand: v.add(S, v.mul(d, (R.arm + R.fore) * (1 - bend))), pole: v.norm(v.add(v.perp([0, 0, -1], d), [sg * 0.3, 0, 0])), palm: [-sg, 0, 0], dir: d }, more); };
  const ARMS = {
    fwd: (T, s, o) => { const sg = s === 'l' ? 1 : -1; return reachW(T, s, v.mix([sg * 0.12, -1, 0.12], [sg * 0.04, -0.06, 1], o.armF || 0), 0.03 + 0.04 * (o.armF || 0), { palm: v.norm(v.mix([-sg, 0, 0], [0, -1, 0], o.armF || 0)) }); },
    down: (T, s) => reachW(T, s, [(s === 'l' ? 1 : -1) * 0.05, -1, 0.05], 0.06),
    hips: (T, s) => { const sg = s === 'l' ? 1 : -1, H = T['hipjoint_' + s], F = T.frames.hips; return { hand: v.add(v.add(H, v.mul(F[1], 0.13)), v.add(v.mul(F[0], sg * 0.08), v.mul(F[2], -0.02))), pole: v.norm(v.add(v.mul(F[0], sg), v.mul(F[2], -0.6))), palm: v.mul(F[0], -sg), dir: v.norm(v.add(v.mul(F[2], 1), v.mul(F[1], -0.5))), planted: true }; },
    wall: (T, s, o) => { const sg = s === 'l' ? 1 : -1, S = T['shoulder_' + s]; return { hand: [S[0] + sg * 0.02, o.wallY || S[1] - 0.02, o.wall - 0.03], pole: [sg * 0.8, -0.6, -0.2], palm: [0, 0, 1], dir: [0, 1, 0.2], planted: true }; },
    // the intro's flex: 0 = arms hanging, 1 = both fists up, elbows out (a double biceps)
    pump: (T, s, o) => { const u = o.pump || 0; return armFK(T, s, { flex: 4 * (1 - u) + 10 * u, abd: 12 + 68 * u, elbow: 10 + 100 * u, out: -75 * u }); },
    swing: (T, s, o) => armFK(T, s, { flex: (s === 'l' ? -1 : 1) * (o.sw || 0) * 28 + 4, abd: 5, elbow: 25 + 15 * Math.abs(o.sw || 0) }),
    circle: (T, s, o) => { const g = (o.circ || 0) * 360 - (s === 'l' ? 0 : 6); return armFK(T, s, { flex: g, abd: 14 + 10 * Math.max(0, -Math.sin(g * D)), elbow: 4 }); },
    side: (T, s, o) => { const g = (o.circ || 0) * 2 * Math.PI; return armFK(T, s, { flex: 12 * Math.sin(g), abd: 88 + 12 * Math.cos(g), elbow: 4, palm: [0, -1, 0] }); },
    clasp: (T, s, o) => { const H = v.mix(T.hipjoint_l, T.hipjoint_r, 0.5), F = T.frames.hips, b = o.armB || 0, sg = s === 'l' ? 1 : -1; return { hand: v.add(v.add(H, v.mul(F[2], -0.13 - 0.08 * b)), v.add(v.mul(F[1], 0.02 + 0.06 * b), v.mul(F[0], sg * 0.025))), pole: v.norm(v.add(v.mul(F[0], sg), v.mul(F[2], 0.2))), palm: v.mul(F[0], -sg), dir: v.mul(F[1], -1), planted: true }; },
    back: (T, s) => { const H = v.mix(T.hipjoint_l, T.hipjoint_r, 0.5), F = T.frames.hips, sg = s === 'l' ? 1 : -1; return { hand: v.add(v.add(H, v.mul(F[2], -0.13)), v.add(v.mul(F[1], 0.14), v.mul(F[0], sg * 0.09))), pole: v.norm(v.add(v.mul(F[0], sg), v.mul(F[2], -1))), palm: v.mul(F[2], 1), dir: v.mul(F[0], -sg), planted: true }; },
    pray: (T, s) => { const C = v.mix(T.chest.head, T.chest.tail, 0.25), F = T.frames.chest, sg = s === 'l' ? 1 : -1; return { hand: v.add(C, v.add(v.mul(F[2], 0.3), v.mul(F[0], sg * 0.015))), pole: v.norm(v.add(v.mul(F[0], sg), v.mul(F[1], -0.5))), palm: v.mul(F[0], -sg), dir: v.norm(v.add(F[1], v.mul(F[2], 0.3))), planted: true }; },
    thighs: (T, s, o, q) => { const H = T['hipjoint_' + s], L = q['leg_' + s], k = ik(H, L.foot.ankle, R.thigh, R.shin, L.pole).mid, sg = s === 'l' ? 1 : -1, at = v.add(v.mix(H, k, 0.72), [sg * 0.01, 0.06, 0]); return { hand: at, pole: [sg, 0.2, -0.6], palm: [0, -1, 0], dir: v.norm(v.sub(k, H)), planted: true }; }
  };
  const FACE_DOWN_FOOT = M.from([0, 0, 1], [0, -1, 0]);
  BASES.board.fold = knees => { const k = knees ? 'k' : 't', c = BASES.board.folds || (BASES.board.folds = {}); if (c[k] != null) return c[k]; c[k] = 0; for (let i = 0; i < 5; i++) { const q = BASES.board({ on: knees ? 'knees' : 'toes', down: 0 }), T = trunk(q), a = knees ? [0, KNEE, 0] : v.mix(q.leg_l.foot.ankle, q.leg_r.foot.ankle, 0.5), s = v.mix(T.shoulder_l, T.shoulder_r, 0.5), h = v.mix(T.hipjoint_l, T.hipjoint_r, 0.5), d = v.norm(v.sub(s, a)), x = v.sub(h, a), off = v.sub(x, v.mul(d, v.dot(x, d))); c[k] -= off[1] / v.len(v.sub(s, h)) / D; BASES.board.cache = {}; } BASES.board.cache = {}; return c[k]; }; // degrees that put ankle, hip and shoulder on one line
  function armToward(T, s, target, amount, from) { const sg = s === 'l' ? 1 : -1, hand = v.mix(from, v.add(target, [0, 0.03, 0.03]), smooth(amount)); return { hand: v.add(hand, [0, 0.05 * Math.sin(Math.PI * amount), 0]), pole: v.norm([sg * 0.6, -0.2, -0.6]), palm: v.norm(v.mix([0, -1, 0], [-sg, 0, 0], amount)), dir: v.norm(v.mix([0, 0, 1], [-sg, 0.3, 0.3], amount)), planted: true }; }
  const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  root.BODY_CORE = { R, v, M, D, ik, solve, trunk, limbs, full, footAt, footFrame, armFK, legFK, armDir, com, BASES, WRIST, ELBOW, KNEE, smooth, clamp, mixn };
})(typeof self !== 'undefined' ? self : globalThis);
