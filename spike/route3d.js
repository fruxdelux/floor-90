// Route 2: a 3D man (MakeHuman CC0 mesh, 22 bones) drawn live with three.js (MIT). Soft light from above-front, a soft shadow on the floor.
import * as THREE from './vendor/three.module.min.js';
const V = MOTION3D.v;

export async function create(canvas, o = {}) {
  const meta = await (await fetch('model/man.json')).json(), bin = await (await fetch('model/man.bin')).arrayBuffer(), R = MOTION3D.setup(meta);
  const n = meta.vertices, t = meta.triangles, [lo, hi] = meta.box; let off = 0;
  const q = new Uint16Array(bin, off, n * 3); off += n * 6; const idx = new Uint16Array(bin, off, t * 3); off += t * 6;
  const si = new Uint8Array(bin, off, n * 4); off += n * 4; const sw = new Uint8Array(bin, off, n * 4); off += n * 4; const col = new Uint8Array(bin, off, n * 3);
  const pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) { const k = i % 3; pos[i] = lo[k] + (hi[k] - lo[k]) * q[i] / 65535 - (k === 1 ? R.floor : 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Uint16Array.from(si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(Float32Array.from(sw, x => x / 255), 4));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true)); g.computeVertexNormals();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: !!o.capture, powerPreference: 'low-power' });
  renderer.setPixelRatio(o.ratio || Math.min(2, devicePixelRatio)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x17302d);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  scene.add(new THREE.HemisphereLight(0xfff4e8, 0x2a4440, 1.25));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-1.2, 3.2, 1.6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 6; sun.shadow.bias = -0.0005;
  Object.assign(sun.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 0.5, far: 7 }); scene.add(sun); scene.add(sun.target);
  const rim = new THREE.DirectionalLight(0xbfe6dc, 0.8); rim.position.set(1.5, 1.2, -2); scene.add(rim);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShadowMaterial({ opacity: 0.32 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.75), new THREE.MeshStandardMaterial({ color: 0x2d5a54, roughness: 1 })); mat.rotation.x = -Math.PI / 2; mat.position.y = 0.001; mat.receiveShadow = true; scene.add(mat);
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });

  // bones: rest frame of each (direction along the bone, "front" as the motion code defines it)
  const names = meta.bones.map(b => b.name), bones = names.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
  const rest = {}; const rb = R.b;
  const frontRest = k => { const d = V.norm(rb[k].vec), s = k.slice(-1), sg = s === 'l' ? 1 : -1;
    if (k.startsWith('arm_')) return V.perp(rb['fore_' + s].vec, d); if (k.startsWith('fore_')) return V.perp(V.mul(rb['arm_' + s].vec, -1), d);
    if (k.startsWith('hand_')) return V.perp([-sg, 0, 0], d); if (k.startsWith('foot_') || k.startsWith('toes_')) return V.perp([0, 1, 0], d); return V.perp([0, 0, 1], d); };
  const basis = (d, f) => { const x = V.cross(d, f); return new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...d), new THREE.Vector3(...f)); };
  names.forEach((k, i) => { const h = rb[k].head; rest[k] = basis(V.norm(rb[k].vec), frontRest(k)).invert(); bones[i].userData.inv = new THREE.Matrix4().makeTranslation(-h[0], -h[1], -h[2]); });
  const skeleton = new THREE.Skeleton(bones, bones.map(b => b.userData.inv));
  const mesh = new THREE.SkinnedMesh(g, skin); mesh.castShadow = true; mesh.frustumCulled = false; mesh.bind(skeleton, new THREE.Matrix4()); scene.add(mesh);
  for (const b of bones) scene.add(b);

  function place(T) {
    names.forEach((k, i) => { const p = T[k]; const d = V.norm(V.sub(p.tail, p.head)), f = V.perp(p.front || [0, 0, 1], d);
      const m = basis(d, f).multiply(rest[k]); m.setPosition(p.head[0], p.head[1], p.head[2]); bones[i].matrixWorld.copy(m); });
  }
  function view(kind, w, h) { // camera from the man's right side, a little from the front and above
    renderer.setSize(w, h, false); cam.aspect = w / h;
    const c = kind === 'squat' ? { at: [0, 0.82, 0.0], d: 4.6, yaw: 70, up: 6 } : kind === 'pushup' ? { at: [0, 0.3, 0.66], d: 4.6, yaw: 76, up: 9 } : { at: [0, 0.35, 0.0], d: 4.2, yaw: 74, up: 10 };
    const yw = c.yaw * Math.PI / 180, el = c.up * Math.PI / 180; cam.position.set(c.at[0] - Math.sin(yw) * Math.cos(el) * c.d, c.at[1] + Math.sin(el) * c.d, c.at[2] + Math.cos(yw) * Math.cos(el) * c.d);
    cam.lookAt(...c.at); cam.updateProjectionMatrix(); mat.position.z = kind === 'pushup' ? 0.4 : kind === 'squat' ? 0.1 : 0.1; mat.rotation.z = Math.PI / 2;
    sun.target.position.set(...c.at);
  }
  function draw(T) { place(T); renderer.render(scene, cam); }
  return { draw, view, renderer, info: { vertices: n, triangles: t } };
}
