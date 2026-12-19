/* The 2D man: the same body and the same movement as the 3D man, drawn flat on a canvas, for phones without WebGL or too slow for it.
   Muscle shapes for each limb, soft shading, the far side darker. FLAT.create(canvas) -> { view(cam), draw(T) } like MAN. */
(function (root) {
  const V = () => root.BODY_CORE.v;
  const SKIN = ['#f3c3a0', '#d99b78', '#b97b5b'], FAR = ['#c99a7d', '#a97a60', '#8a5f48'], SHIRT = SKIN, SHIRTF = FAR; // version 6: the one character has a bare chest
  const SHORTS = ['#ffd23f', '#f2b705', '#c98f00'], SHORTSF = ['#d9a900', '#b98a00', '#8f6a00'], SHOE = SKIN, SHOEF = FAR, HAIR = '#4f3b30', BEARD = '#33241c', GREY = '#bdb8b3', OUT = '#0b1f1c';
  // half-thickness of each part seen from the side, front and back of the bone, along its length (metres)
  const PROFILE = {
    thigh: { f: [[0, 0.07], [0.15, 0.072], [0.55, 0.068], [0.8, 0.058], [1, 0.048]], b: [[0, 0.075], [0.25, 0.068], [0.6, 0.058], [0.9, 0.048], [1, 0.046]] },
    shin: { f: [[0, 0.046], [0.2, 0.036], [0.6, 0.028], [1, 0.03]], b: [[0, 0.046], [0.25, 0.056], [0.45, 0.05], [0.8, 0.03], [1, 0.03]] },
    arm: { f: [[0, 0.05], [0.25, 0.048], [0.55, 0.045], [0.85, 0.034], [1, 0.033]], b: [[0, 0.052], [0.3, 0.044], [0.6, 0.04], [1, 0.034]] },
    fore: { f: [[0, 0.036], [0.25, 0.04], [0.7, 0.027], [1, 0.022]], b: [[0, 0.036], [0.25, 0.037], [0.7, 0.026], [1, 0.021]] }
  };
  const prof = (p, t) => { let i = 0; while (i < p.length - 2 && t > p[i + 1][0]) i++; const [a, x] = p[i], [b, y] = p[i + 1], s = Math.max(0, Math.min(1, (t - a) / (b - a))), e = s * s * (3 - 2 * s); return x + (y - x) * e; };

  function create(canvas, meta) {
    const c = canvas.getContext('2d'); let S = 1, OX = 0, OY = 0, Wd = 0, Ht = 0, cam = null, ax = null;
    const P = p => { const r = V().sub(p, cam.at); return [OX + V().dot(r, ax.x) * S, OY - V().dot(r, ax.y) * S]; };
    const depth = p => V().dot(V().sub(p, cam.at), ax.e);
    function view(cm) { cam = cm; const v = V(), e = v.norm(v.sub(cm.eye, cm.at)), x = v.norm(v.cross([0, 1, 0], e)), y = v.cross(e, x); ax = { e, x, y }; }
    function size() { const r = canvas.clientWidth ? Math.min(2, devicePixelRatio || 1) : 1, w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height; if (canvas.clientWidth && (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r))) { canvas.width = Math.round(w * r); canvas.height = Math.round(h * r); } c.setTransform(r, 0, 0, r, 0, 0); Wd = w; Ht = h;
      const dist = V().len(V().sub(cam.eye, cam.at)); S = h / (2 * Math.tan(cam.fov / 2) * dist); OX = w / 2; OY = h / 2; }
    function shade(a, b, front, cols, w) { // light from above and in front: across the limb, light on the lit side
      const A = P(a), B = P(b), mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      const lit = nx * -0.45 + ny * -0.9 > 0 ? 1 : -1, g = c.createLinearGradient(mx - nx * w * S * lit, my - ny * w * S * lit, mx + nx * w * S * lit, my + ny * w * S * lit);
      g.addColorStop(0, cols[0]); g.addColorStop(0.55, cols[1]); g.addColorStop(1, cols[2]); return g;
    }
    function limb(seg, p, cols, from = 0, to = 1) { // outline from the front and back profiles
      const v = V(), a = seg.head, b = seg.tail, d = v.sub(b, a), fr = seg.front || [0, 0, 1];
      const A = P(a), B = P(b), sx = B[0] - A[0], sy = B[1] - A[1], L = Math.hypot(sx, sy) || 1, nx = -sy / L, ny = sx / L, F = P(v.add(a, fr)), side = ((F[0] - A[0]) * nx + (F[1] - A[1]) * ny) >= 0 ? 1 : -1; // which screen side is the front
      const pts = [], back = [], N = 14;
      for (let i = 0; i <= N; i++) { const t = from + (to - from) * i / N, x = A[0] + sx * t, y = A[1] + sy * t, f = prof(p.f, t) * S, k = prof(p.b, t) * S; pts.push([x + nx * f * side, y + ny * f * side]); back.push([x - nx * k * side, y - ny * k * side]); }
      const all = pts.concat(back.reverse()); c.beginPath(); all.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath();
      c.fillStyle = shade(v.add(a, v.mul(d, from)), v.add(a, v.mul(d, to)), fr, cols, 0.06); c.fill(); c.lineWidth = 1.6; c.strokeStyle = OUT; c.stroke();
    }
    function chain(segs, profs, cols, ranges) { // e.g. thigh + shin: one outline through the knee
      const v = V(), F = [], B = [], fills = [];
      segs.forEach((seg, j) => { const [from, to] = ranges ? ranges[j] : [0, 1], p = profs[j], A = P(seg.head), Bp = P(seg.tail), sx = Bp[0] - A[0], sy = Bp[1] - A[1], L = Math.hypot(sx, sy) || 1, nx = -sy / L, ny = sx / L, Fp = P(v.add(seg.head, seg.front || [0, 0, 1])), sd = ((Fp[0] - A[0]) * nx + (Fp[1] - A[1]) * ny) >= 0 ? 1 : -1, f0 = [], b0 = [];
        for (let i = 0; i <= 12; i++) { const t = from + (to - from) * i / 12, x = A[0] + sx * t, y = A[1] + sy * t, w1 = prof(p.f, t) * S * 1.12, w2 = prof(p.b, t) * S * 1.12; f0.push([x + nx * w1 * sd, y + ny * w1 * sd]); b0.push([x - nx * w2 * sd, y - ny * w2 * sd]); }
        if (sd < 0) { F.push(...b0); B.push(...f0); } else { F.push(...f0); B.push(...b0); } fills.push({ pts: f0.concat(b0.slice().reverse()), g: shade(seg.head, seg.tail, null, cols, 0.07), joint: j ? [A, (prof(p.f, 0) + prof(p.b, 0)) * 0.56 * S] : null }); });
      const all = F.concat(B.slice().reverse()); c.beginPath(); all.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.lineWidth = 3; c.strokeStyle = OUT; c.lineJoin = 'round'; c.stroke();
      for (const x of fills) { c.beginPath(); x.pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fillStyle = x.g; c.fill(); if (x.joint) { c.beginPath(); c.arc(x.joint[0][0], x.joint[0][1], x.joint[1], 0, 7); c.fill(); } }
    }
    const blob = (pts, cols, a, b) => { c.beginPath(); const n = pts.length; for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (!i) c.moveTo(m[0], m[1]); else c.quadraticCurveTo(p[0], p[1], m[0], m[1]); } c.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2); c.closePath(); c.fillStyle = shade(a, b, null, cols, 0.12); c.fill(); c.lineWidth = 3; c.strokeStyle = OUT; c.lineJoin = 'round'; c.stroke(); c.fill(); };
    function frameOf(seg) { const v = V(), d = v.norm(v.sub(seg.tail, seg.head)), f = v.perp(seg.front || [0, 0, 1], d); return { o: seg.head, d, f, at: (u, w) => v.add(v.add(seg.head, v.mul(d, u)), v.mul(f, w)) }; }
    function torso(T, cols, shorts) {
      const v = V(), side = fr => { const f = frameOf(fr), left = v.norm(v.cross(f.d, f.f)), a = Math.abs(v.dot(left, ax.e)), b = Math.abs(v.dot(f.f, ax.e)), n = v.norm(v.add(v.mul(f.f, a), v.mul(left, b))), k = (a + b * 1.8) / (a + b); return { o: f.o, d: f.d, f: n, at: (u, w) => v.add(v.add(f.o, v.mul(f.d, u)), v.mul(n, w * k)) }; };
      const H = side(T.hips), Sp = side(T.spine), C = side(T.chest), L = v.len(v.sub(T.chest.tail, T.chest.head));
      // a closed outline: back of the pelvis, lower back, shoulder blades, front of the chest, belly, front of the pelvis
      const pts = [H.at(-0.02, -0.1), H.at(0.07, -0.105), Sp.at(0.05, -0.085), Sp.at(0.13, -0.075), C.at(L * 0.25, -0.088), C.at(L * 0.55, -0.1), C.at(L * 0.82, -0.085), C.at(L * 0.98, -0.045), C.at(L * 1.0, 0.03), C.at(L * 0.8, 0.095), C.at(L * 0.55, 0.108 + 0.004 * (T.breath || 0)), C.at(L * 0.25, 0.09), Sp.at(0.12, 0.085), Sp.at(0.03, 0.09), H.at(0.05, 0.09), H.at(-0.02, 0.085), H.at(-0.08, 0.04), H.at(-0.09, -0.06)].map(P);
      blob(pts, cols, T.hips.head, T.chest.tail);
      const sh = [H.at(-0.09, -0.06), H.at(-0.02, -0.105), H.at(0.08, -0.105), H.at(0.08, 0.095), H.at(-0.02, 0.09), H.at(-0.09, 0.04)].map(P); blob(sh, shorts, T.hips.head, T.spine.head); // shorts over the hips
    }
    function head(T) {
      const v = V(), N = frameOf(T.neck), Hd = frameOf(T.head), Lh = v.len(v.sub(T.head.tail, T.head.head));
      limb({ head: T.neck.head, tail: v.add(T.neck.tail, v.mul(Hd.d, 0.015)), front: T.neck.front }, { f: [[0, 0.045], [1, 0.042]], b: [[0, 0.05], [1, 0.045]] }, SKIN);
      const at = (u, w) => P(Hd.at(Lh * u, w)); // u up the head, w towards the face
      const face = [at(0.02, -0.06), at(0.02, 0.0), at(0.0, 0.05), at(0.08, 0.075), at(0.2, 0.082), at(0.3, 0.083), at(0.36, 0.1), at(0.41, 0.097), at(0.5, 0.088), at(0.62, 0.09), at(0.8, 0.075), at(0.95, 0.03), at(1.0, -0.03), at(0.9, -0.09), at(0.6, -0.105), at(0.3, -0.09)];
      blob(face, SKIN, T.head.head, T.head.tail);
      const beard = [at(0.46, -0.045), at(0.41, 0.05), at(0.33, 0.086), at(0.285, 0.092), at(0.2, 0.086), at(0.08, 0.076), at(0.02, 0.0), at(0.05, -0.055), at(0.3, -0.085)]; // short full beard
      c.beginPath(); beard.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fillStyle = BEARD; c.fill();
      const hair = [at(0.58, 0.093), at(0.78, 0.085), at(0.97, 0.035), at(1.04, -0.03), at(0.92, -0.1), at(0.62, -0.115), at(0.4, -0.098), at(0.42, -0.06), at(0.62, -0.03), at(0.7, 0.04)];
      c.beginPath(); hair.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fillStyle = HAIR; c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.4; c.stroke();
      const grey = [at(0.5, -0.105), at(0.57, -0.1), at(0.6, -0.04), at(0.53, -0.045)]; c.beginPath(); grey.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fillStyle = GREY; c.fill(); // grey above the ear
      const ear = at(0.48, -0.02), eye = at(0.55, 0.07), brow = [at(0.61, 0.058), at(0.62, 0.085)], mouth = [at(0.22, 0.07), at(0.24, 0.083)];
      c.beginPath(); c.ellipse(ear[0], ear[1], 0.016 * S, 0.026 * S, 0, 0, 7); c.fillStyle = SKIN[1]; c.fill(); c.stroke();
      c.beginPath(); c.ellipse(eye[0], eye[1], 0.006 * S, 0.006 * S, 0, 0, 7); c.fillStyle = '#2b1a12'; c.fill();
      c.beginPath(); c.moveTo(...brow[0]); c.lineTo(...brow[1]); c.lineWidth = 0.009 * S; c.strokeStyle = HAIR; c.stroke(); c.beginPath(); c.moveTo(...mouth[0]); c.lineTo(...mouth[1]); c.lineWidth = 0.005 * S; c.strokeStyle = '#9c5446'; c.stroke();
    }
    function hand(seg, cols) { const f = frameOf(seg), L = V().len(V().sub(seg.tail, seg.head)); blob([f.at(-0.01, 0.028), f.at(L * 0.55, 0.032), f.at(L * 1.15, 0.016), f.at(L * 1.2, -0.01), f.at(L * 0.6, -0.026), f.at(0, -0.024)].map(P), cols, seg.head, seg.tail); }
    function shoe(foot, toes, cols) { // heel behind the ankle, sole along the foot and toes
      const v = V(), f = frameOf(foot), t = frameOf(toes), sole = v.mul(f.f, -1);
      const pts = [v.add(f.o, v.add(v.mul(f.d, -0.07), v.mul(f.f, -0.055))), v.add(f.o, v.add(v.mul(f.d, -0.08), v.mul(f.f, 0.0))), v.add(f.o, v.add(v.mul(f.d, -0.02), v.mul(f.f, 0.04))), v.add(t.o, v.mul(t.f, 0.035)), v.add(t.o, v.add(v.mul(t.d, 0.085), v.mul(t.f, 0.012))), v.add(t.o, v.add(v.mul(t.d, 0.095), v.mul(t.f, -0.018))), v.add(t.o, v.mul(t.f, -0.03)), v.add(f.o, v.add(v.mul(f.d, -0.03), v.mul(f.f, -0.062)))].map(P);
      blob(pts, cols, foot.head, toes.tail);
    }
    function side(T, s, near) {
      const k = n => T[n + '_' + s];
      const wider = (p, d) => ({ f: p.f.map(([t, w]) => [t, w + d]), b: p.b.map(([t, w]) => [t, w + d]) });
      return { leg: () => { shoe(k('foot'), k('toes'), near ? SHOE : SHOEF); chain([k('thigh'), k('shin')], [PROFILE.thigh, PROFILE.shin], near ? SKIN : FAR, [[0.4, 1], [0, 1]]); chain([k('thigh')], [wider(PROFILE.thigh, 0.008)], near ? SHORTS : SHORTSF, [[0, 0.6]]); },
        arm: () => { hand(k('hand'), near ? SKIN : FAR); chain([k('arm'), k('fore')], [PROFILE.arm, PROFILE.fore], near ? SKIN : FAR, [[0.3, 1], [0, 1]]); } };
    }
    function draw(T) {
      if (!cam) return false; size(); c.fillStyle = '#17302d'; c.fillRect(0, 0, Wd, Ht);
      const fa = P([cam.at[0], 0, cam.at[2]]); c.fillStyle = '#28524c'; c.fillRect(0, Math.min(Ht, Math.max(0, fa[1] - 40)), Wd, Ht); // the floor
      if (cam.wall != null) { const w0 = P([-1, 0, cam.wall]), w1 = P([1, 2.2, cam.wall]); c.fillStyle = '#35605a'; c.fillRect(Math.min(w0[0], w1[0]) - 3, w1[1], Math.abs(w1[0] - w0[0]) + 6, w0[1] - w1[1]); }
      const pts = ['hips', 'chest', 'toes_l', 'toes_r', 'hand_l', 'hand_r', 'head'].map(k => T[k].tail), sh = pts.map(p => P([p[0], 0, p[2]])), x0 = Math.min(...sh.map(p => p[0])), x1 = Math.max(...sh.map(p => p[0])), y0 = sh.reduce((a, p) => a + p[1], 0) / sh.length;
      c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.ellipse((x0 + x1) / 2, y0, (x1 - x0) / 2 + 10, 7, 0, 0, 7); c.fill();
      const nearS = depth(T.shoulder_r) + depth(T.hipjoint_r) > depth(T.shoulder_l) + depth(T.hipjoint_l) ? 'r' : 'l', farS = nearS === 'r' ? 'l' : 'r', far = side(T, farS, false), near = side(T, nearS, true);
      far.arm(); far.leg(); torso(T, SHIRT, SHORTS); head(T); near.leg(); near.arm(); return true;
    }
    return { view, draw, flat: true, time: () => 0, lose() {} };
  }
  root.FLAT = { create };
})(typeof self !== 'undefined' ? self : globalThis);
