// Run: node tests/browser-test.js   Uses real Chrome at two phone sizes. The clock is sped up for full sessions.
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core'));
const serve = require('./serve.js'), P = require('../program.js'), shots = path.join(__dirname, '../screenshots');
const KEY = 'floor90-v1', problems = [], foreign = [];
const ok = (n, extra = '') => console.log('PASS ', n, extra);
(async () => {
  fs.mkdirSync(shots, { recursive: true });
  let server = await serve(0); const port = server.address().port, url = `http://127.0.0.1:${port}/`;
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--disable-gpu'] });
  const context = async (w, h) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true });
    await c.route('**/media/slots.json', r => r.fulfill({ contentType: 'application/json', body: '{"clips":[],"audio":[]}' })); // these tests are about the plain v6 behaviour (voice lines, no clip box over the buttons); v6-test.js covers the clips
    await c.addInitScript({ path: path.join(__dirname, 'fake-audio.js') }); // the audio clock follows the test's clock
    c.on('page', p => { p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GL Driver Message/.test(m.text())) problems.push(m.text()); }); p.on('pageerror', e => problems.push(e.message)); p.on('request', q => { if (!q.url().startsWith(url) && !/^(blob|data):/.test(q.url())) foreign.push(q.url()); }); });
    return c;
  };
  const state = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
  const tap = (p, t) => p.getByRole('button', { name: t, exact: true }).first().click();
  const shot = (p, n) => p.screenshot({ path: path.join(shots, n + '.png') });
  const noOverflow = async (p, n) => { const r = await p.evaluate(() => { const v = document.querySelector('#view'); return [document.documentElement.scrollWidth - innerWidth, v.scrollWidth - v.clientWidth, v.scrollHeight - v.clientHeight, !!document.querySelector('.play')]; }); assert(r[0] <= 0 && r[1] <= 0, n + ' too wide ' + r); if (r[3]) assert(r[2] <= 0, n + ' does not fit the screen, over by ' + r[2]); };

  for (const [w, h] of [[390, 844], [360, 740]]) {
    const tag = `${w}x${h}`, c = await context(w, h), p = await c.newPage();
    await p.clock.install({ time: new Date('2026-12-16T07:00:00') });
    await p.goto(url); await p.waitForSelector('text=Day 1 of 90'); await noOverflow(p, 'today'); await shot(p, `today-${tag}`);
    await tap(p, 'Open morning'); await noOverflow(p, 'preview'); await shot(p, `session-preview-${tag}`);
    await tap(p, 'Start'); await p.waitForSelector('text=Before you start'); await shot(p, `safety-${tag}`); await tap(p, 'I understand');
    await p.waitForSelector('.play'); await noOverflow(p, 'get ready'); await shot(p, `get-ready-${tag}`);
    // let the timer run by itself through the whole session
    let secs = 0, taken = false; const planned = P.buildSession(1, 'am').total;
    while (await p.locator('.play').count()) {
      await p.clock.runFor(1000); secs++; assert(secs < 620, 'session too long');
      if (!taken && await p.evaluate(() => document.querySelector('.play h1')?.textContent === 'Push-up' && !document.querySelector('.resting') && document.querySelector('#count').textContent === '3')) { taken = true; await noOverflow(p, 'exercise'); await shot(p, `exercise-${tag}`); }
    }
    assert(taken && Math.abs(secs - planned) <= 3, `ran ${secs}s, planned ${planned}s`);
    await p.waitForSelector('text=Well done'); await shot(p, `finished-${tag}`); ok(`${tag} whole morning session ran on its own`, `${secs}s on the clock, plan says ${planned}s`);
    await p.reload(); await p.waitForSelector('text=✓ Done'); assert((await state(p)).done['1-am'] === '2026-12-16'); ok(`${tag} progress is still there after reload`);

    // evening: buttons, pause, back, easier option, leaving and continuing
    await tap(p, 'Open evening'); await tap(p, 'Start'); await tap(p, 'Start now'); await p.clock.runFor(2000); await tap(p, 'Pause');
    const before = await p.locator('#count').textContent(); await p.clock.runFor(5000); assert.equal(await p.locator('#count').textContent(), before); assert((await p.locator('#cue').textContent()).includes('Paused')); await tap(p, 'Resume');
    await p.clock.runFor(2000); assert.notEqual(await p.locator('#count').textContent(), before);
    await tap(p, 'Next'); await tap(p, 'Next'); await p.waitForSelector('text=3 of 11'); await tap(p, 'Back'); await p.waitForSelector('text=2 of 11'); await tap(p, 'Next'); await tap(p, 'Next'); await p.waitForSelector('h1:text("Arm and leg reach")');
    await tap(p, 'How to, or easier'); await shot(p, `easier-${tag}`); await tap(p, 'Easier: Heel taps'); await p.waitForSelector('h1:text("Heel taps")');
    await p.reload(); await p.waitForSelector('text=You stopped in the middle'); await tap(p, 'Continue where I stopped'); await p.waitForSelector('text=4 of 11'); await p.waitForSelector('h1:text("Heel taps")');
    for (let i = 0; i < 8; i++) { await tap(p, 'Start now'); await tap(p, 'Done'); }
    await p.waitForSelector('text=Well done'); await tap(p, 'Back to Today'); await p.waitForSelector('text=Day 1 is done. Rest now.'); let s = await state(p); assert(s.current === 2 && s.swaps.deadbug === 'heel-tap' && s.active === null);
    ok(`${tag} pause, next, back, done, easier choice and continue after reload`);

    // every step of every session fits this screen
    const fit = await p.evaluate(() => {
      const bad = []; const seen = new Set();
      for (let d = 1; d <= 90; d++) for (const slot of ['am', 'pm']) for (const st of PROGRAM.buildSession(d, slot).steps) for (const id of PROGRAM.chain(st.planned)) seen.add(id);
      return [...seen];
    });
    await p.evaluate(() => { location.hash = '#day-1-am'; }); await tap(p, 'Start'); await p.waitForSelector('.play');
    const bad = await p.evaluate(ids => { // put each text and drawing in the real rest screen and measure
      const out = [], v = document.querySelector('#view');
      for (const id of ids) { const e = PROGRAM.look(id); document.querySelector('.play h1').textContent = e.name; document.querySelector('.tempo').textContent = e.how; MOTION.mount(document.querySelector('.play .draw'), id); const dh = document.querySelector('.play .draw').clientHeight; if (v.scrollHeight > v.clientHeight || dh < 150) out.push(id + ' ' + (v.scrollHeight - v.clientHeight) + ' drawing ' + dh); }
      return out;
    }, fit);
    assert.equal(bad.length, 0, bad.join('; ')); ok(`${tag} all ${fit.length} exercise screens fit without scrolling`);
    await tap(p, 'Stop'); await tap(p, 'Stop for now'); await tap(p, 'Forget it');

    // missed days, overview
    await p.evaluate(k => { const x = JSON.parse(localStorage.getItem(k)); x.current = 38; x.done = {}; x.log = []; for (let d = 1; d < 38; d++) for (const t of ['am', 'pm']) if (!(d % 9 === 0 && t === 'pm')) { x.done[d + '-' + t] = '2026-12-05'; x.log.push({ day: d, slot: t, date: '2026-12-05' }); } x.swaps = {}; localStorage.setItem(k, JSON.stringify(x)); }, KEY);
    await p.evaluate(() => { location.hash = '#today'; }); await p.reload(); await p.waitForSelector('text=Welcome back'); await shot(p, `after-a-break-${tag}`);
    await p.click('text=90 days'); await noOverflow(p, 'plan'); await shot(p, `90-days-${tag}`);
    await p.evaluate(() => { document.querySelector('#view').scrollTop = 0; }); await shot(p, `90-days-top-${tag}`);
    await p.click('text=Today'); await tap(p, 'Carry on with day 38'); await p.waitForSelector('text=Day 38 of 90'); assert(!(await p.locator('text=Welcome back').count())); ok(`${tag} an 11-day break keeps the plan at day 38`);

    // export, reset, import
    await p.click('text=More'); await noOverflow(p, 'more'); await shot(p, `more-${tag}`); await p.evaluate(() => document.querySelector('[data-x=voice]').scrollIntoView({ block: 'center' })); await shot(p, `more-voice-${tag}`);
    const [dl] = await Promise.all([p.waitForEvent('download'), tap(p, 'Save a copy to a file')]); const file = path.join(os.tmpdir(), `floor90-${process.pid}-${w}.json`); await dl.saveAs(file); const saved = await state(p);
    await tap(p, 'Delete all progress'); await tap(p, 'Keep my progress'); assert.deepEqual(await state(p), saved);
    await tap(p, 'Delete all progress'); await tap(p, 'Yes, delete everything'); await p.waitForSelector('text=Day 1 of 90'); assert.equal(Object.keys((await state(p)).done).length, 0);
    await p.click('text=More'); const junk = path.join(os.tmpdir(), `floor90-${process.pid}-junk.json`); fs.writeFileSync(junk, '{"v":1,"current":"<img>"}'); await p.setInputFiles('#file', junk); await p.waitForSelector('text=This file does not work'); await tap(p, 'OK');
    await p.setInputFiles('#file', file); await tap(p, 'Load the copy'); await p.waitForSelector('text=Day 38 of 90'); assert.deepEqual(await state(p), saved); fs.unlinkSync(file); fs.unlinkSync(junk); ok(`${tag} save to file, delete with confirmation, bad file refused, load from file`);
    await c.close();
  }

  // calendar: progress saved by the first version (no 'off' list) is kept; trained, missed and "can't today" dates
  for (const [w, h] of [[390, 844], [360, 740]]) { const c = await context(w, h), p = await c.newPage(), cell = d => p.locator(`.cal .cell[aria-label^="${d},"]`).getAttribute('aria-label');
    await p.clock.install({ time: new Date('2026-12-16T07:00:00') }); await p.goto(url);
    const old = { v: 1, current: 3, done: { '1-am': '2026-11-29', '1-pm': '2026-11-29', '2-am': '2026-12-12', '2-pm': '2026-12-14' }, log: [{ day: 1, slot: 'am', date: '2026-11-29' }, { day: 1, slot: 'pm', date: '2026-11-29' }, { day: 2, slot: 'am', date: '2026-12-12' }, { day: 2, slot: 'pm', date: '2026-12-14' }], swaps: {}, sound: true, vibrate: true, safetyOk: true, active: null, gapOk: '' };
    await p.evaluate(([k, x]) => localStorage.setItem(k, JSON.stringify(x)), [KEY, old]); await p.reload(); await p.waitForSelector('text=Day 3 of 90'); await noOverflow(p, 'today with button');
    await tap(p, "I can't today"); await p.waitForSelector('text=Day 3 waits for you'); let s = await state(p); assert.deepEqual(s, { ...old, off: ['2026-12-16'], music: true, vol: 2, track: 1, voice: 'full', orbit: false, intro: true, clips: true }); await shot(p, `cant-today-${w}x${h}`);
    await p.click('#nav >> text=Calendar'); await noOverflow(p, 'calendar'); await shot(p, `calendar-${w}x${h}`);
    assert.equal(await cell(12), '12, trained, 1 workout'); assert.equal(await cell(13), '13, missed'); assert.equal(await cell(16), '16, today, could not train'); assert.equal(await cell(17), '17, nothing marked'); assert.equal(await p.locator('#sum').textContent(), "Trained 2, missed 13, couldn't 1");
    await p.getByRole('button', { name: 'Previous month' }).click(); assert.equal(await cell(28), '28, nothing marked'); assert.equal(await cell(29), '29, trained, 2 workouts or more'); assert.equal(await cell(30), '30, missed'); assert(await p.getByRole('button', { name: 'Previous month' }).isDisabled());
    await p.click('#nav >> text=Today'); await tap(p, 'Undo, I can train'); assert.deepEqual((await state(p)).off, []); await tap(p, "I can't today");
    await tap(p, 'Open morning'); await tap(p, 'Start'); while (await p.locator('.play').count()) { await tap(p, 'Start now'); await tap(p, 'Done'); } await tap(p, 'Back to Today'); s = await state(p); assert(s.off.length === 0 && s.done['3-am'] === '2026-12-16'); assert.equal(await p.getByRole('button', { name: "I can't today" }).count(), 0);
    ok(`${w}x${h} calendar, can't today, undo, and old progress kept`); await c.close(); }

  // last day, finished plan, sessions on harder days
  { const c = await context(360, 740), p = await c.newPage(); await p.goto(url);
    await p.evaluate(k => { const x = { v: 1, current: 90, done: {}, log: [], safetyOk: true }; for (let d = 1; d <= 90; d++) for (const t of ['am', 'pm']) if (d < 90 || t === 'am') x.done[d + '-' + t] = '2026-12-01'; localStorage.setItem(k, JSON.stringify(x)); }, KEY);
    await p.reload(); await p.waitForSelector('text=Day 90 of 90'); await tap(p, 'Open evening'); await tap(p, 'Start'); for (let i = 0; i < 7; i++) { await tap(p, 'Start now'); await tap(p, 'Done'); } await tap(p, 'Back to Today'); await p.waitForSelector('text=90 days done'); ok('day 90 ends the plan'); await c.close(); }

  // real clock, not sped up: 12 seconds
  { const c = await context(390, 844), p = await c.newPage(); await p.goto(url); await tap(p, 'Open morning'); await tap(p, 'Start'); await tap(p, 'I understand'); const t = async () => { const [m, s] = (await p.locator('#left').textContent()).split(' ')[0].split(':'); return m * 60 + +s; }; const a = await t(); await p.waitForTimeout(12000); const gone = a - await t(); assert(gone >= 11 && gone <= 13, 'real clock ' + gone); ok('timer keeps real time', gone + ' s counted in 12 s'); await c.close(); }

  // offline: service worker filled, server stopped, network off
  { const c = await context(390, 844), p = await c.newPage(); await p.goto(url); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); assert(await p.evaluate(() => !!navigator.serviceWorker.controller));
    const man = await p.evaluate(async () => { const m = await (await fetch('manifest.webmanifest')).json(); const sizes = []; for (const i of m.icons) { const b = await createImageBitmap(await (await fetch(i.src)).blob()); sizes.push([i.sizes, b.width + 'x' + b.height]); } return { m, sizes }; });
    assert(man.m.display === 'standalone' && man.m.orientation === 'portrait' && man.sizes.every(x => x[0] === x[1])); ok('manifest and icons', JSON.stringify(man.sizes.map(x => x[1])));
    const cdp = await c.newCDPSession(p), inst = await cdp.send('Page.getInstallabilityErrors').catch(e => ({ error: e.message })); console.log('INFO  Chrome installability report:', JSON.stringify(inst));
    const wake = await p.evaluate(async () => { if (!navigator.wakeLock) return 'not supported'; try { const l = await navigator.wakeLock.request('screen'); await l.release(); return 'granted'; } catch (e) { return e.name; } }); console.log('INFO  wake lock in this browser:', wake);
    server.closeAllConnections(); await new Promise(r => server.close(r)); await c.setOffline(true);
    const errs = problems.length; await p.reload(); await p.waitForSelector('text=Day 1 of 90'); await tap(p, 'Open morning'); await tap(p, 'Start'); await tap(p, 'I understand'); await p.waitForFunction(() => MUSIC.state().playing); for (let i = 0; i < 11; i++) { await tap(p, 'Start now'); await tap(p, 'Done'); } await p.waitForSelector('text=Well done');
    const q = await c.newPage(); await q.goto(url + 'index.html'); await q.waitForSelector('text=✓ Done'); assert.equal(problems.length, errs); ok('offline: music, reload, full session and opening fresh, with the server stopped'); await c.close(); }

  await browser.close();
  assert.deepEqual(problems, []); ok('no console errors or warnings'); assert.deepEqual(foreign, []); ok('no requests to any other address');
})().catch(e => { console.error('FAIL ', e.message, '\nconsole:', problems, foreign); process.exit(1); });
