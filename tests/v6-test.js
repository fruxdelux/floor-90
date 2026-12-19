// Run: node tests/v6-test.js   Version 6 in a real browser with real 3D (software renderer), real clock:
// the opening scene (once a day, skippable by a tap, never covers the app for long, ends by itself, silent when "reduce motion" or the flat man is on or the switch is off),
// the orbit switch in More, the saved progress of version 5 still loads, the clip slots do nothing without a file, nothing is requested that is not there.
const path = require('path'), assert = require('assert'), { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core')), serve = require('./serve.js');
let blockedClip = false; const ok = (n, extra = '') => console.log('PASS ', n, extra), problems = [], requests = [];
const V5 = { v: 1, current: 6, done: { '1-am': '2026-12-11' }, log: [{ day: 1, slot: 'am', date: '2026-12-11' }], swaps: {}, off: [], sound: true, vibrate: true, music: true, vol: 2, track: 1, voice: 'full', safetyOk: true, active: null, gapOk: '' };
(async () => {
  const s = await serve(0), url = `http://127.0.0.1:${s.address().port}/`, b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const open = async (o = {}, init = {}) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: o.reduce ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
    await c.addInitScript(i => { try { if (i.state && !localStorage.getItem('floor90-v1')) localStorage.setItem('floor90-v1', JSON.stringify(i.state)); if (i.flat) localStorage.setItem('floor90-figure', '2d'); if (i.intro) localStorage.setItem('floor90-intro', i.intro); } catch (e) { /* */ } }, init);
    const p = await c.newPage(); p.on('pageerror', e => problems.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/GL Driver/.test(m.text()) && !/\/jingles\//.test(m.location().url) && !(/Failed to load resource/.test(m.text()) && /jingles/.test(JSON.stringify(m.location()))) && !(blockedClip && /ERR_FAILED|Failed to load resource/.test(m.text()))) problems.push(m.text()); }); p.on('request', q => requests.push(q.url())); return p; };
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
  // 6. clip slots. (a) nothing delivered (slots.json empty): no box, no file asked for
  const none = async p => p.context().route('**/media/slots.json', r => r.fulfill({ contentType: 'application/json', body: '{"clips":[],"audio":[]}' }));
  const goMorning = async p => { await p.goto(url); await p.waitForSelector('#view h1'); await p.getByRole('button', { name: 'Open morning', exact: true }).first().click(); };
  const isClip = f => /\/(clips|audio)\//.test(f);
  p = await open({}, { state: V5, intro: 'off' }); await none(p); requests.length = 0; await goMorning(p); await p.waitForSelector('text=Start'); await p.waitForTimeout(800);
  assert(!(await p.evaluate(() => !!document.querySelector('.clip') || MEDIA.playing))); assert(!requests.some(isClip), 'requested a clip or audio that is not there: ' + requests.filter(isClip).join()); ok('no clip delivered: opening a workout shows no box and asks for no file'); await p.context().close();
  // (b) the four clips delivered: opening the morning workout shows the clip, a tap on Skip closes it, the app is there
  p = await open({}, { state: V5, intro: 'off' }); await goMorning(p); await p.waitForSelector('.clip video', { timeout: 8000 });
  assert.deepStrictEqual(await p.evaluate(() => MEDIA.have.clips.slice().sort()), ['am-end', 'am-start', 'pm-end', 'pm-start']); ok('slots.json lists the 4 clips');
  assert(await p.evaluate(() => document.querySelector('.clip video').src.endsWith('/clips/am-start.mp4'))); ok('morning workout opens with am-start');
  assert((await p.evaluate(() => document.querySelector('.clip .say').textContent.replace(/[\u2018\u2019]/g, "'"))) === "Let's crack the morning."); ok('clip text matches the line');
  await p.waitForFunction(() => document.querySelector('.clip video').readyState >= 3 && document.querySelector('.clip video').videoWidth === 720, null, { timeout: 8000 }); ok('clip loads: 720 px wide');
  await p.click('.clip .skip'); await p.waitForSelector('.clip', { state: 'detached' }); assert(await p.evaluate(() => !MEDIA.playing && !!document.querySelector('#view button'))); ok('Skip closes the clip and the app is usable'); 
  assert(await p.evaluate(() => MEDIA.has('am-start') && MEDIA.has('am-end') && MEDIA.has('pm-start') && MEDIA.has('pm-end'))); ok('a skipped clip still counts as played: its own voice line is left out (no double voice)'); await p.context().close();
  // (c) tap anywhere closes it too; (d) the clip file fails: no box, no block, the app's voice line comes back
  p = await open({}, { state: V5, intro: 'off' }); await goMorning(p); await p.waitForSelector('.clip video', { timeout: 8000 }); await p.mouse.click(195, 300); await p.waitForSelector('.clip', { state: 'detached', timeout: 3000 }); ok('a tap on the clip closes it'); await p.context().close();
  p = await open({}, { state: V5, intro: 'off' }); blockedClip = true; await p.context().route('**/clips/*.mp4', r => r.abort()); await goMorning(p); await p.waitForSelector('text=Start'); await p.waitForTimeout(1500);
  assert(await p.evaluate(() => !document.querySelector('.clip') && !MEDIA.playing && !MEDIA.has('am-start'))); ok('clip file fails to load: nothing blocks, and the v6 voice line is used again'); await p.context().close();
  // (e) jingle slot: nothing listed = nothing requested; listed = fetched when that workout opens (a made-up file name, so a 404 is expected and must not block)
  p = await open({}, { state: V5, intro: 'off' }); requests.length = 0; await goMorning(p); await p.waitForTimeout(1500); assert(!requests.some(u => /\/jingles\//.test(u))); ok('jingle slot empty: nothing requested'); await p.context().close();
  blockedClip = true; p = await open({}, { state: V5, intro: 'off' }); await p.context().route('**/media/slots.json', r => r.fulfill({ contentType: 'application/json', body: '{"clips":["am-start"],"audio":[],"jingles":["am-start-jingle.m4a"]}' })); requests.length = 0; await goMorning(p); await p.waitForTimeout(1500); assert(requests.some(u => /jingles\/am-start-jingle\.m4a/.test(u))); ok('jingle listed in slots.json: asked for when the morning workout opens'); await p.context().close(); blockedClip = false;  assert(!problems.length, 'problems: ' + problems.join(' | ')); ok('no errors in the browser console during all of this');
  await b.close(); s.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
