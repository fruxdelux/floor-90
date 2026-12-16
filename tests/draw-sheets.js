// Run: node tests/draw-sheets.js   Renders every drawing to screenshots/drawings-N.png for a visual check.
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core'));
const EX = require('../exercises.js'), { figure } = require('../figures.js');
(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--disable-gpu'] }), out = path.join(__dirname, '../screenshots');
  fs.mkdirSync(out, { recursive: true });
  const p = await b.newPage({ viewport: { width: 1500, height: 1180 } }), ids = Object.keys(EX), N = 12;
  for (let i = 0; i * N < ids.length; i++) {
    await p.setContent(`<style>body{margin:0;background:#0d1f1d;color:#fff;font:bold 20px sans-serif;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px}div{background:#17302d;height:370px;padding:6px;text-align:center}svg{width:100%;height:335px}</style>` +
      ids.slice(i * N, i * N + N).map(id => `<div>${EX[id].name}${figure(id)}</div>`).join(''));
    await p.screenshot({ path: path.join(out, `drawings-${i + 1}.png`) });
  }
  await b.close(); console.log(ids.length + ' drawings');
})();
