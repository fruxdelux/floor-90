// node tools/shots-v6.js   Pictures for version 6 (real 3D through the computer's software renderer; slow but the same pictures a phone draws):
// the pastel dashboard, the opening scene (frames + a contact sheet + intro.mp4), an exercise seen from every side in the app, the flat fallback, the clip slot with and without a file.
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process'), { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core')), serve = require('../tests/serve.js');
const out = path.join(__dirname, '../screenshots/v6'); fs.mkdirSync(out, { recursive: true });
const dayStr = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function progress() { const done = {}, log = []; for (let day = 1; day <= 11; day++) for (const slot of ['am', 'pm']) { const date = dayStr(12 - day); done[day + '-' + slot] = date; log.push({ day, slot, date }); } return { v: 1, current: 12, done, log, swaps: {}, off: [], sound: true, vibrate: true, music: true, vol: 2, track: 1, voice: 'off', safetyOk: true, active: null, gapOk: '' }; }
(async () => {
  const s = await serve(0), url = `http://127.0.0.1:${s.address().port}/`, b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const mk = async (w, h, extra = {}) => { const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: extra.dpr || 1, isMobile: true, hasTouch: true, serviceWorkers: 'block' }); await c.addInitScript(([st, o]) => { try { if (!localStorage.getItem('floor90-v1') && st) localStorage.setItem('floor90-v1', JSON.stringify(st)); if (!localStorage.getItem('floor90-intro')) localStorage.setItem('floor90-intro', 'off'); if (o.flat) localStorage.setItem('floor90-figure', '2d'); } catch (e) { /* */ } }, [extra.state === false ? null : progress(), extra]); const p = await c.newPage(); p.on('pageerror', e => console.log('PAGE ERROR', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('console error:', m.text()); }); return p; };
  const results = [];
  // ---- dashboard ----
  for (const [w, h] of [[390, 844], [360, 740]]) { const p = await mk(w, h, { dpr: 2 }); await p.goto(url); await p.waitForSelector('.hero'); await p.waitForTimeout(400); await p.screenshot({ path: path.join(out, `dashboard-${w}x${h}.png`) }); await p.evaluate(() => { document.querySelector('#view').scrollTop = 9999; }); await p.screenshot({ path: path.join(out, `dashboard-${w}x${h}-bottom.png`) }); await p.context().close(); }
  const p1 = await mk(390, 844); await p1.goto(url + '#plan'); await p1.waitForTimeout(300); await p1.screenshot({ path: path.join(out, 'plan-390x844.png') }); await p1.goto(url + '#more'); await p1.reload(); await p1.waitForTimeout(300); await p1.screenshot({ path: path.join(out, 'more-390x844.png') }); await p1.context().close();
  // ---- opening scene ----
  const pi = await mk(390, 844, { state: false }); await pi.goto(url); await pi.waitForFunction(() => window.MOTION && MAN && true); await pi.waitForTimeout(800);
  await pi.evaluate(() => { window.__ready = MAN.load(); return window.__ready; });
  await pi.evaluate(() => INTRO.start({ force: true, at: 0 })); await pi.waitForSelector('.intro');
  const times = []; for (let i = 0; i < 125; i++) times.push(i / 25); const frames = fs.mkdtempSync(path.join(os.tmpdir(), 'intro-'));
  for (let i = 0; i < times.length; i++) { await pi.evaluate(t => INTRO.seek(t), times[i]); await pi.screenshot({ path: path.join(frames, `f${String(i).padStart(3, '0')}.png`) }); }
  const key = [0.3, 1.2, 1.9, 2.4, 2.9, 3.6, 4.6]; for (const t of key) fs.copyFileSync(path.join(frames, `f${String(Math.round(t * 25)).padStart(3, '0')}.png`), path.join(out, `intro-t${t.toFixed(1)}.png`));
  cp.execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '25', '-i', path.join(frames, 'f%03d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '26', path.join(out, 'intro.mp4')]);
  cp.execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '25', '-i', path.join(frames, 'f%03d.png'), '-vf', 'select=not(mod(n\\,12)),scale=195:-1,tile=7x1', '-frames:v', '1', path.join(out, 'intro-sheet.png')]);
  await pi.evaluate(() => INTRO.skip()); await pi.waitForTimeout(500); results.push(['intro overlay removed after skip', await pi.evaluate(() => !document.querySelector('.intro'))]); await pi.context().close();
  // ---- an exercise from every side, in the app ----
  const pe = await mk(390, 844); await pe.goto(url); await pe.waitForSelector('text=Day 12 of 90'); await pe.getByRole('button', { name: 'Open morning', exact: false }).first().click(); await pe.getByRole('button', { name: 'Start', exact: true }).click(); await pe.waitForSelector('.play'); await pe.waitForTimeout(500);
  for (const k of [0, 1, 2, 3]) { await pe.evaluate(() => document.querySelector('[data-x=skip]').click()); }
  const info = await pe.evaluate(() => document.querySelector('.play h1').textContent); results.push(['playing: ' + info, true]);
  await pe.evaluate(() => { document.querySelector('[data-x=main]').click(); }); // Start now
  for (let i = 0; i < 4; i++) { await pe.waitForTimeout(i ? 4500 : 800); await pe.screenshot({ path: path.join(out, `orbit-app-${i}.png`) }); }
  results.push(['orbit on in the app', await pe.evaluate(() => MOTION.orbit && !!MOTION.last.main && !MOTION.last.main.flat)]);
  await pe.context().close();
  // ---- the flat man: no orbit, still fine ----
  const pf = await mk(390, 844, { flat: true }); await pf.goto(url); await pf.waitForSelector('text=Day 12 of 90'); await pf.getByRole('button', { name: 'Open morning', exact: false }).first().click(); await pf.getByRole('button', { name: 'Start', exact: true }).click(); await pf.waitForSelector('.play'); await pf.waitForTimeout(800); await pf.evaluate(() => { document.querySelector('[data-x=main]').click(); }); await pf.waitForTimeout(1500);
  await pf.screenshot({ path: path.join(out, 'fallback-flat-man.png') }); results.push(['flat man draws, no orbit', await pf.evaluate(() => !!MOTION.last.main && MOTION.last.main.flat === true)]); await pf.context().close();
  // ---- clip slots: no file, then a file ----
  const pc = await mk(390, 844); await pc.goto(url); await pc.waitForSelector('text=Day 12 of 90'); await pc.getByRole('button', { name: 'Open morning', exact: false }).first().click(); await pc.waitForSelector('text=Start'); await pc.waitForTimeout(1200);
  results.push(['no clip file: no overlay, workout list is there', await pc.evaluate(() => !document.querySelector('.clip') && !!document.querySelector('.sticky'))]); await pc.screenshot({ path: path.join(out, 'fallback-no-clip.png') });
  const tmpClip = path.join(os.tmpdir(), 'f90-test-clip.mp4'); cp.execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=360x640:rate=25:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', tmpClip]);
  await pc.route('**/media/slots.json', r => r.fulfill({ json: { clips: ['pm-start'], audio: [] } })); await pc.route('**/clips/pm-start.mp4', r => r.fulfill({ path: tmpClip, contentType: 'video/mp4' })); await pc.goto(url + '#today'); await pc.reload(); await pc.waitForSelector('text=Day 12 of 90'); await pc.getByRole('button', { name: 'Open evening', exact: false }).first().click(); await pc.waitForSelector('.clip video', { timeout: 6000 }); await pc.waitForTimeout(900);
  await pc.screenshot({ path: path.join(out, 'clip-slot-with-file.png') }); results.push(['a clip file plays over the workout list, with its line as caption', await pc.evaluate(() => document.querySelector('.clip .say').textContent)]);
  await pc.locator('.clip .skip').click(); await pc.waitForTimeout(500); results.push(['skip removes the clip', await pc.evaluate(() => !document.querySelector('.clip') && !!document.querySelector('.sticky'))]); await pc.context().close();
  console.log(results.map(r => r.join(': ')).join('\n')); fs.rmSync(frames, { recursive: true }); await b.close(); s.close();
})().catch(e => { console.error(e); process.exit(1); });
