// node tools/sheet.js <out.png> <id,id,...> [frames=6] [size=260]   every id in a row of frames from start to end (and the other side)
const path = require('path'), fs = require('fs'), os = require('os'), { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core')), serve = require('../tests/serve.js');
(async () => {
  const [out, list, nf = '6', sz = '260'] = process.argv.slice(2), ids = list.split(','), N = +nf, W = +sz, H = Math.round(W * 0.8);
  const s = await serve(0), b = await chromium.launch({ channel: 'chrome', args: (process.env.GL || '--use-angle=swiftshader --enable-unsafe-swiftshader').split(' ') }), p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', e => console.log('err', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('console', m.text()); });
  await p.goto(`http://127.0.0.1:${s.address().port}/tools/preview.html${process.env.FLAT ? '?flat' : ''}`); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sheet-')), rows = [];
  for (const id of ids) { const info = await p.evaluate(i => ({ name: PROGRAM.look(i).name, sides: PROGRAM.look(i).sides === 2 || !!PROGRAM.look(i).alt || !!PROGRAM.look(i).half, moving: !!POSES.get(i).b, circle: !!POSES.get(i).circle }), id), cells = [];
    const frames = info.circle ? Array.from({ length: N }, (_, k) => [k / N, 0, 0]) : !info.moving ? Array.from({ length: N }, (_, k) => [0, info.sides && k >= N / 2 ? 1 : 0, Math.sin(k / (N - 1) * Math.PI * 2)]) : info.moving ? Array.from({ length: N }, (_, k) => [k / (N - 1) * (info.sides ? 1.6 : 1), 0]).map(([t]) => t <= 1 ? [Math.sin(t * Math.PI / 2) ** 2 * 0 + t, 0] : [t - 0.6, 1]) : [[0, 0], ...(info.sides ? [[0, 1]] : [])];
    for (const [u, side, breath] of frames) { const f = path.join(dir, `${rows.length}-${cells.length}.png`); await p.evaluate(([i, u, sd, br]) => show(i, u, sd, br), [id, info.circle ? u : Math.min(1, u), side, breath || 0]); await p.screenshot({ path: f }); cells.push({ f, cap: `${side ? 'other side, ' : ''}${info.moving || info.circle ? Math.min(1, u).toFixed(2) : 'breath ' + (breath || 0).toFixed(1)}` }); }
    rows.push({ id, name: info.name, cells }); }
  const q = await b.newPage({ viewport: { width: W * N + 220, height: 100 } }); await q.goto('file:///' + dir.replace(/\\/g, '/') + '/');
  await q.setContent(`<body style="margin:0;background:#0d1f1d;color:#f4f1e6;font:600 15px sans-serif">${rows.map(r => `<div style="display:flex;align-items:center;border-bottom:2px solid #000"><div style="width:210px;padding:6px">${r.name}<br><small style="color:#b9cdc8">${r.id}</small></div>${r.cells.map(c => `<div style="position:relative"><img src="file:///${c.f.replace(/\\/g, '/')}" width=${W}><small style="position:absolute;left:4px;bottom:3px;color:#ffd23f">${c.cap}</small></div>`).join('')}</div>`).join('')}</body>`);
  await q.waitForTimeout(300); await q.screenshot({ path: out, fullPage: true }); await b.close(); s.close(); fs.rmSync(dir, { recursive: true });
})();
