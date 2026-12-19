// node tools/shots-intro.js   Pictures of the opening scene (v6.3): every 0.2 s frames, a contact sheet and intro.mp4, into screenshots/v6.3/
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process'), { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core')), serve = require('../tests/serve.js');
const out = path.join(__dirname, '../screenshots/v6.3'); fs.mkdirSync(out, { recursive: true });
(async () => {
  const s = await serve(0), url = `http://127.0.0.1:${s.address().port}/`, b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }); await c.addInitScript(() => { try { if (!localStorage.getItem('floor90-intro')) localStorage.setItem('floor90-intro', 'off'); } catch (e) { /* */ } });
  const p = await c.newPage(); p.on('pageerror', e => console.log('PAGE ERROR', e.message)); await p.goto(url); await p.waitForFunction(() => window.MAN && window.INTRO); await p.evaluate(() => MAN.load()); await p.waitForTimeout(500);
  await p.evaluate(() => INTRO.start({ force: true, at: 0 })); await p.waitForSelector('.intro canvas'); await p.waitForTimeout(500);
  const dur = await p.evaluate(() => INTRO.DUR), n = Math.round(dur * 25) + 1, frames = fs.mkdtempSync(path.join(os.tmpdir(), 'intro63-'));
  for (let i = 0; i < n; i++) { await p.evaluate(t => INTRO.seek(t), i / 25); await p.screenshot({ path: path.join(frames, `f${String(i).padStart(3, '0')}.png`) }); }
  const key = [0, 0.7, 1.4, 2.2, 2.9, 3.6, 4.3, 5.0, dur]; const deg = await p.evaluate(k => k.map(t => Math.round(INTRO.scene(t).deg)), key); console.log('camera angles at', key.join(','), '=', deg.join(','));
  key.forEach(t => fs.copyFileSync(path.join(frames, `f${String(Math.round(t * 25)).padStart(3, '0')}.png`), path.join(out, `intro-t${t.toFixed(1)}.png`)));
  const vf = k => ['-y', '-loglevel', 'error', '-framerate', '25', '-i', path.join(frames, 'f%03d.png'), ...k];
  cp.execFileSync('ffmpeg', vf(['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '26', path.join(out, 'intro.mp4')]));
  cp.execFileSync('ffmpeg', vf(['-vf', 'select=not(mod(n\\,14)),scale=195:-1,tile=5x2', '-frames:v', '1', path.join(out, 'intro-sheet.png')]));
  await b.close(); s.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });