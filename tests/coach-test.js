// Run: node tests/coach-test.js   The voice and the music inside the real app, in Chrome.
// Most parts fake the clock (tests/fake-audio.js), so a whole session runs in seconds and every word can be checked to the millisecond.
const path = require('path'), assert = require('assert');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core'));
const serve = require('./serve.js'), KEY = 'floor90-v1', problems = [], foreign = [];
const ok = (n, extra = '') => console.log('PASS ', n, extra);
const BASE = { v: 1, current: 6, done: {}, log: [], swaps: {}, off: [], sound: true, vibrate: true, safetyOk: true, active: null, gapOk: '2026-12-15' };
for (let d = 1; d <= 5; d++) for (const t of ['am', 'pm']) { const date = `2026-12-${10 + d}`; BASE.done[`${d}-${t}`] = date; BASE.log.push({ day: d, slot: t, date }); }
const V1 = (({ off, ...x }) => x)(BASE), V3 = { ...BASE, music: false, vol: 3, track: 2 }, V4on = { ...V3, voice: true }, V4off = { ...V3, voice: false };
(async () => {
  const server = await serve(0), url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const open = async (saved, o = {}) => {
    const c = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, serviceWorkers: o.block ? 'block' : 'allow' }), p = await c.newPage();
    await c.route('**/media/slots.json', r => r.fulfill({ contentType: 'application/json', body: '{"clips":[],"audio":[]}' })); // these tests are about the plain v6 behaviour (voice lines, no clip box over the buttons); v6-test.js covers the clips
    if (!o.real) { await c.addInitScript({ path: path.join(__dirname, 'fake-audio.js') }); await p.clock.install({ time: new Date('2026-12-16T07:00:00') }); } else await c.addInitScript(() => { window.COACH_LOG = []; });
    if (o.block) await p.route('**/voice/clips.bin', r => r.abort());
    p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GL Driver Message/.test(m.text()) && !(o.block && /Failed to load|Service Worker registration blocked/.test(m.text()))) problems.push(m.text()); }); p.on('pageerror', e => problems.push(e.message)); p.on('request', q => { if (!q.url().startsWith(url) && !/^(blob|data):/.test(q.url())) foreign.push(q.url()); });
    await p.goto(url); await p.evaluate(([k, x]) => localStorage.setItem(k, JSON.stringify(x)), [KEY, saved]); await p.reload(); return p;
  };
  const tap = (p, t) => p.getByRole('button', { name: t, exact: true }).first().click(), count = (p, t) => p.getByRole('button', { name: t, exact: true }).count(), state = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
  const LOG = p => p.evaluate(() => COACH_LOG), mark = p => p.evaluate(() => COACH_LOG.length), since = (p, n) => p.evaluate(n => COACH_LOG.slice(n), n), now = p => p.evaluate(() => COACH.ac ? COACH.ac.currentTime : 0);
  const begin = async (p, slot = 'morning') => { await tap(p, 'Open ' + slot); await tap(p, 'Start'); await p.waitForSelector('.play'); for (let i = 0; i < 40 && !(await p.evaluate(() => COACH_LOG.some(e => e.say || e.beep || e.accent))); i++) await p.clock.runFor(50); };
  const run = (p, ms) => p.clock.runFor(ms), live = p => p.evaluate(() => COACH.live);

  for (const [n, x, want] of [[1, V1, 'full'], [3, V3, 'full'], ['4 (voice on)', V4on, 'full'], ['4 (voice off)', V4off, 'off']]) {
    const p = await open(x); await p.click('text=More'); await p.waitForSelector('[data-x=voice][aria-pressed=true]'); assert.equal(await p.locator('[data-x=voice][aria-pressed=true]').getAttribute('data-v'), want);
    await tap(p, 'Vibration: on'); const { voice, ...rest } = await state(p); assert.equal(voice, want); assert.deepEqual(rest, { off: [], music: true, orbit: false, intro: true, clips: true, vol: 2, track: 1, ...(({ voice: _, ...y }) => y)(x), vibrate: false });
    await tap(p, 'Short'); await p.reload(); await p.waitForSelector('[data-x=voice][data-v=short][aria-pressed=true]'); ok(`progress saved by version ${n} loads unchanged, voice: ${want}; the choice is remembered`); await p.context().close();
  }

  { // a whole session on its own: every word exactly where the plan puts it, after ten minutes as at the start
    const p = await open({ ...BASE, music: false }); await begin(p); let s = 0; while (await p.locator('.play').count()) { await run(p, 1000); assert(++s < 700); } await run(p, 4000);
    const r = await p.evaluate(() => { // the plan, worked out again from scratch for the whole session
      const ses = PROGRAM.buildSession(6, 'am'), out = []; let t = 0;
      ses.steps.forEach((st, i) => { const prev = ses.steps.slice(0, i).reverse().find(s => s.section === st.section), first = !ses.steps.slice(0, i).some(s => s.id === st.id);
        GUIDE.plan({ mode: 'full', work: false, st, from: 0, led: i > 0, prev, first, open: i === 0 ? GUIDE.LINES.am.open : null }).forEach(e => e.say && out.push([t + e.at, e.say])); t += st.prep;
        GUIDE.plan({ mode: 'full', work: true, st, from: 0, led: true, next: ses.steps[i + 1] || null, enough: true, close: i === ses.steps.length - 1 ? GUIDE.LINES.am.close : null }).forEach(e => e.say && out.push([t + e.at, e.say])); t += st.work; });
      return { want: out, got: COACH_LOG.filter(e => e.say).map(e => [e.at, e.say]), total: t };
    });
    const t0 = r.got[0][0] - r.want[0][0]; let worst = 0;
    assert.equal(r.got.length, r.want.length, `said ${r.got.length} words, plan has ${r.want.length}`);
    r.want.forEach(([t, w], i) => { assert.equal(r.got[i][1], w); worst = Math.max(worst, Math.abs(r.got[i][0] - t0 - t)); }); assert(worst < 0.002, 'off by ' + worst);
    const lastGo = r.want.filter(x => x[1] === 'Go!').pop(); ok(`whole session: all ${r.got.length} words where the plan puts them`, `worst ${(worst * 1000).toFixed(2)} ms, last "Go" ${Math.round(lastGo[0])} s in`);
    const l = await LOG(p); assert(l.every(e => !e.missing && !e.skip)); assert.equal(l.filter(e => e.hush).length, 0, 'never had to cut a word'); await p.context().close();
  }
  { // taps
    const p = await open({ ...BASE, music: false }); await begin(p); await run(p, 300);
    let m = await mark(p); await tap(p, 'Pause'); assert.equal(await live(p), 0, 'silent at once'); await run(p, 5000); assert.deepEqual((await since(p, m)).filter(e => e.say), []);
    m = await mark(p); const t = await now(p); await tap(p, 'Resume'); await run(p, 50); let w = (await since(p, m)).filter(e => e.say); assert(w.length && w.every(e => e.at >= t)); assert(w.some(e => e.say.startsWith('Next:')), 'the next exercise again'); ok('Pause: silent at once; Resume: the right words from there on', w.map(e => e.say).join(' '));
    for (let k = 0; k < 4; k++) await tap(p, 'Next'); m = await mark(p); await run(p, 3000); w = (await since(p, m)).filter(e => e.say); const name = await p.locator('.play h1').textContent();
    assert(!w.length, 'nothing new without a tap'); assert.equal(await live(p) > 0, true); const all = (await LOG(p)).filter(e => e.say && e.say.startsWith('Next:')); assert.equal(all[all.length - 1].say, `Next: ${name}.`); ok('Next, Next, Next: only the last one is spoken');
    await tap(p, 'Start now'); m = await mark(p); await run(p, 2500); await tap(p, 'Done'); w = await since(p, m); assert(w.some(e => e.hush)); const stop = w.find(e => e.say && e.say.startsWith('Stop')); assert(stop);
    await run(p, 200); m = await mark(p); await tap(p, 'Undo'); w = await since(p, m); assert(w[0].hush, 'the old words are cut first'); const go = w.find(e => e.say); assert.equal(go.say, 'Go!'); assert(go.at - w[0].at < 0.05, 'Go at once'); ok('Done, then Undo: "Stop" is cut, "Go" at once');
    m = await mark(p); await tap(p, 'How to, or easier'); assert.equal(await live(p), 0); await run(p, 3000); assert.deepEqual((await since(p, m)).filter(e => e.say), []); await tap(p, 'Close'); await run(p, 1500); assert((await since(p, m)).some(e => e.say)); ok('the how-to sheet silences at once, closing it brings the counting back');
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); assert.equal(await live(p), 0); assert.equal(await count(p, 'Resume'), 1); await p.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); }); ok('hidden screen: silent and paused');
    await tap(p, 'Resume'); m = await mark(p); await p.evaluate(() => { window.AUDIO_DOWN = 1; }); await run(p, 1500); await p.evaluate(() => { window.AUDIO_DOWN = 0; COACH.onchange('running'); }); await run(p, 100); assert((await since(p, m)).some(e => e.say), 'words come back after the sound returns'); ok('sound gone for a moment (phone call): the timer goes on, the words come back');
    await tap(p, 'Stop'); assert.equal(await live(p), 0); await tap(p, 'Stop for now'); m = await mark(p); await run(p, 3000); assert.deepEqual((await since(p, m)).filter(e => e.say), []); ok('Stop: silent'); await p.context().close();
  }
  { const p = await open({ ...BASE, music: false, voice: 'short' }); await begin(p); await run(p, 3000); await tap(p, 'Start now'); await run(p, 3000); await tap(p, 'Done'); await run(p, 2000); const l = await LOG(p), go = l.find(e => e.say === 'Go!'), b = l.find(e => e.beep === 'go');
    assert(Math.abs(go.at - b.at - 0.3) < 0.002); assert(l.some(e => e.say === 'Stop. Rest.')); assert(!l.some(e => e.say && /Next|One\./.test(e.say))); ok('short voice: "Go" 0.3 s after the beep, "Stop. Rest.", nothing else'); await p.context().close(); }
  { const p = await open({ ...BASE, music: false, voice: 'off' }); await begin(p); await run(p, 8000); const l = await LOG(p); const g = l.find(e => e.beep === 'go'); assert(!l.some(e => e.say) && g && l.filter(e => e.beep === 'tick' && e.at < g.at).map(e => +(g.at - e.at).toFixed(3)).join() === '3,2,1'); ok('voice off: beeps only, on the audio clock'); await p.context().close(); }
  { const p = await open({ ...BASE, music: false }, { block: 1 }); await begin(p); await run(p, 9000); const l = await LOG(p); assert(!l.some(e => e.say) && l.some(e => e.beep === 'go')); while (await p.locator('.play').count()) { if (await count(p, 'Start now')) await tap(p, 'Start now'); await tap(p, 'Done'); } await p.waitForSelector('text=Well done'); ok('voice file missing: beeps as before, the workout runs'); await p.context().close(); }
  { const p = await open(BASE); await p.click('text=More'); await tap(p, 'Test voice'); for (let i = 0; i < 20 && !(await LOG(p)).some(e => e.say); i++) await run(p, 100); assert.deepEqual((await LOG(p)).filter(e => e.say).map(e => e.say), ['Next: Push-up.', 'Ten reps.', 'cd3', 'cd2', 'cd1', 'Go!']); ok('Test voice'); await p.context().close(); }

  { // music on the real audio clock: beats, layers, pause, memory
    const p = await open(BASE, { real: 1 }), m = () => p.evaluate(() => MUSIC.state()), wait = ms => p.waitForTimeout(ms);
    await tap(p, 'Open morning'); await tap(p, 'Start'); await p.waitForFunction(() => MUSIC.state().playing, null, { timeout: 8000 }); await wait(300); let s = await m();
    assert(s.loop[0] === 0.5 && s.loop[1] === 48.5 && s.gains[1] > 0.95 && s.gains[0] < 0.05, JSON.stringify(s)); assert(s.bytes < 80e6, 'memory ' + s.bytes); ok('music starts with the REST layer', `decoded ${(s.bytes / 1e6).toFixed(1)} MB`);
    const onBeat = list => p.evaluate(l => l.map(t => { const x = (MUSIC.posAt(t) - 0.5) % 1; return Math.min(x, 1 - x); }), list);
    for (let k = 0; k < 3; k++) await tap(p, 'Next'); await wait(400); // to the first exercise with repetitions
    await tap(p, 'Start now'); await wait(3500); let l = await LOG(p), go = l.filter(e => e.say === 'Go!').pop(), cut = l.slice(0, l.indexOf(go)).map(e => !!e.hush).lastIndexOf(true), acc = l.slice(cut + 1).filter(e => e.accent && e.at >= go.at - 0.001); // what was cut does not count
    const off = await onBeat([go.at, ...acc.map(e => e.at)]); assert(Math.max(...off) < 0.002, 'off the beat ' + off); s = await m(); assert(s.gains[0] > 0.95, 'WORK layer ' + s.gains);
    assert(acc.some(e => e.accent === 'go') && acc.some(e => e.accent === 'part2'), JSON.stringify(acc)); ok('"Go" and every phase on a strong pulse, WORK layer, soft cues', `${acc.length} cues, worst ${(Math.max(...off) * 1000).toFixed(2)} ms`);
    const d = await p.evaluate(() => { const l = COACH_LOG.filter(e => e.say), e = l[l.length - 1]; return e.at - COACH.ac.currentTime; }); if (d > 0) await wait(d * 1000 + 60); s = await m(); assert(s.duck < 0.6, 'duck ' + s.duck); ok('music lower under the voice', `to ${Math.round(s.duck * 100)}%`);
    await tap(p, 'Pause'); await wait(700); s = await m(); assert(!s.playing); const n0 = (await LOG(p)).length; await wait(900); await tap(p, 'Resume'); await wait(2600);
    l = (await LOG(p)).slice(n0); const timed = l.filter(e => e.accent || /^(cd[123]|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Eleven|Twelve|Go!|Change side)\./.test(e.say + '.')), off2 = await onBeat(timed.map(e => e.at)); assert(timed.length > 3 && Math.max(...off2) < 0.002, 'after resume ' + off2); // the announcement itself is free to fall between beats ok('after Pause and Resume the beats still land on the phases', `${l.length} events checked`);
    await tap(p, 'Next'); await wait(1200); s = await m(); assert(s.gains[1] > 0.95, 'REST again ' + s.gains); const n1 = (await LOG(p)).length; await tap(p, 'Start now'); await wait(1500); l = (await LOG(p)).slice(n1);
    assert(Math.max(...(await onBeat(l.filter(e => e.say === 'Go!' || e.accent).map(e => e.at)))) < 0.002); ok('Next and Start now: music re-aligned, crossfade REST and WORK');
    const join = await p.evaluate(async () => { const out = []; for (const n of [1, 2]) for (const k of ['work', 'rest']) { const ac = new OfflineAudioContext(2, 48000, 48000), b = await ac.decodeAudioData(await (await fetch(`music/track-${n}-${k}.m4a`)).arrayBuffer()), c = b.getChannelData(0), r = b.sampleRate; let diff = 0, all = 0; for (let i = -2000; i < 2000; i++) { const x = c[Math.round(0.5 * r) + i], y = c[Math.round(48.5 * r) + i]; diff += (x - y) ** 2; all += x * x; } out.push(Math.sqrt(diff / all)); } return out; });
    assert(join.every(x => x < 0.25), 'loop join ' + join); ok('each layer runs on from its end into its start', join.map(x => (100 * x).toFixed(1) + '%').join(', '));
    await tap(p, 'Stop'); await tap(p, 'Stop for now'); await wait(1000); assert(!(await m()).playing); ok('Stop ends the music'); await p.context().close();
  }
  await browser.close(); server.close(); assert.deepEqual(problems, []); assert.deepEqual(foreign, []); ok('no console errors, no requests to any other address');
})().catch(e => { console.error('FAIL ', e.message, e.stack.split('\n').filter(l => l.includes('coach-test')).slice(0, 2).join('\n'), '\nconsole:', problems, foreign); process.exit(1); });
