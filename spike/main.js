// ?route=3d|2d  &ex=pushup|squat|birddog (only one)  &u=0.5 (a still)  &capture=1 (for recordings)
const Q = new URLSearchParams(location.search), route = Q.get('route') || '3d', canvas = document.getElementById('c'), label = document.getElementById('l');
const meta = await (await fetch('model/man.json')).json(); MOTION3D.setup(meta);
const R = route === '3d' ? await (await import('./route3d.js')).create(canvas, { capture: !!Q.get('capture'), ratio: +Q.get('ratio') || undefined }) : ROUTE2D.create(canvas, meta);
let kind = '', W = 0, H = 0;
function frame(s) {
  const w = canvas.clientWidth, h = canvas.clientHeight; if (s.e.id !== kind || w !== W || h !== H) { kind = s.e.id; W = w; H = h; R.view(kind, w, h); }
  const T = MOTION3D.pose(s.e.id, s.u, { side: s.side, breath: s.breath * 0.6 }); R.draw(T, s);
  label.innerHTML = Q.get('nolabel') ? '' : `${s.e.name}<small>${s.label}</small>`; return T;
}
window.frameAt = t => frame(TIMING.at(t, Q.get('ex')));
window.still = (id, u, side = 0) => frame({ e: TIMING.LIST.find(e => e.id === id), u, side, label: '', breath: 0 });
window.ROUTE = R; window.ready = true;
if (!Q.get('capture')) { const t0 = performance.now(), total = TIMING.total(Q.get('ex')); const loop = () => { frameAt(((performance.now() - t0) / 1000) % total); requestAnimationFrame(loop); }; loop(); }
