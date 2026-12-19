// node tools/look.js <out.png> <id> <view: face|front|back|side|full> [body=1] [w=500] [h=700]   one picture of the man
const path = require('path'), { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core')), serve = require('../tests/serve.js');
(async () => {
  const [out, id = 'march', view = 'face', body = '1', w = '500', h = '700', pp = '0'] = process.argv.slice(2);
  const s = await serve(0), b = await chromium.launch({ channel: 'chrome', args: (process.env.GL || '--use-angle=swiftshader --enable-unsafe-swiftshader').split(' ') }), p = await b.newPage({ viewport: { width: +w, height: +h } });
  p.on('pageerror', e => console.log('err', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('console', m.text()); });
  await p.goto(`http://127.0.0.1:${s.address().port}/tools/preview.html`); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
  await p.evaluate(([id, view, body, pp]) => { window.PP = pp;
    const yaw = { face: 0, front: 0, back: 180, side: 90, full: 30 }[view] * Math.PI / 180, face = view === 'face', H = POSES.pose(id, 0, {}).head.tail, at = face ? [H[0], H[1] - 0.12, H[2]] : [0, 0.9, 0], d = face ? 0.7 : 4.6, fov = (face ? 26 : 26) * Math.PI / 180;
    const eye = [at[0] + Math.sin(yaw) * d, at[1] + (face ? 0.02 : 0.2), at[2] + Math.cos(yaw) * d];
    custom(id, +(window.PP||0), { eye, at, fov, floor: [0, 0, 0] }, +body);
  }, [id, view, body, pp]);
  await p.screenshot({ path: out }); await b.close(); s.close();
})();
