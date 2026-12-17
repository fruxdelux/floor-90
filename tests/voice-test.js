// Run: node tests/voice-test.js   The voice, with a pretend speech engine that writes down what it is asked to say and when.
const path = require('path'), assert = require('assert');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core'));
const serve = require('./serve.js'), P = require('../program.js'), KEY = 'floor90-v1', problems = [], foreign = [];
const ok = (n, extra = '') => console.log('PASS ', n, extra);
const BASE = { v: 1, current: 6, done: {}, log: [], swaps: {}, off: [], sound: true, vibrate: true, safetyOk: true, active: null, gapOk: '' };
for (let d = 1; d <= 5; d++) for (const t of ['am', 'pm']) { const date = `2026-12-${10 + d}`; BASE.done[`${d}-${t}`] = date; BASE.log.push({ day: d, slot: t, date }); }
const V2 = { ...BASE, off: ['2026-12-09'] }, V1 = (({ off, ...x }) => x)(BASE), V3 = { ...BASE, log: BASE.log.map(e => ({ ...e, was: e.day })), music: false, vol: 3, track: 2, active: { day: 6, slot: 'am', step: 2, did: [0, 1] } };
// runs in the page before the app
function fake(o) {
  const T = window.T = { said: [], beeps: [], cancels: 0, queued: 0, heard: [] }; let q = [], cur = null;
  const start = AudioContext.prototype.createOscillator; AudioContext.prototype.createOscillator = function () { const x = start.call(this), s = x.start.bind(x); x.start = t => { T.beeps.push({ f: x.frequency.value, t: performance.now() + 1000 * (t - this.currentTime) }); s(t); }; return x; };
  const put = (k, v) => Object.defineProperty(window, k, { value: v, configurable: true });
  if (o.mode === 'missing') { put('speechSynthesis', undefined); put('SpeechSynthesisUtterance', undefined); return; }
  const all = [{ name: 'Google online', lang: 'en-US', localService: false, default: true }, { name: 'Slovene', lang: 'sl-SI', localService: true }, { name: 'India', lang: 'en_IN', localService: true }, { name: 'Phone US', lang: 'en_US', localService: true }];
  let voices = o.late ? [] : o.voices ? all.filter(v => o.voices.includes(v.name)) : all; T.loadVoices = () => { voices = all; };
  put('SpeechSynthesisUtterance', function (text) { this.text = text; this.volume = 1; });
  const next = () => { if (cur || !q.length) return; const u = cur = q.shift(); if (o.mode === 'silent') return;
    setTimeout(() => { if (cur !== u) return; if (o.mode === 'error') { cur = null; u.onerror && u.onerror({ error: 'synthesis-failed' }); return next(); }
      u.on = 1; if (u.volume) T.heard.push(u.text); u.onstart && u.onstart({}); setTimeout(() => { if (cur !== u) return; cur = null; u.onend && u.onend({}); next(); }, 300 + u.text.length * 60); }, o.lag || 100); };
  put('speechSynthesis', { getVoices: () => voices, resume() {}, speak(u) { if (o.mode === 'throws') throw new Error('broken engine'); if (cur || q.length) T.queued++; T.said.push({ text: u.text, t: performance.now(), vol: u.volume, voice: u.voice ? u.voice.name : null, lang: u.lang }); q.push(u); next(); },
    cancel() { T.cancels++; q = []; const u = cur; cur = null; if (u) setTimeout(() => u.onerror && u.onerror({ error: 'interrupted' }), 5); }, get speaking() { return !!cur; } });
}
(async () => {
  const server = await serve(0), url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--disable-gpu', '--mute-audio'] });
  const open = async (saved, o = {}) => {
    const c = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }), p = await c.newPage(); await p.addInitScript(fake, o);
    p.on('console', m => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); }); p.on('pageerror', e => problems.push(e.message)); p.on('request', q => { if (!q.url().startsWith(url) && !/^(blob|data):/.test(q.url())) foreign.push(q.url()); });
    if (!o.real) await p.clock.install({ time: new Date('2026-12-16T07:00:00') }); await p.goto(url); await p.evaluate(([k, x]) => localStorage.setItem(k, JSON.stringify(x)), [KEY, saved]); await p.reload(); return p;
  };
  const tap = (p, t) => p.getByRole('button', { name: t, exact: true }).first().click(), count = (p, t) => p.getByRole('button', { name: t, exact: true }).count(), state = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
  const begin = async p => { await tap(p, 'Open morning'); await tap(p, 'Start'); await p.waitForSelector('.play'); }, run = (p, ms) => p.clock.runFor(ms);
  const said = p => p.evaluate(() => T.said.filter(x => x.vol).map(x => x.text)), clear = p => p.evaluate(() => { T.said = []; T.beeps = []; T.heard = []; }), queued = p => p.evaluate(() => T.queued), talking = p => p.evaluate(() => speechSynthesis.speaking);
  const hidden = (p, on) => p.evaluate(on => { if (on) Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); else delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); }, on);

  for (const [n, x] of [[1, V1], [2, V2], [3, V3]]) { // a save by the app must only add the missing settings
    const p = await open(x); await p.click('text=More'); await p.waitForSelector('text=Voice: on'); await tap(p, 'Vibration: on'); assert.deepEqual(await state(p), { off: [], music: true, vol: 2, track: 1, voice: true, ...x, vibrate: false });
    await tap(p, 'Voice: on'); assert.equal((await state(p)).voice, false); await p.reload(); await p.waitForSelector('text=Voice: off'); ok(`progress saved by version ${n} loads unchanged, voice is on; switching it off is remembered`); await p.context().close();
  }
  { // a whole session on its own
    const p = await open(BASE); await begin(p); const w = await p.evaluate(() => T.said); assert(w.length === 1 && w[0].vol === 0, 'silent warm-up on the Start tap ' + JSON.stringify(w));
    const ses = P.buildSession(6, 'am'), n = ses.steps.length; let s = 0; while (await p.locator('.play').count()) { await run(p, 1000); assert(++s < 700); } await run(p, 3000);
    const r = await p.evaluate(() => T), words = r.said.filter(x => x.vol), want = []; for (let i = 0; i < n; i++) want.push('Go', i < n - 1 ? 'Stop. Rest.' : 'Stop. Well done.'); assert.deepEqual(words.map(x => x.text), want); assert.deepEqual(r.heard, want); assert.equal(r.queued, 0);
    let at = words[0].t - ses.steps[0].prep * 1000, worst = 0, first = at; ses.steps.forEach((st, i) => { // each word close to its planned moment, also after ten minutes
      const gap = words[2 * i + 1].t - words[2 * i].t - st.work * 1000; worst = Math.max(worst, Math.abs(gap)); });
    const after = words.map(x => { const f = x.text === 'Go' ? [990] : x.text === 'Stop. Rest.' ? [520, 390] : [523, 659, 784], b = r.beeps.filter(b => f.includes(b.f) && b.t <= x.t + 50 && b.t > x.t - 1500); assert(b.length, 'beep before ' + x.text); return [x.t - Math.min(...b.map(y => y.t)), x.t - Math.max(...b.map(y => y.t))]; });
    const go = after.filter((_, i) => i % 2 === 0).map(x => Math.round(x[0])); assert(Math.max(...go) < 450 && Math.min(...go) > 200, 'go ' + go); assert(after.every(x => x[1] > 150), JSON.stringify(after)); assert(worst < 600, 'drift ' + worst);
    assert(words.every(x => x.voice === 'Phone US' && x.lang === 'en-US')); ok(`whole session: ${n} times "Go", ${n - 1} times "Stop. Rest.", one "Stop. Well done."`, `"Go" is asked ${Math.min(...go)} to ${Math.max(...go)} ms after the beep starts`); await p.context().close();
  }
  { // taps
    const p = await open(BASE); await begin(p); await clear(p); await tap(p, 'Start now'); await run(p, 600); assert.deepEqual(await said(p), ['Go']); await run(p, 2000); await clear(p);
    await tap(p, 'Done'); await run(p, 700); assert(await talking(p)); await tap(p, 'Undo'); assert.equal(await talking(p), false, 'old phrase is cut at once'); await run(p, 600); assert.deepEqual(await said(p), ['Stop. Rest.', 'Go']); await run(p, 2000); await clear(p);
    await tap(p, 'Done'); await run(p, 50); await tap(p, 'Undo'); await run(p, 2000); assert.deepEqual(await p.evaluate(() => T.heard), ['Go']); ok('Done then Undo: the old phrase is cut, then one "Go"');
    await clear(p); await tap(p, 'Next'); await tap(p, 'Next'); await tap(p, 'Next'); await tap(p, 'Next'); await run(p, 3000); assert.deepEqual(await said(p), []); await tap(p, 'Start now'); await tap(p, 'Done'); await tap(p, 'Start now'); await tap(p, 'Done'); await tap(p, 'Start now'); await run(p, 2500); assert.deepEqual(await said(p), ['Go']); assert.equal(await queued(p), 0); ok('quick tapping says only the last thing, nothing is queued');
    await clear(p); await tap(p, 'Next'); await run(p, 600); assert.deepEqual(await said(p), ['Stop. Rest.']); await tap(p, 'Pause'); assert.equal(await talking(p), false); await run(p, 5000); assert.equal((await said(p)).length, 1); await tap(p, 'Next'); await run(p, 3000); assert.equal((await said(p)).length, 1, 'silent while paused');
    await tap(p, 'Resume'); await clear(p); await tap(p, 'Start now'); await tap(p, 'Pause'); await run(p, 3000); assert.deepEqual(await said(p), []); await tap(p, 'Done'); await run(p, 2000); assert.deepEqual(await said(p), ['Stop. Rest.']); ok('Pause is silent, also for a phrase that was just about to start');
    await clear(p); await tap(p, 'Start now'); await run(p, 450); assert(await talking(p)); await hidden(p, true); assert.equal(await talking(p), false); await run(p, 4000); assert.equal((await said(p)).length, 1); await hidden(p, false); await run(p, 1000); assert.equal((await said(p)).length, 1); await tap(p, 'Resume'); ok('silent in the background and when you come back');
    await clear(p); await tap(p, 'Done'); await run(p, 600); await tap(p, 'Stop'); await tap(p, 'Stop for now'); await p.waitForSelector('text=Continue where I stopped'); assert.equal(await talking(p), false); await run(p, 3000); assert.equal((await said(p)).length, 1);
    await tap(p, 'Continue where I stopped'); await p.waitForSelector('.play'); await tap(p, 'Start now'); await p.evaluate(() => { location.hash = '#today'; }); await p.waitForSelector('#nav a[aria-current]:text("Today")'); await clear(p); await run(p, 3000); assert.deepEqual(await said(p), []); assert.equal(await talking(p), false); ok('silent after Stop and after leaving with the back button');
    await tap(p, 'Forget it'); await begin(p); while (await p.locator('.play').count()) { if (await count(p, 'Start now')) await tap(p, 'Start now'); await clear(p); await tap(p, 'Done'); } await run(p, 900); assert.deepEqual(await said(p), ['Stop. Well done.']); assert(await talking(p)); await tap(p, 'Undo'); assert.equal(await talking(p), false); await run(p, 600); assert.deepEqual(await said(p), ['Stop. Well done.', 'Go']);
    await tap(p, 'Done'); await run(p, 900); await tap(p, 'Back to Today'); await p.waitForSelector('h1:text("Day")'); assert.equal(await talking(p), false); assert.equal(await queued(p), 0); ok('last exercise: "Stop. Well done.", Undo from there says "Go", going to Today cuts it'); await p.context().close();
    const q = await open(BASE); await begin(q); await clear(q); await tap(q, 'Start now'); while (await q.locator('.play').count()) await tap(q, 'Next'); await q.waitForSelector('text=Session ended'); await run(q, 2000); assert.deepEqual(await said(q), []); await tap(q, 'Back to Today'); await q.waitForSelector('h1:text("Day")'); await begin(q); while (!(await q.locator('.play header').textContent()).startsWith('11 of')) await tap(q, 'Next'); await tap(q, 'Start now'); await clear(q); await tap(q, 'Done'); await run(q, 900); assert.deepEqual(await said(q), ['Stop.']); ok('mostly skipped: no "Well done", only "Stop." after the last exercise'); await q.context().close();
  }
  { // settings
    const p = await open({ ...BASE, voice: false }); await begin(p); await tap(p, 'Start now'); await run(p, 1500); await tap(p, 'Done'); await run(p, 2000); let r = await p.evaluate(() => T); assert(r.said.length === 0 && r.beeps.some(b => b.f === 990) && r.beeps.some(b => b.f === 520)); ok('voice off: not a word, beeps as before'); await p.context().close();
    const q = await open({ ...BASE, sound: false }); await begin(q); await tap(q, 'Start now'); await run(q, 150); r = await q.evaluate(() => T); assert(r.beeps.length === 0 && r.said.filter(x => x.vol)[0].text === 'Go'); ok('sound off, voice on: "Go" comes at once'); await q.context().close();
    const t = await open(BASE); await t.click('text=More'); await tap(t, 'Test voice'); await run(t, 500); assert.deepEqual(await said(t), ['Go. Stop. Rest.']); await tap(t, 'Test voice'); await run(t, 8000); assert.equal((await said(t)).length, 2); assert.equal(await queued(t), 0); assert.equal(await t.locator('#sheet[open]').count(), 0); await tap(t, 'Test voice'); await run(t, 400); await t.click('text=Today'); await run(t, 8000); assert.equal(await t.locator('#sheet[open]').count(), 0); ok('the test button speaks, also when tapped twice'); await t.context().close();
  }
  for (const [name, o, want] of [['voices that load late', { late: 1 }, 'Phone US'], ['only an online English voice', { voices: ['Google online', 'Slovene'] }, 'Google online'], ['no English voice in the list', { voices: ['Slovene'] }, null]]) {
    const p = await open(BASE, o); if (o.late) { await p.evaluate(() => T.loadVoices()); } await begin(p); await tap(p, 'Start now'); await run(p, 600); const x = (await p.evaluate(() => T.said)).filter(x => x.vol)[0]; assert(x.text === 'Go' && x.voice === want && x.lang === 'en-US', JSON.stringify(x)); ok(name, '-> ' + (want || 'the phone decides, language set to English')); await p.context().close();
  }
  for (const mode of ['missing', 'throws', 'error', 'silent']) { // the workout must not notice
    const p = await open(BASE, { mode }); await begin(p); await tap(p, 'Start now'); await run(p, 3000); await tap(p, 'Done'); await run(p, 1000); await tap(p, 'Undo'); await tap(p, 'Pause'); await tap(p, 'Resume'); while (await p.locator('.play').count()) { if (await count(p, 'Start now')) await tap(p, 'Start now'); await tap(p, 'Done'); } await p.waitForSelector('text=Well done');
    const b = (await p.evaluate(() => T.beeps)).map(x => x.f); assert([990, 520, 390, 523, 784].every(f => b.includes(f))); await tap(p, 'Back to Today'); await p.click('text=More'); await tap(p, 'Test voice'); await run(p, 6000); await p.waitForSelector('text=No voice on this phone'); ok(`speech ${mode}: full workout with beeps, the test button explains it`); await p.context().close();
  }
  { const p = await open(BASE, { lag: 2500 }); await begin(p); await tap(p, 'Start now'); await run(p, 3100); assert.equal(await talking(p), false); ok('a "Go" that would come more than 1.5 s late is dropped'); await p.context().close(); }
  { // music under the voice, on the real clock
    const p = await open({ ...BASE, gapOk: '2026-12-15' }, { real: 1 }); await begin(p); await p.waitForFunction(() => MUSIC.state().playing); await p.waitForTimeout(1200); await tap(p, 'Start now'); await p.waitForFunction(() => T.heard.includes('Go')); await p.waitForTimeout(150); const low = await p.evaluate(() => MUSIC.state().duck); assert(low < 0.35, 'duck ' + low);
    await p.waitForFunction(() => !speechSynthesis.speaking); await p.waitForTimeout(700); const up = await p.evaluate(() => MUSIC.state().duck); assert(up > 0.8, 'back ' + up); ok('music is quieter while the voice speaks and comes back', `to ${Math.round(low * 100)}%`); await p.context().close();
  }
  await browser.close(); server.close(); assert.deepEqual(problems, []); assert.deepEqual(foreign, []); ok('no console errors, no requests to any other address');
})().catch(e => { console.error('FAIL ', e.message, e.stack.split('\n').filter(l => l.includes('voice-test')).slice(0, 2).join('\n'), '\nconsole:', problems, foreign); process.exit(1); });
