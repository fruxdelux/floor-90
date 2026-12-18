// node spike/tools/perf.js   time per picture with the processor slowed down 4x (about a mid-range Android phone), 390x390 CSS px at 2.5x pixels
const path = require('path'), { chromium } = require(path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core')), serve = require('../../tests/serve.js');
(async () => {
  const s = await serve(0), out = {};
  for (const gl of [process.env.GL || '--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist']) for (const route of ['2d', '3d']) {
    const b = await chromium.launch({ channel: 'chrome', args: gl.split(' ') }), c = await b.newContext({ viewport: { width: 390, height: 390 }, deviceScaleFactor: 2.5 }), p = await c.newPage();
    await p.goto(`http://127.0.0.1:${s.address().port}/spike/index.html?route=${route}&capture=1&nolabel=1`); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
    const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const r = await p.evaluate(async () => { const gl = ROUTE.renderer ? ROUTE.renderer.getContext() : null, px = new Uint8Array(4), t = []; for (let i = 0; i < 240; i++) { const a = performance.now(); frameAt(i / 30); if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); await new Promise(r => requestAnimationFrame(r)); } t.sort((x, y) => x - y); return { median: t[120], p95: t[228], max: t[239], gpu: gl ? gl.getParameter(gl.RENDERER) : 'canvas 2d' }; });
    out[route] = r; await b.close();
  }
  s.close(); console.log(JSON.stringify(out, null, 1));
})();
