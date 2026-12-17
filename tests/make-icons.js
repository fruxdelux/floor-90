// Run once: node tests/make-icons.js   Draws the app icons into icons/. The icons in use were made with the first, plain figure; running this again would change them.
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core'));
const { figure } = require('../figures.js');
(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--disable-gpu'] }), out = path.join(__dirname, '../icons');
  fs.mkdirSync(out, { recursive: true });
  for (const [name, size, radius, width] of [['icon-192', 192, 22, 84], ['icon-512', 512, 22, 84], ['icon-maskable-512', 512, 0, 66]]) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    const svg = figure('plank', { small: true }).replaceAll('#f6f4ea', '#0d1f1d').replaceAll('#17302d', '#ffd23f').replaceAll('#557a74', '#0d1f1d');
    await p.setContent(`<style>html,body{margin:0;background:transparent}div{width:100vw;height:100vh;background:#ffd23f;border-radius:${radius}%;display:flex;flex-direction:column;align-items:center;justify-content:center;font:900 ${width * 0.5}vw/0.85 system-ui;color:#0d1f1d;letter-spacing:-.05em}svg{width:${width}vw;margin-top:2vw}</style><div>90${svg}</div>`);
    await p.screenshot({ path: path.join(out, name + '.png'), omitBackground: true }); await p.close();
  }
  await b.close();
})();
