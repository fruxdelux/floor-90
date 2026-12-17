// Run: node tests/draw-sheets.js   Every exercise at start, middle and end -> screenshots/figures-N.png, plus the film strip.
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core'));
const F = require('../figures.js'), P = require('../program.js'), EX = require('../exercises.js');
const ids = Object.keys(EX).concat(Object.keys(EX).filter(k => typeof EX[k].easier === 'object').map(k => k + '#easy'));
const CSS = 'body{margin:0;background:#0d1f1d;color:#fff;font:bold 18px sans-serif;display:grid;gap:8px;padding:8px}.c{background:#17302d;padding:6px}.r{display:flex;gap:4px;align-items:center}.r>*{flex:1;min-width:0}.r svg{width:100%;height:205px}small{color:#b9cdc8;font-weight:400}';
(async () => {
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--disable-gpu'] }), out = path.join(__dirname, '../screenshots');
  fs.mkdirSync(out, { recursive: true }); const N = 10;
  const p = await b.newPage({ viewport: { width: 1500, height: 1270 } });
  for (let i = 0; i * N < ids.length; i++) {
    await p.setContent(`<style>${CSS}body{grid-template-columns:1fr 1fr}</style>` + ids.slice(i * N, i * N + N).map(id => {
      const d = F.get(id), two = F.hasAlt(id) ? { alt: 1 } : F.hasSides(id) ? { side: 1 } : null, ps = d.circle ? [0, 0.33, 0.66] : d.b ? [0, 0.5, 1] : [0];
      return `<div class="c">${P.look(id).name} <small>${id}${two ? ', last picture: other side' : ''}</small><div class="r">${ps.map(q => F.still(id, { p: q })).join('')}${two ? F.still(id, { p: 1, ...two }) : ''}${d.inset ? F.inset(id, 0) : ''}</div></div>`;
    }).join(''));
    await p.screenshot({ path: path.join(out, `figures-${i + 1}.png`) });
  }
  const film = ['pushup', 'squat', 'birddog', 'bridge'], steps = [0, 0.2, 0.4, 0.6, 0.8, 1];
  await p.setViewportSize({ width: 1800, height: 1010 });
  await p.setContent(`<style>${CSS}</style>` + film.map(id => `<div class="c">${EX[id].name}<div class="r">${steps.map(q => F.still(id, { p: q })).join('')}</div></div>`).join(''));
  await p.screenshot({ path: path.join(out, 'figures-film.png') });
  await b.close(); console.log(ids.length + ' exercise screens drawn');
})();
