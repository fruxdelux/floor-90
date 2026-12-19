// Run: node tests/v6-test.js   Version 6 in a real browser with real 3D (software renderer), real clock:
// the opening scene (once a day, skippable by a tap, never covers the app for long, ends by itself, silent when "reduce motion" or the flat man is on or the switch is off),
// the orbit switch in More, the saved progress of version 5 still loads, the clip slots do nothing without a file, nothing is requested that is not there.
const path = require('path'), assert = require('assert'), { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core')), serve = require('./serve.js');
const ok = (n, extra = '') => console.log('PASS ', n, extra), problems = [], requests = [];
const V5 = { v: 1, current: 6, done: { '1-am': '2026-12-11' }, log: [{ day: 1, slot: 'am', date: '2026-12-11' }], swaps: {}, off: [], sound: true, vibrate: true, music: true, vol: 2, track: 1, voice: 'full', safetyOk: true, active: null, gapOk: '' };
(async () => {
  const s = await serve(0), url = `http://127.0.0.1:${s.address().port}/`, b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const open = async (o = {}, init = {}) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: o.reduce ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
    await c.addInitScript(i => { try { if (i.state && !localStorage.getItem('floor90-v1')) localStorage.setItem('floor90-v1', JSON.stringify(i.state)); if (i.flat) localStorage.setItem('floor90-figure', '2d'); if (i.intro) localStorage.setItem('floor90-intro', i.intro); } catch (e) { /* */ } }, init);
    const p = await c.newPage(); p.on('pageerror', e => problems.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/GL Driver/.test(m.text())) problems.push(m.text()); }); p.on('request', q => requests.push(q.url())); return p; };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  // 1. first open of the day: the scene plays, a tap skips it, the app is right there
  let p = await open({}, { state: V5 }); await p.goto(url); await p.waitForSelector('.intro canvas', { timeout: 15000 }); assert(await p.evaluate(() => !!document.querySelector('#view h1')), 'the app is drawn underneath');
  assert(await p.evaluate(() => INTRO.playing)); ok('opening scene plays on the first open of the day, over an already drawn app');
  await p.waitForTimeout(600); await p.touchscreen.tap(195, 400); await p.waitForSelector('.intro', { state: 'detached', timeout: 3000 }); ok('one tap skips it');
  assert.equal(await p.evaluate(() => localStorage.getItem('floor90-intro')), today()); await p.getByRole('button', { name: 'Open morning', exact: true }).first().click(); await p.waitForSelector('text=Start'); ok('the app answers at once after the skip');
  await p.reload(); await p.waitForSelector('#view h1'); await p.waitForTimeout(2500); assert(!(await p.evaluate(() => !!document.querySelector('.intro') || INTRO.playing))); ok('not again on the same day');
  // 2. it ends by itself (or leaves quietly when the computer is too slow for it), and never stays
  await p.evaluate(() => INTRO.start({ force: true })); await p.waitForSelector('.intro', { timeout: 8000 }); await p.waitForSelector('.intro', { state: 'detached', timeout: 15000 }); ok('left alone it ends by itself (about 5 s, sooner on a phone that is too slow)');
  // 3. Escape skips; the button is there and big enough
  await p.evaluate(() => INTRO.start({ force: true })); await p.waitForSelector('.intro .skip'); const box = await p.locator('.intro .skip').boundingBox(); assert(box.height >= 44 && box.width >= 44, 'skip button size ' + JSON.stringify(box)); await p.keyboard.press('Escape'); await p.waitForSelector('.intro', { state: 'detached', timeout: 3000 }); ok('Escape skips; the Skip button is at least 44 px');
  // 4. the switches
  await p.goto(url + '#more'); await p.reload(); await p.waitForSelector('text=Camera round him'); assert(await p.evaluate(() => MOTION.orbit)); await p.getByRole('button', { name: /Camera round him/ }).click(); assert(!(await p.evaluate(() => MOTION.orbit))); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('floor90-v1')).orbit), false);
  await p.reload(); await p.waitForSelector('text=Camera round him: fixed'); assert(!(await p.evaluate(() => MOTION.orbit))); ok('camera switch: off is kept after a reload');
  await p.getByRole('button', { name: /Opening scene/ }).click(); await p.evaluate(() => localStorage.setItem('floor90-intro', '')); await p.reload(); await p.waitForTimeout(2500); assert(!(await p.evaluate(() => INTRO.playing))); ok('opening scene switch: off means it does not play');
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('floor90-v1'))); assert.equal(st.current, 6); assert.deepEqual(st.done, V5.done); assert.deepEqual(st.log, V5.log); ok('saved progress of version 5 is untouched by all of this', `day ${st.current}, ${Object.keys(st.done).length} session`);
  await p.context().close();
  // 5. no intro: reduce motion, the flat man
  p = await open({ reduce: true }, { state: V5 }); await p.goto(url); await p.waitForSelector('#view h1'); await p.waitForTimeout(2500); assert(!(await p.evaluate(() => INTRO.playing || !!document.querySelector('.intro')))); ok('"reduce motion": no opening scene'); assert.equal(await p.evaluate(() => MOTION.orbit && matchMedia('(prefers-reduced-motion: reduce)').matches), true); await p.context().close();
  p = await open({}, { state: V5, flat: true }); await p.goto(url); await p.waitForSelector('#view h1'); await p.waitForTimeout(2500); assert(!(await p.evaluate(() => INTRO.playing || !!document.querySelector('.intro')))); ok('flat man (no 3D on this phone): no opening scene'); await p.context().close();
  // 6. clip slots with nothing delivered: opening a workout and finishing one never ask for a file that is not there
  p = await open({}, { state: V5, intro: 'off' }); await p.goto(url); await p.waitForSelector('#view h1'); await p.getByRole('button', { name: 'Open morning', exact: true }).first().click(); await p.waitForSelector('text=Start'); await p.waitForTimeout(800);
  assert(!(await p.evaluate(() => !!document.querySelector('.clip') || MEDIA.playing))); assert(!requests.some(u => /\/clips\/|\/audio\//.test(u)), 'requested a clip or audio that is not there: ' + requests.filter(u => /\/clips\/|\/audio\//.test(u)).join()); ok('no clip delivered: opening a workout shows no box and asks for no file'); await p.context().close();
  assert(!problems.length, 'problems: ' + problems.join(' | ')); ok('no errors in the browser console during all of this');
  await b.close(); s.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
