// Run: node tests/features-test.js   Undo, the animated figure and the music, in real Chrome.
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
    const c = await browser.newContext({ viewport: { width: o.w || 360, height: o.h || 740 }, isMobile: true, hasTouch: true, reducedMotion: o.calm ? 'reduce' : 'no-preference' }); await c.addInitScript(() => Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true })); // no real voice from this computer; see voice-test.js
    const p = await c.newPage();
    p.on('console', m => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); }); p.on('pageerror', e => problems.push(e.message)); p.on('request', q => { if (!q.url().startsWith(url) && !/^(blob|data):/.test(q.url())) foreign.push(q.url()); });
    if (o.time) await p.clock.install({ time: new Date(o.time) }); await p.goto(url);
    if (o.saved) { await p.evaluate(([k, x]) => localStorage.setItem(k, JSON.stringify(x)), [KEY, o.saved]); await p.reload(); } return p;
  };
  const state = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY), tap = (p, t) => p.getByRole('button', { name: t, exact: true }).first().click(), back = async p => { await tap(p, 'Back to Today'); await p.waitForSelector('#nav a[aria-current]:text("Today")'); await p.waitForSelector('h1:text("Day")'); }, count = (p, t) => p.getByRole('button', { name: t, exact: true }).count();
  const skipTo = async (p, n) => { while (!(await p.locator('.play header').textContent()).startsWith(n + ' of')) await tap(p, 'Next'); };
  const progress = s => ({ current: s.current, done: s.done, log: s.log.map(({ day, slot, date }) => ({ day, slot, date })), off: s.off });

  { // saved progress of the previous version
    const p = await open({ time: '2026-12-16T07:00:00', saved: OLD }); await p.waitForSelector('text=Day 6 of 90'); await p.click('text=More'); await p.waitForSelector('text=Music: on');
    await tap(p, 'Vibration: on'); assert.deepEqual(await state(p), { ...OLD, vibrate: false, music: true, vol: 2, track: 1, voice: true }); await tap(p, 'Vibration: off');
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
    const look = () => p.evaluate(() => { const r = document.querySelector('.stage svg').getBoundingClientRect(), tops = [...document.querySelectorAll('.stage svg path:not(.floor)')].map(x => x.getBoundingClientRect().top); return { top: Math.min(...tops) - r.top, label: document.querySelector('.step b').textContent, cue: document.querySelector('#cue').firstChild.textContent, rep: +document.querySelector('#count').textContent }; });
    const rows = []; for (let i = 0; i < 90; i++) { await p.clock.runFor(100); rows.push(await look()); }
    const lows = rows.filter((r, i) => i && rows[i - 1].label === 'Down' && r.label === 'Up'), highs = rows.filter((r, i) => i && rows[i - 1].label === 'Up' && r.label === 'Down'), max = Math.max(...rows.map(r => r.top)), min = Math.min(...rows.map(r => r.top));
    assert(max - min > 25, 'moves'); assert(lows.length === 3 && highs.length >= 2, lows.length + ' ' + highs.length); assert(lows.every(r => r.top > max - 4), 'lowest when "Up" begins'); assert(highs.every(r => r.top < min + 4), 'highest when a new rep begins');
    assert(rows.filter((r, i) => r.cue.startsWith(r.label)).length > 84, 'label and big counter agree'); ok('push-up: lowest at the end of "Down", highest at each new repetition', `${lows.length} reps in 9 s, tempo 2-0-1`);
    await p.clock.runFor(900); await tap(p, 'Pause'); await p.clock.runFor(60); const shape = () => p.locator('.stage').innerHTML(), a = await shape(); await p.clock.runFor(4000); assert.equal(await shape(), a); await tap(p, 'Resume'); await p.clock.runFor(500); assert.notEqual(await shape(), a); ok('the figure stops on Pause and goes on with Resume');
    await tap(p, 'How to, or easier'); const sheet = () => p.locator('#sheet .stage').innerHTML(), x = await sheet(); await p.clock.runFor(1500); assert.notEqual(await sheet(), x); await tap(p, 'Close'); const y = await sheet(); await p.clock.runFor(1500); assert.equal(await sheet(), y); ok('the how-to sheet loops while open and rests when closed');
    await p.evaluate(() => { location.hash = '#today'; }); await p.waitForSelector('h1:text("Day")'); await p.clock.runFor(200); const frames = await p.evaluate(() => { const was = window.requestAnimationFrame; window.N = 0; window.requestAnimationFrame = f => { window.N++; return was(f); }; }) || (await p.clock.runFor(1000), await p.evaluate(() => window.N)); assert.equal(frames, 0); ok('nothing is drawn any more after leaving the workout (battery)');
    await p.evaluate(() => { location.hash = '#day-1-am'; }); await p.waitForSelector('.thumb'); const th = () => p.locator('.list').innerHTML(), t0 = await th(); await p.clock.runFor(2000); assert.equal(await th(), t0); ok('small list pictures stay still');
    const n = await p.evaluate(async () => { // every exercise, both sides and all parts, on the page itself
      const ids = Object.keys(EXERCISES).concat(Object.keys(EXERCISES).filter(k => typeof EXERCISES[k].easier === 'object').map(k => k + '#easy')), box = document.createElement('div'); document.body.append(box);
      for (const id of ids) { MOTION.mount(box, id); const svg = box.querySelector('.stage svg'); for (const p of [0, 0.3, 0.7, 1]) for (const side of [0, 1]) for (const rep of [0, 1]) { FIGURES.paintInto(svg, id, { p, side, rep }); if (/NaN|undefined|Infinity/.test(svg.outerHTML)) throw new Error(id + ' broken drawing'); } } box.remove(); return ids.length; });
    ok(`all ${n} exercise screens animate without a broken path`); await p.context().close();
  }
  { // two sides, and "reduce motion"
    const p = await open({ time: '2026-12-16T07:00:00', saved: { ...OLD, current: 29, done: {}, log: [], gapOk: '' }, calm: true }); await tap(p, 'Open morning'); await tap(p, 'Start'); await p.waitForSelector('.play'); await skipTo(p, 4); await tap(p, 'Start now'); const seen = new Set(); for (let i = 0; i < 60; i++) { await p.clock.runFor(100); seen.add(await p.locator('.stage').innerHTML()); } assert.equal(seen.size, 2); ok('reduced motion: only two still pictures, changed with the step'); await p.context().close();
    const sides = await (async () => { const q = await open(); const r = await q.evaluate(() => { const st = PROGRAM.buildSession(37, 'am').steps.find(s => PROGRAM.look(s.id).sides === 2), one = (st.work - 5) / 2; return [0.5, one + 0.2, one + 3, one + 5.5].map(t => { const s = MOTION.work(st, t); return [s.side, s.label]; }); }); await q.context().close(); return r; })(); assert.deepEqual(sides.map(x => x[0]), [0, 0, 1, 1]); assert.equal(sides[1][1], 'Change side'); ok('exercises with two sides change the side during the 5-second switch');
  }
  { // music, on the real clock
    const p = await open({ w: 390, h: 844, saved: { ...OLD, gapOk: '2026-12-15' } }), m = () => p.evaluate(() => MUSIC.state()), wait = ms => p.waitForTimeout(ms); assert.equal((await m()).playing, false);
    await tap(p, 'Open morning'); await tap(p, 'Start'); await p.waitForSelector('.play'); await p.waitForFunction(() => MUSIC.state().playing); await wait(900); let s = await m(); assert(s.loop && s.track === 1 && s.level > 0.2 && s.context === 'running', JSON.stringify(s)); ok('music starts with the workout', JSON.stringify(s.ends));
    const d0 = s.dips; await tap(p, 'Start now'); await wait(150); s = await m(); assert(s.dips > d0 && s.duck < 0.55, 'duck ' + s.duck); const dipped = s.duck; await wait(1400); assert((await m()).duck > 0.8); ok('music gets quieter under a beep and comes back', `to ${Math.round(dipped * 100)}%`);
    await tap(p, 'Pause'); await wait(400); const at = (await m()).at; assert.equal((await m()).playing, false); assert((await m()).level < 0.02); await wait(600); assert.equal((await m()).at, at); await tap(p, 'Resume'); await wait(300); s = await m(); assert(s.playing && s.at >= at && s.at < at + 1); ok('Pause stops the music, Resume goes on at the same place');
    await p.getByRole('button', { name: 'Music on' }).click(); await wait(200); assert.equal((await m()).playing, false); assert.equal((await state(p)).music, false); await tap(p, 'Pause'); await p.getByRole('button', { name: 'Music off' }).click(); await wait(200); assert.equal((await m()).playing, false, 'stays silent while paused'); await tap(p, 'Resume'); await wait(200); assert((await m()).playing); ok('the music button works, also while paused');
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(300); assert.equal((await m()).playing, false); assert.equal(await count(p, 'Resume'), 1); await p.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); }); await wait(200); assert.equal((await m()).playing, false); ok('the app in the background is silent and stays paused');
    await tap(p, 'Stop'); await tap(p, 'Stop for now'); await p.click('text=More'); await tap(p, 'Loud'); await tap(p, 'Track 2'); await tap(p, 'Music: on'); s = await state(p); assert(s.music === false && s.vol === 3 && s.track === 2); await p.reload(); await p.waitForSelector('text=Music: off'); assert.equal(await p.getByRole('button', { name: 'Track 2' }).getAttribute('aria-pressed'), 'true');
    await p.click('text=Today'); await tap(p, 'Continue where I stopped'); await wait(500); assert.equal((await m()).playing, false, 'off stays off'); await p.getByRole('button', { name: 'Music off' }).click(); await p.waitForFunction(() => MUSIC.state().playing); await wait(900); s = await m(); assert(s.track === 2 && s.level > 0.4); ok('music off, volume and track are remembered after a restart');
    while (await p.locator('.play').count()) { if (await count(p, 'Start now')) await tap(p, 'Start now'); await tap(p, 'Done'); } await wait(1000); assert.equal((await m()).playing, false); ok('music stops at the end of the workout');
    await p.evaluate(() => document.querySelector('[data-x=undo]').click()); await wait(700); assert((await m()).playing); await tap(p, 'Stop'); await tap(p, 'Stop for now'); await wait(1000); assert.equal((await m()).playing, false);
    const join = await p.evaluate(async () => { const out = []; for (const [n, end] of [[1, 96.5], [2, 100.5]]) { const ac = new OfflineAudioContext(2, 48000, 48000), b = await ac.decodeAudioData(await (await fetch(`music/track-${n}.m4a`)).arrayBuffer()), c = b.getChannelData(0), r = b.sampleRate; let diff = 0, all = 0; for (let i = -2000; i < 2000; i++) { const x = c[Math.round(0.5 * r) + i], y = c[Math.round(end * r) + i]; diff += (x - y) ** 2; all += x * x; } out.push(Math.sqrt(diff / all)); } return out; });
    assert(join.every(x => x < 0.25), 'loop join ' + join); ok('the end of each track runs on into its start', 'difference ' + join.map(x => (100 * x).toFixed(1) + '%').join(', ')); await p.context().close();
  }
  await browser.close(); server.close(); assert.deepEqual(problems, []); assert.deepEqual(foreign, []); ok('no console errors, no requests to any other address');
})().catch(e => { console.error('FAIL ', e.message, e.stack.split('\n').filter(l => l.includes('features-test')).slice(0, 2).join('\n'), '\nconsole:', problems, foreign); process.exit(1); });
