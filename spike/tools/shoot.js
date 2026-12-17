// node spike/tools/shoot.js <route> <out.png> [ex u side ...]: stills on one sheet, for checking. W=size, GL=chrome flags
const path = require('path'), fs = require('fs'), os = require('os'), { chromium } = require(path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core')), serve = require('../../tests/serve.js');
(async () => {
  const [route, out, ...rest] = process.argv.slice(2), shots = [], W = +(process.env.W || 480); for (let i = 0; i < rest.length; i += 3) shots.push([rest[i], +rest[i + 1], +rest[i + 2] || 0]);
  const s = await serve(0), b = await chromium.launch({ channel: 'chrome', args: (process.env.GL || '--use-angle=swiftshader --enable-unsafe-swiftshader').split(' ') }), p = await b.newPage({ viewport: { width: W, height: W } });
  p.on('pageerror', e => console.log('err', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('console', m.text()); });
  await p.goto(`http://127.0.0.1:${s.address().port}/spike/index.html?route=${route}&capture=1&nolabel=1&ratio=1`); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shoot-')), files = [];
  for (const [ex, u, side] of shots) { await p.evaluate(([e, u, sd]) => still(e, u, sd), [ex, u, side]); const f = path.join(dir, files.length + '.png'); await p.screenshot({ path: f }); files.push(f); }
  const q = await b.newPage({ viewport: { width: W * Math.min(+(process.env.COLS || 5), shots.length), height: W * Math.ceil(shots.length / +(process.env.COLS || 5)) } });
  await q.goto('file:///' + dir.replace(/\\/g, '/') + '/'); await q.setContent(`<body style="margin:0;display:flex;flex-wrap:wrap;background:#000">${files.map(f => `<img src="file:///${f.replace(/\\/g, '/')}" width=${W}>`).join('')}</body>`); await q.waitForTimeout(300);
  await q.screenshot({ path: out }); await b.close(); s.close(); fs.rmSync(dir, { recursive: true });
})();
