/* Draws the 3D man with plain WebGL: one skinned mesh (man/man.bin, 22 bones), soft light, a shadow on the floor. No library.
   MAN.create(canvas, quality) -> { view(cam), draw(T), still(), lose() }  or null when WebGL is missing. */
(function (root) {
  const C = root.BODY_CORE, v = C.v;
  let data = null, loading = null;
  function load() { // the mesh, once: positions, triangles, bone indices and weights, colours
    if (data) return Promise.resolve(data); if (loading) return loading;
    return loading = fetch((root.MAN_BASE || '') + 'man/man.bin').then(r => { if (!r.ok) throw new Error('man'); return r.arrayBuffer(); }).then(bin => {
      const S = root.BODY_SKEL, n = S.vertices, t = S.triangles, [lo, hi] = S.box; let o = 0;
      const q = new Uint16Array(bin, o, n * 3); o += n * 6; const idx = new Uint16Array(bin, o, t * 3); o += t * 6;
      const si = new Uint8Array(bin, o, n * 4); o += n * 4; const sw = new Uint8Array(bin, o, n * 4); o += n * 4; const col = new Uint8Array(bin, o, n * 3);
      const pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) { const k = i % 3; pos[i] = lo[k] + (hi[k] - lo[k]) * q[i] / 65535 - (k === 1 ? C.R.floor : 0); }
      const nor = new Float32Array(n * 3); // smooth normals of the rest pose
      for (let i = 0; i < t * 3; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, e1 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], e2 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]], f = v.cross(e1, e2); for (const k of [a, b, c]) { nor[k] += f[0]; nor[k + 1] += f[1]; nor[k + 2] += f[2]; } }
      return data = { n, t, pos, nor, idx: new Uint16Array(idx), si: new Uint8Array(si), sw: new Uint8Array(sw), col: new Uint8Array(col) };
    }).catch(e => { loading = null; throw e; });
  }
  const VS = `attribute vec3 p; attribute vec3 nm; attribute vec4 bi; attribute vec4 bw; attribute vec3 c;
    uniform mat4 B[22]; uniform mat4 VP; uniform vec3 L; uniform mediump float shadow; varying vec3 vn; varying vec3 vc; varying float vy; varying vec3 vw;
    void main(){ mat4 m = B[int(bi.x)]*bw.x + B[int(bi.y)]*bw.y + B[int(bi.z)]*bw.z + B[int(bi.w)]*bw.w; vec4 w = m*vec4(p,1.0); vn = normalize(mat3(m)*nm); vc = c; vy = w.y; vw = w.xyz;
      if (shadow > 0.5) { w.xyz -= L * (w.y / L.y); w.y = 0.002; } gl_Position = VP*w; }`;
  const FS = `precision mediump float; varying vec3 vn; varying vec3 vc; varying float vy; varying vec3 vw; uniform vec3 K; uniform vec3 E; uniform float shadow; uniform vec4 solid; uniform vec4 fc; uniform vec3 bg;
    void main(){ if (shadow > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.26); return; } if (solid.a > 0.0) { gl_FragColor = vec4(fc.w > 0.0 ? mix(solid.rgb, bg, smoothstep(fc.z, fc.w, distance(vw.xz, fc.xy))) : solid.rgb, 1.0); return; } // the floor fades into the background: no edge
      vec3 n = normalize(vn), base = vc*vc; float d = max(dot(n, K), 0.0)*0.85 + 0.15*(dot(n, K)*0.5 + 0.5); float sky = 0.5 + 0.5*n.y; float rim = pow(1.0 - max(dot(n, E), 0.0), 3.0);
      vec3 col = base*(0.32*mix(vec3(0.20,0.27,0.25), vec3(1.0,0.97,0.92), sky) + 1.05*d*vec3(1.0,0.96,0.9)) + rim*vec3(0.10,0.16,0.15) + pow(max(dot(reflect(-K, n), E), 0.0), 18.0)*0.06;
      gl_FragColor = vec4(sqrt(col), 1.0); }`;
  // rest frames of the bones (the same rule as body.js uses for "front")
  function restFrames() {
    const b = C.R.b, out = {};
    for (const k of C.R.names) { const d = v.norm(b[k].vec), s = k.slice(-1), sg = s === 'l' ? 1 : -1; let f;
      if (k.startsWith('arm_')) f = v.perp(b['fore_' + s].vec, d); else if (k.startsWith('fore_')) f = v.perp(v.mul(b['arm_' + s].vec, -1), d); else if (k.startsWith('hand_')) f = v.perp([-sg, 0, 0], d); else if (k.startsWith('foot_') || k.startsWith('toes_')) f = v.perp([0, 1, 0], d); else f = v.perp([0, 0, 1], d);
      out[k] = { d, f, x: v.cross(d, f), h: b[k].head }; }
    return out;
  }
  function mat(T, k, r) { // bone matrix: rest -> pose, column-major
    const p = T[k], d = v.norm(v.sub(p.tail, p.head)), f = v.perp(p.front || [0, 0, 1], d), x = v.cross(d, f), m = new Float32Array(16);
    // R = [x d f] * [rx rd rf]^T
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m[j * 4 + i] = x[i] * r.x[j] + d[i] * r.d[j] + f[i] * r.f[j];
    for (let i = 0; i < 3; i++) m[12 + i] = p.head[i] - (m[i] * r.h[0] + m[4 + i] * r.h[1] + m[8 + i] * r.h[2]); m[15] = 1; return m;
  }
  function look(eye, at, fov, aspect, near, far) { // perspective * view, column-major
    const z = v.norm(v.sub(eye, at)), x = v.norm(v.cross([0, 1, 0], z)), y = v.cross(z, x), f = 1 / Math.tan(fov / 2), V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -v.dot(x, eye), -v.dot(y, eye), -v.dot(z, eye), 1];
    const P = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0], m = new Float32Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += P[k * 4 + i] * V[j * 4 + k]; m[j * 4 + i] = s; } return m;
  }
  function create(canvas, quality = 'high') {
    if (!data) return null;
    let gl = null; try { gl = canvas.getContext('webgl', { antialias: quality === 'high', alpha: false, stencil: true, depth: true, powerPreference: 'low-power', preserveDrawingBuffer: false }); } catch (e) { gl = null; }
    if (!gl) { root.MAN_ERROR = 'no webgl'; return null; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { root.MAN_ERROR = gl.getProgramInfoLog(pr); return null; } gl.useProgram(pr);
    const buf = (a, arr, size, type, norm) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); const l = gl.getAttribLocation(pr, a); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, type, norm, 0, 0); };
    buf('p', data.pos, 3, gl.FLOAT, false); buf('nm', data.nor, 3, gl.FLOAT, false); buf('bi', data.si, 4, gl.UNSIGNED_BYTE, false); buf('bw', data.sw, 4, gl.UNSIGNED_BYTE, true); buf('c', data.col, 3, gl.UNSIGNED_BYTE, true);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.idx, gl.STATIC_DRAW);
    const U = n => gl.getUniformLocation(pr, n), uB = U('B'), uVP = U('VP'), uL = U('L'), uK = U('K'), uE = U('E'), uSh = U('shadow'), uFlat = U('solid'), uFc = U('fc'), uBg = U('bg');
    // the floor and the wall: two flat quads drawn with the same program, all bones at identity
    const ident = new Float32Array(22 * 16); for (let i = 0; i < 22; i++) ident[i * 16] = ident[i * 16 + 5] = ident[i * 16 + 10] = ident[i * 16 + 15] = 1;
    const quad = gl.createBuffer(), rest = restFrames(), names = C.R.names, bones = new Float32Array(22 * 16);
    let cam = null, w = 0, h = 0, lost = false, wall = null;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
    function view(c) { cam = c; wall = c.wall; }
    function size() { const r = quality === 'high' ? Math.min(2, root.devicePixelRatio || 1) : 1, W = canvas.clientWidth ? Math.round(canvas.clientWidth * r) : canvas.width, H = canvas.clientHeight ? Math.round(canvas.clientHeight * r) : canvas.height; if (W !== w || H !== h) { canvas.width = w = W; canvas.height = h = H; } }
    function flatQuad(pts, color) {
      gl.uniformMatrix4fv(uB, false, ident); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts.flat()), gl.DYNAMIC_DRAW);
      const l = gl.getAttribLocation(pr, 'p'); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0); for (const a of ['nm', 'bi', 'bw', 'c']) gl.disableVertexAttribArray(gl.getAttribLocation(pr, a));
      for (const a of ['nm', 'bi', 'bw', 'c']) gl.vertexAttrib4f(gl.getAttribLocation(pr, a), a === 'bw' ? 1 : 0, a === 'nm' ? 1 : 0, 0, 0);
      gl.uniform4f(uFlat, color[0], color[1], color[2], 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.uniform4f(uFlat, 0, 0, 0, 0);
      for (const a of ['nm', 'bi', 'bw', 'c']) gl.enableVertexAttribArray(gl.getAttribLocation(pr, a));
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.__p || null);
    }
    function draw(T) {
      if (lost || !cam) return false; size(); gl.viewport(0, 0, w, h);
      gl.clearColor(0.09, 0.19, 0.176, 1); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      const eye = cam.eye, VP = look(eye, cam.at, cam.fov, w / h, 0.1, 12); gl.uniformMatrix4fv(uVP, false, VP);
      const L = v.norm([-0.35, 1, 0.45]), K = v.norm([-0.5, 0.9, 0.55]); gl.uniform3fv(uL, L); gl.uniform3fv(uK, K);
      gl.uniform1f(uSh, 0); gl.uniform4f(uFlat, 0, 0, 0, 0);
      // floor mat and wall
      const fc = cam.floor || [cam.at[0], 0, cam.at[2]], fx = 6, fz = 6, reach = Math.max(1.3, v.len(v.sub(cam.eye, cam.at)) * 0.32);
      gl.uniform3f(uBg, 0.09, 0.19, 0.176); gl.uniform4f(uFc, fc[0], fc[2], reach * 0.55, reach * 1.25);
      flatQuad([[fc[0] - fx, 0, fc[2] - fz], [fc[0] + fx, 0, fc[2] - fz], [fc[0] - fx, 0, fc[2] + fz], [fc[0] + fx, 0, fc[2] + fz]], [0.16, 0.33, 0.31]);
      gl.uniform4f(uFc, 0, 0, 0, 0);
      if (wall != null) flatQuad([[-1.5, 0, wall], [1.5, 0, wall], [-1.5, 2.2, wall], [1.5, 2.2, wall]], [0.21, 0.36, 0.34]);
      rebind();
      names.forEach((k, i) => bones.set(mat(T, k, rest[k]), i * 16)); gl.uniformMatrix4fv(uB, false, bones);
      // shadow: the body squashed onto the floor along the light, each floor pixel darkened once (stencil)
      gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 0xff); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.uniform1f(uSh, 1); gl.uniform3fv(uE, v.norm(v.sub(eye, cam.at))); gl.drawElements(gl.TRIANGLES, data.t * 3, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.STENCIL_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.uniform1f(uSh, 0);
      gl.drawElements(gl.TRIANGLES, data.t * 3, gl.UNSIGNED_SHORT, 0);
      return true;
    }
    const attrs = [['p', data.pos, 3, gl.FLOAT, false], ['nm', data.nor, 3, gl.FLOAT, false], ['bi', data.si, 4, gl.UNSIGNED_BYTE, false], ['bw', data.sw, 4, gl.UNSIGNED_BYTE, true], ['c', data.col, 3, gl.UNSIGNED_BYTE, true]].map(([a, arr, n, type, norm]) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); return { l: gl.getAttribLocation(pr, a), b, n, type, norm }; });
    function rebind() { for (const a of attrs) { gl.bindBuffer(gl.ARRAY_BUFFER, a.b); gl.enableVertexAttribArray(a.l); gl.vertexAttribPointer(a.l, a.n, a.type, a.norm, 0, 0); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); }
    function time() { const px = new Uint8Array(4), a = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a; } // waits for the picture to be finished
    return { view, draw, time, gl, get lost() { return lost; }, quality, lose() { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } };
  }
  root.MAN = { load, create, look };
})(typeof self !== 'undefined' ? self : globalThis);
