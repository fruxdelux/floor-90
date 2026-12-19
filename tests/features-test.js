// Run: node tests/features-test.js   Undo and the animated figure, in real Chrome. The voice and the music: tests/coach-test.js
const path = require('path'), assert = require('assert');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core'));
const serve = require('./serve.js'), KEY = 'floor90-v1', problems = [], foreign = [];
const ok = (n, extra = '') => console.log('PASS ', n, extra);
const OLD = { v: 1, current: 6, done: {}, log: [], swaps: {}, off: [], sound: true, vibrate: true, safetyOk: true, active: null, gapOk: '' }; // exactly what the version before this one saved
for (let d = 1; d <= 5; d++) for (const t of ['am', 'pm']) { const date = `2026-12-${10 + d}`; OLD.done[`${d}-${t}`] = date; OLD.log.push({ day: d, slot: t, date }); }
(async () => {
  const server = await serve(0), url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--disable-gpu', '--mute-audio'] });
  const open = async (o = {}) => {
    const c = await browser.newContext({ viewport: { width: o.w || 360, height: o.h || 740 }, isMobile: true, hasTouch: true, reducedMotion: o.calm ? 'reduce' : 'no-preference' }); if (o.time) await c.addInitScript({ path: path.join(__dirname, 'fake-audio.js') }); if (o.noGL) await c.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...x) { return /webgl/.test(k) ? null : g.call(this, k, ...x); }; }); // the audio clock follows the test's clock
    await c.route('**/media/slots.json', r => r.fulfill({ contentType: 'application/json', body: '{"clips":[],"audio":[]}' })); // these tests are about the plain v6 behaviour (voice lines, no clip box over the buttons); v6-test.js covers the clips
    const p = await c.newPage();
    p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GL Driver Message/.test(m.text())) problems.push(m.text()); }); p.on('pageerror', e => problems.push(e.message)); p.on('request', q => { if (!q.url().startsWith(url) && !/^(blob|data):/.test(q.url())) foreign.push(q.url()); });
    if (o.time) await p.clock.install({ time: new Date(o.time) }); await p.goto(url);
    if (o.saved) { await p.evaluate(([k, x]) => localStorage.setItem(k, JSON.stringify(x)), [KEY, o.saved]); await p.reload(); } return p;
  };
  const state = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY), tap = (p, t) => p.getByRole('button', { name: t, exact: true }).first().click(), back = async p => { await tap(p, 'Back to Today'); await p.waitForSelector('#nav a[aria-current]:text("Today")'); await p.waitForSelector('h1:text("Day")'); }, count = (p, t) => p.getByRole('button', { name: t, exact: true }).count();
  const skipTo = async (p, n) => { while (!(await p.locator('.play header').textContent()).startsWith(n + ' of')) await tap(p, 'Next'); };
  const progress = s => ({ current: s.current, done: s.done, log: s.log.map(({ day, slot, date }) => ({ day, slot, date })), off: s.off });

  { // saved progress of the previous version
    const p = await open({ time: '2026-12-16T07:00:00', saved: OLD }); await p.waitForSelector('text=Day 6 of 90'); await p.click('text=More'); await p.waitForSelector('text=Music: on');
    await tap(p, 'Vibration: on'); assert.deepEqual(await state(p), { ...OLD, vibrate: false, music: true, vol: 2, track: 1, voice: 'full', orbit: false, intro: true, clips: true }); await tap(p, 'Vibration: off');
    await p.reload(); assert.deepEqual(progress(await state(p)), progress(OLD)); ok('progress saved by the previous version is kept, music settings get their defaults');

    // undo inside a workout
    await p.click('text=Today'); await tap(p, 'Open morning'); await tap(p, 'Start'); await p.waitForSelector('.play'); assert.equal(await count(p, 'Undo'), 0); await skipTo(p, 4); assert.equal(await count(p, 'Undo'), 0, 'no undo after Next');
    await tap(p, 'Start now'); await p.clock.runFor(7300); const name = await p.locator('h1').textContent(), rep = await p.locator('#count').textContent(); assert.equal(rep, '3');
    await tap(p, 'Done'); assert.deepEqual((await state(p)).active.did, [3]); await p.waitForSelector('text=5 of'); await tap(p, 'Undo'); await p.waitForSelector('text=4 of');
    assert.equal(await p.locator('h1').textContent(), name); assert.equal(await p.locator('#count').textContent(), rep); assert.equal(await count(p, 'Done'), 1); assert.deepEqual((await state(p)).active, { day: 6, slot: 'am', step: 3, did: [] }); assert.equal(await count(p, 'Undo'), 0);
    await p.clock.runFor(3600); assert.notEqual(await p.locator('#count').textContent(), rep); ok('undo after "Done" goes back into the exercise at the same repetition');
    await tap(p, 'Done'); await tap(p, 'Pause'); await tap(p, 'Undo'); await p.waitForSelector('text=4 of'); assert.equal(await count(p, 'Pause'), 1); await p.clock.runFor(1000); assert(!(await p.locator('#cue').textContent()).includes('Paused'));
    await tap(p, 'Done'); await tap(p, 'Start now'); assert.equal(await count(p, 'Undo'), 0); ok('undo while paused; the button is gone once the next exercise starts');
    // last exercise
    const before = progress(await state(p)); let last = 0; while (await p.locator('.play').count()) { if (await count(p, 'Start now')) await tap(p, 'Start now'); last++; await tap(p, 'Done'); }
    await p.waitForSelector('text=Well done'); let s = await state(p); assert.equal(s.log.length, OLD.log.length + 1); assert(s.done['6-am']);
    await tap(p, 'Undo'); await p.waitForSelector('.play'); s = await state(p); assert.deepEqual(progress(s), before); assert.equal(s.active.did.includes(s.active.step), false); assert.equal(await count(p, 'Done'), 1);
    await tap(p, 'Done'); await p.waitForSelector('text=Well done'); s = await state(p); assert.equal(s.log.filter(e => e.day === 6).length, 1); assert.equal(Object.keys(s.done).length, 11); ok('undo of the last exercise on "Well done", then done again: counted once');
    // whole session, on Today
    await back(p); assert.equal(await count(p, 'Not done? Undo'), 1); await tap(p, 'Not done? Undo'); await tap(p, 'Keep it'); assert((await state(p)).done['6-am']);
    await tap(p, 'Not done? Undo'); await tap(p, 'Yes, undo it'); assert.deepEqual(progress(await state(p)), progress(OLD)); assert.equal(await count(p, 'Not done? Undo'), 0); assert.equal(await count(p, 'Open morning'), 1);
    await p.click('#nav >> text=Calendar'); assert.equal(await p.locator('.cal .cell.today').getAttribute('aria-label'), '16, today, nothing marked'); ok('undo of a session on Today: check mark, log and calendar mark are gone');
    // a whole day finished: the plan had moved on
    await p.click('#nav >> text=Today'); for (const t of ['morning', 'evening']) { await tap(p, 'Open ' + t); await tap(p, 'Start'); await p.waitForSelector('.play'); while (await p.locator('.play').count()) { if (await count(p, 'Start now')) await tap(p, 'Start now'); await tap(p, 'Done'); } await back(p); }
    await p.waitForSelector('text=Day 6 is done. Rest now.'); assert.equal((await state(p)).current, 7); await tap(p, 'Not done? Undo'); await p.waitForSelector('text=day 6, evening'); await tap(p, 'Yes, undo it'); await p.waitForSelector('text=Day 6 of 90'); s = await state(p);
    assert(s.current === 6 && s.done['6-am'] && !s.done['6-pm'] && s.log.length === 11); await p.click('#nav >> text=Calendar'); assert.equal(await p.locator('.cal .cell.today').getAttribute('aria-label'), '16, today, trained, 1 workout'); ok('undo of the session that finished the day sets the plan back to that day');
    // day page, session saved by the previous version
    await p.evaluate(() => { location.hash = '#day-5'; }); await p.waitForSelector('h1:text("Day 5")'); await p.getByRole('button', { name: 'Not done? Undo' }).nth(1).click(); await tap(p, 'Yes, undo it'); s = await state(p); assert(!s.done['5-pm'] && s.done['5-am'] && s.current === 5 && !s.log.some(e => e.day === 5 && e.slot === 'pm'));
    await p.evaluate(() => { location.hash = '#day-2'; }); await p.waitForSelector('h1:text("Day 2")'); await tap(p, 'Not done? Undo'); await tap(p, 'Yes, undo it'); s = await state(p); assert(!s.done['2-am'] && s.current === 5); ok('undo on the day page: the day before sets the plan back, a much older day does not move it');
    await p.context().close();
  }
  { // moved on with a half day, then finished the old half: undo must not move the plan
    const x = JSON.parse(JSON.stringify(OLD)); delete x.done['5-pm']; x.log = x.log.filter(e => !(e.day === 5 && e.slot === 'pm')); const p = await open({ time: '2026-12-16T07:00:00', saved: x });
    await p.evaluate(() => { location.hash = '#day-5-pm'; }); await tap(p, 'Start'); await p.waitForSelector('.play'); while (await p.locator('.play').count()) { if (await count(p, 'Start now')) await tap(p, 'Start now'); await tap(p, 'Done'); } await back(p);
    await tap(p, 'Not done? Undo'); await tap(p, 'Yes, undo it'); assert.deepEqual(progress(await state(p)), progress(x)); ok('undo of a late session for an earlier day leaves the current day alone'); await p.context().close();
  }
  { // the figure follows the tempo
    const p = await open({ time: '2026-12-16T07:00:00', saved: { ...OLD, current: 1, done: {}, log: [] } }); await tap(p, 'Open morning'); await tap(p, 'Start'); await p.waitForSelector('.play'); await skipTo(p, 4); await tap(p, 'Start now');
    const look = () => p.evaluate(() => { return { top: MOTION.last.main.p * 100, label: document.querySelector('.step b').textContent, cue: document.querySelector('#cue').firstChild.textContent, rep: +document.querySelector('#count').textContent }; });
    const rows = []; for (let i = 0; i < 90; i++) { await p.clock.runFor(100); rows.push(await look()); }
    const lows = rows.filter((r, i) => i && rows[i - 1].label === 'Down' && r.label === 'Up'), highs = rows.filter((r, i) => i && rows[i - 1].label === 'Up' && r.label === 'Down'), max = Math.max(...rows.map(r => r.top)), min = Math.min(...rows.map(r => r.top));
    assert(max - min > 90, 'moves'); assert(lows.length === 3 && highs.length >= 2, lows.length + ' ' + highs.length); assert(lows.every(r => r.top > max - 4), 'lowest when "Up" begins'); assert(highs.every(r => r.top < min + 4), 'highest when a new rep begins');
    assert(rows.filter((r, i) => r.cue.startsWith(r.label)).length > 84, 'label and big counter agree'); ok('push-up: lowest at the end of "Down", highest at each new repetition', `${lows.length} reps in 9 s, tempo 2-0-1`);
    await p.clock.runFor(900); await tap(p, 'Pause'); await p.clock.runFor(60); const shape = () => p.evaluate(() => [MOTION.drawn.main, MOTION.last.main.p].join()), a = await shape(); await p.clock.runFor(4000); assert.equal(await shape(), a); await tap(p, 'Resume'); await p.clock.runFor(500); assert.notEqual(await shape(), a); ok('the figure stops on Pause and goes on with Resume');
    await tap(p, 'How to, or easier'); const sheet = () => p.evaluate(() => MOTION.drawn.sheet), x = await sheet(); await p.clock.runFor(1500); assert.notEqual(await sheet(), x); await tap(p, 'Close'); const y = await sheet(); await p.clock.runFor(1500); assert.equal(await sheet(), y); ok('the how-to sheet loops while open and rests when closed');
    await p.evaluate(() => { location.hash = '#today'; }); await p.waitForSelector('h1:text("Day")'); await p.clock.runFor(200); const frames = await p.evaluate(() => { const was = window.requestAnimationFrame; window.N = 0; window.requestAnimationFrame = f => { window.N++; return was(f); }; }) || (await p.clock.runFor(1000), await p.evaluate(() => window.N)); assert.equal(frames, 0); ok('nothing is drawn any more after leaving the workout (battery)');
    await p.evaluate(() => { location.hash = '#day-1-am'; }); await p.waitForSelector('.thumb'); const th = () => p.locator('.list').innerHTML(), t0 = await th(); await p.clock.runFor(2000); assert.equal(await th(), t0); ok('small list pictures stay still');
    const n = await p.evaluate(async () => { // every exercise, both sides and all parts, on the page itself
      const ids = Object.keys(EXERCISES).concat(Object.keys(EXERCISES).filter(k => typeof EXERCISES[k].easier === 'object').map(k => k + '#easy')), box = document.createElement('div'); document.body.append(box);
      box.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:300px;display:flex;flex-direction:column'; box.className = 'draw';
      for (const id of ids) { MOTION.mount(box, id); if (MOTION.last.main.id !== id) throw new Error(id + ' not drawn'); for (const p of [0, 0.3, 0.7, 1]) for (const side of [0, 1]) { const T = POSES.pose(id, p, { side }); if (/NaN|null|Infinity/.test(JSON.stringify(BODY_CORE.R.names.map(k => T[k])))) throw new Error(id + ' broken pose'); } } box.remove(); return ids.length; });
    ok(`all ${n} exercise screens are drawn and every pose is whole`); await p.context().close();
  }
  { // two sides, and "reduce motion"
    const p = await open({ time: '2026-12-16T07:00:00', saved: { ...OLD, current: 29, done: {}, log: [], gapOk: '' }, calm: true }); await tap(p, 'Open morning'); await tap(p, 'Start'); await p.waitForSelector('.play'); await skipTo(p, 4); await tap(p, 'Start now'); const seen = new Set(); for (let i = 0; i < 60; i++) { await p.clock.runFor(100); seen.add(await p.evaluate(() => MOTION.last.main.p)); } assert.equal(seen.size, 2); ok('reduced motion: only two still pictures, changed with the step'); await p.context().close();
    const sides = await (async () => { const q = await open(); const r = await q.evaluate(() => { const st = PROGRAM.buildSession(37, 'am').steps.find(s => PROGRAM.look(s.id).sides === 2), one = (st.work - 5) / 2; return [0.5, one + 0.2, one + 3, one + 5.5].map(t => { const s = MOTION.work(st, t); return [s.side, s.label]; }); }); await q.context().close(); return r; })(); assert.deepEqual(sides.map(x => x[0]), [0, 0, 1, 1]); assert.equal(sides[1][1], 'Change side'); ok('exercises with two sides change the side during the 5-second switch');
  }
  { // no WebGL on the phone: the 2D man, the same movement; a phone too slow for 3D: cheaper 3D, then 2D
    const p = await open({ time: '2026-12-16T07:00:00', saved: { ...OLD, current: 1, done: {}, log: [] }, noGL: 1 }); await tap(p, 'Open morning'); await tap(p, 'Start'); await p.waitForSelector('.play'); await skipTo(p, 4); await tap(p, 'Start now'); await p.clock.runFor(1500);
    let s = await p.evaluate(() => MOTION.last.main); assert(s.flat && s.id === 'pushup' && s.p > 0.3, JSON.stringify(s)); ok('no WebGL: the 2D man shows the same movement'); await p.context().close();
    const q = await open({ time: '2026-12-16T07:00:00', saved: { ...OLD, current: 1, done: {}, log: [] } }); await q.evaluate(() => localStorage.removeItem('floor90-figure')); await tap(q, 'Open morning'); await tap(q, 'Start'); await q.waitForSelector('.play'); await skipTo(q, 4); await tap(q, 'Start now');
    await q.clock.runFor(800); const first = await q.evaluate(() => MOTION.mode); await q.evaluate(() => { const was = MAN.create; MAN.create = (c, k) => { const r = was(c, k); if (r) { const d = r.draw; r.draw = T => { window.EXTRA = (window.EXTRA || 0) + 30; return d(T); }; } return r; }; const now = performance.now.bind(performance); performance.now = () => now() + (window.EXTRA || 0); window.FIGURE_FIXED = false; MOTION.setMode(''); }); // each picture takes 30 ms, as on a slow phone
    const seen = []; for (let i = 0; i < 40 && (await q.evaluate(() => MOTION.mode)) !== '2d'; i++) { await q.clock.runFor(250); seen.push(await q.evaluate(() => MOTION.mode)); }
    assert.equal(await q.evaluate(() => MOTION.mode), '2d'); assert(seen.includes('low'), seen.join()); s = await q.evaluate(() => MOTION.last.main); assert(s.flat); assert.equal(await q.evaluate(() => localStorage.getItem('floor90-figure')), '2d');
    ok('too slow (30 ms a picture): first the cheaper 3D, then the 2D man, remembered', 'started as "' + (first || '3D') + '"'); await q.context().close();
  }
  await browser.close(); server.close(); assert.deepEqual(problems, []); assert.deepEqual(foreign, []); ok('no console errors, no requests to any other address');
})().catch(e => { console.error('FAIL ', e.message, e.stack.split('\n').filter(l => l.includes('features-test')).slice(0, 2).join('\n'), '\nconsole:', problems, foreign); process.exit(1); });
