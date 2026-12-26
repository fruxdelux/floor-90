// Run: node tests/roll-test.js [quick]   Roll FRUXDELUX (music choice 3) inside the real app, in a phone-size Chrome, on the REAL audio clock.
// "quick" skips the 4-minute run across the 236.5 s loop. Tests 1-5 of roll-ready/SPEC.md "Developer test list" + download, memory and failure cases.
const path = require('path'), assert = require('assert'), http = require('http'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core'));
const serve = require('./serve.js'), KEY = 'floor90-v1', problems = [], QUICK = process.argv.includes('quick');
const ok = (n, extra = '') => console.log('PASS ', n, extra);
const BASE = { v: 1, current: 6, done: {}, log: [], swaps: {}, off: [], sound: true, vibrate: true, safetyOk: true, active: null, gapOk: '2026-12-15', music: true, vol: 2, track: 3, voice: 'full' };
for (let d = 1; d <= 5; d++) for (const t of ['am', 'pm']) { const date = `2026-12-${10 + d}`; BASE.done[`${d}-${t}`] = date; BASE.log.push({ day: d, slot: t, date }); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (p, fn, ms = 15000) => { const t = Date.now(); for (;;) { if (await p.evaluate(fn)) return; if (Date.now() - t > ms) throw new Error('timeout waiting for ' + fn); await sleep(200); } }; // (waitForFunction does not wait for an async test)
(async () => {
  const inner = await serve(0), innerPort = inner.address().port, hits = { roll: 0 };
  let rollMode = 'ok'; // ok | slow (15 s) | 404 | reset
  const front = http.createServer((q, r) => { // the app's server, but the song can be made slow or missing
    const isRoll = q.url.includes('track-3-roll');
    if (isRoll) hits.roll++;
    const go = () => http.get({ host: '127.0.0.1', port: innerPort, path: q.url, headers: q.headers }, u => { r.writeHead(u.statusCode, u.headers); u.pipe(r); });
    if (isRoll && rollMode === '404') { r.writeHead(404); return r.end(); }
    if (isRoll && rollMode === 'slow') return setTimeout(go, 15000);
    if (isRoll && rollMode === 'reset') return q.socket.destroy();
    go();
  });
  await new Promise(r => front.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${front.address().port}/`;
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  const open = async (saved, o = {}) => {
    const c = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, serviceWorkers: o.sw ? 'allow' : 'block' }), p = await c.newPage();
    await c.route('**/media/slots.json', r => r.fulfill({ contentType: 'application/json', body: '{"clips":[],"audio":[]}' }));
    await c.addInitScript(() => { window.COACH_LOG = []; window.STARTS = []; const s = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { try { window.STARTS.push({ dur: this.buffer && this.buffer.duration, rate: this.playbackRate.value, loop: this.loop, ls: this.loopStart, le: this.loopEnd }); } catch (e) { /* */ } return s.apply(this, a); }; try { if (!localStorage.getItem('floor90-intro')) localStorage.setItem('floor90-intro', 'off'); if (!localStorage.getItem('floor90-orbit')) localStorage.setItem('floor90-orbit', 'off'); } catch (e) { /* */ } });
    p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GL Driver Message|Service Worker registration blocked/.test(m.text()) && !(o.expect && o.expect.test(m.text()))) problems.push(m.text()); }); p.on('pageerror', e => problems.push(e.message));
    await p.goto(url); if (saved) { await p.evaluate(([k, x]) => localStorage.setItem(k, JSON.stringify(x)), [KEY, saved]); await p.reload(); } return p;
  };
  const tap = (p, t) => p.getByRole('button', { name: t, exact: true }).first().click(), M = p => p.evaluate(() => MUSIC.state()), LOG = p => p.evaluate(() => COACH_LOG);
  const onBeat = (p, list) => p.evaluate(l => l.map(t => { const x = (MUSIC.posAt(t) - MUSIC.LOOP[0]) % 1; return Math.min(x, 1 - x); }), list);
  const begin = async (p, wait = 40000) => { await tap(p, 'Open morning'); await tap(p, 'Start'); await p.waitForSelector('.play'); await p.waitForFunction(() => MUSIC.state().playing, null, { timeout: wait }); await p.waitForTimeout(300); };
  const toExercise = async p => { for (let k = 0; k < 3; k++) await tap(p, 'Next'); await p.waitForTimeout(400); await tap(p, 'Start now'); };
  const stopSession = async p => { await tap(p, 'Stop'); await tap(p, 'Stop for now'); await p.waitForTimeout(500); };

  { // saved settings: old saves survive, Roll is accepted, the current choice is not changed
    for (const [t, want] of [[1, 1], [2, 2], [3, 3], [4, 1], [undefined, 1]]) {
      const p = await open({ ...BASE, track: t }); const s = await p.evaluate(k => JSON.parse(localStorage.getItem(k)).track, KEY); await p.reload(); await p.click('text=More'); await p.waitForSelector('[data-x=track]');
      const on = await p.locator('[data-x=track][aria-pressed=true]').getAttribute('data-v'); assert.equal(+on, want, `saved ${t}`); await p.context().close();
    }
    ok('saved music choice: 1 stays 1, 2 stays 2, 3 stays 3; unknown or missing falls back to 1 as before');
  }
  { // the buttons at phone width
    const p = await open({ ...BASE, track: 2 }); await p.click('text=More'); await p.waitForSelector('[data-x=track]');
    const names = await p.locator('[data-x=track]').allTextContents(); assert.deepEqual(names, ['Track 1', 'Track 2', 'Roll']); assert.equal(+await p.locator('[data-x=track][aria-pressed=true]').getAttribute('data-v'), 2, 'his choice is still Track 2');
    const boxes = await p.locator('[data-x=track]').evaluateAll(b => b.map(x => { const r = x.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.height)]; }));
    assert(boxes.every(b => b[1] <= 360 && b[3] >= 36) && boxes.every(b => b[2] === boxes[0][2]), JSON.stringify(boxes));
    await p.locator('[data-x=track]').first().scrollIntoViewIfNeeded(); await p.evaluate(() => { const s = document.querySelector('[data-x=track]').closest('.seg'); window.scrollBy(0, s.getBoundingClientRect().top - 260); });
    const out = process.env.SHOT; if (out) { await p.screenshot({ path: out }); } await p.click('[data-x=track][data-v="3"]'); assert.equal(+await p.locator('[data-x=track][aria-pressed=true]').getAttribute('data-v'), 3);
    const st = await p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY); assert.equal(st.track, 3); assert.equal(st.vol, 2); assert.equal(st.voice, 'full'); ok('three buttons in one row at 360 px (Track 1, Track 2, Roll); only the pressed one changes', JSON.stringify(boxes)); await p.context().close();
  }
  { // the song file: SHA-256, loop join without a click
    const sha = require('crypto').createHash('sha256').update(fs.readFileSync(path.join(__dirname, '../music/track-3-roll.m4a'))).digest('hex').toUpperCase(); assert.equal(sha, '99FB1FAC5B4D2EEF16FBCD2D2A99CA8B426F7BF45F758304FDC8FCAE295E8DE4'); ok('track-3-roll.m4a SHA-256 matches the spec');
    const p = await open(null); const j = await p.evaluate(async () => {
      const R = 48000, ac = new OfflineAudioContext(2, R * 8, R), b = await ac.decodeAudioData(await (await fetch('music/track-3-roll.m4a')).arrayBuffer()), s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = 236.5; s.connect(ac.destination); s.start(0, 233); // join at 3.5 s
      const r = (await ac.startRendering()).getChannelData(0), J = Math.round(3.5 * R), maxd = (a, z) => { let m = 0; for (let i = a; i < z; i++) m = Math.max(m, Math.abs(r[i] - r[i - 1])); return m; }, rms = (a, z) => { let e = 0; for (let i = a; i < z; i++) e += r[i] * r[i]; return Math.sqrt(e / (z - a)); };
      return { duration: b.duration, rate: b.sampleRate, bytes: b.length * b.numberOfChannels * 4, join: maxd(J - 240, J + 240), around: [0, 1, 2, 4, 5, 6, 7].map(k => maxd(k * R + 1, k * R + 4800)), peak: r.reduce((m, v) => Math.max(m, Math.abs(v)), 0), rmsJoin: rms(J - 2400, J + 2400), rmsBefore: rms(J - 48000, J - 2400) };
    });
    assert(Math.abs(j.duration - 237) < 0.1, 'duration ' + j.duration); assert(j.join <= Math.max(...j.around) * 1.5 + 1e-6 && j.join < 0.02, 'click? ' + JSON.stringify(j));
    ok('loop join 236.5 s -> 0.5 s: no step in the signal', `largest sample step at the join ${j.join.toFixed(4)}, in the surrounding 0.1 s windows up to ${Math.max(...j.around).toFixed(4)}; level around join ${(20 * Math.log10(j.rmsJoin + 1e-9)).toFixed(1)} dBFS vs ${(20 * Math.log10(j.rmsBefore)).toFixed(1)} dBFS before`); await p.context().close();
  }
  { // switching 1 / 2 / 3: loop points, cue pitch, EQ, memory (only the chosen track is in memory), start of the song
    const p = await open({ ...BASE, track: 1 }); const seen = {};
    for (const n of [1, 3, 2, 3, 1]) {
      await p.click('text=More'); await p.waitForSelector('[data-x=track]'); await p.click(`[data-x=track][data-v="${n}"]`); await p.goto(url); await p.waitForSelector('text=Open morning');
      await begin(p); let s = await M(p); await toExercise(p); await p.waitForTimeout(3500);
      assert.equal(s.track, n); const want = n === 3 ? [0.5, 236.5] : [0.5, 48.5]; assert.deepEqual(s.loop, want, JSON.stringify(s.loop)); assert.deepEqual(await p.evaluate(() => MUSIC.LOOP), want);
      if (n === 3) { assert(s.gains[1] === null && s.bytes > 80e6 && s.bytes < 100e6, `Roll: one source ${JSON.stringify(s.gains)} ${s.bytes}`); assert(Math.abs(s.gains[0] - 0.63) < 0.01, 'REST gain ' + s.gains[0]); } else assert(s.gains[1] !== null && s.bytes < 45e6, `track ${n}: two layers ${s.bytes}`);
      s = await M(p); assert(Math.abs(s.gains[0] - 1) < 0.02, 'WORK gain ' + s.gains);
      const st = await p.evaluate(() => window.STARTS), music = st.filter(x => x.dur >= 3), short = st.filter(x => x.dur < 3), acc = (await LOG(p)).filter(e => e.accent); assert(acc.length >= 2, 'no cue played'); const rates = [...new Set(short.map(c => c.rate.toFixed(4)))].sort(); // voice clips are at 1; the cues are the only sources that can differ
      assert.deepEqual(rates, n === 3 ? ['1.0000', '1.0595'] : ['1.0000'], `cue rates ${rates}`); assert(music.every(m => m.loop && m.ls === want[0] && m.le === want[1]), JSON.stringify(music)); assert(music.length >= 1 && music.length % (n === 3 ? 1 : 2) === 0, `sources ${music.length}`);
      // ducking: a dip under the voice, with the EQ dip on Roll only
      const d = await p.evaluate(async () => { const t = COACH.ac.currentTime; MUSIC.duckAt([[t + 0.2, t + 1.5, 0.3]]); await new Promise(r => setTimeout(r, 900)); const a = MUSIC.state(); await new Promise(r => setTimeout(r, 1900)); return [a.duck, a.eq, MUSIC.state().duck, MUSIC.state().eq]; });
      assert(d[0] < 0.36, 'duck ' + d); if (n === 3) assert(d[1] < -5.5 && d[3] > -0.2 && d[2] > 0.95, 'eq ' + d); else assert(d[1] === 0 && d[3] === 0, 'no eq on tracks 1, 2: ' + d);
      seen[n] = { bytes: s.bytes, rates, eq: d[1] }; await stopSession(p);
    }
    ok('switching 1, 3, 2, 3, 1: loop points, cue pitch, EQ and layers follow the track; only the chosen track is in memory', JSON.stringify(seen)); await p.context().close();
  }
  { // test 1, 5: Go and the first repetitions on a pulse; volumes
    for (const vol of [1, 2, 3]) {
      const p = await open({ ...BASE, vol }); await begin(p); let s = await M(p); assert(Math.abs(s.gains[0] - 0.63) < 0.01, 'REST 0.63 ' + s.gains);
      await toExercise(p); await p.waitForTimeout(9500); const l = await LOG(p), go = l.filter(e => e.say === 'Go!').pop(), cut = l.slice(0, l.indexOf(go)).map(e => !!e.hush).lastIndexOf(true), ev = l.slice(cut + 1).filter(e => e.at >= go.at - 0.001 && (e.accent || /^(One|Two|Three|Four|Five|Go!)\.?$/.test(e.say || ''))), off = await onBeat(p, ev.map(e => e.at));
      assert(ev.length >= 6 && Math.max(...off) < 0.002, 'off beat ' + off); const pos = await p.evaluate(t => (MUSIC.posAt(t) - 0.5), go.at); assert(Math.abs(pos - Math.round(pos)) < 0.002, 'whole second ' + pos); s = await M(p); assert(Math.abs(s.gains[0] - 1) < 0.02, 'WORK ' + s.gains);
      const lvl = await p.evaluate(() => MUSIC.state().level); assert(Math.abs(lvl - [0, 0.12, 0.25, 0.45][vol]) < 0.02, "out level " + lvl); ok(`volume ${['', 'Quiet', 'Medium', 'Loud'][vol]}: Go and the first repetitions on a pulse (posAt - 0.5 whole)`, `${ev.length} events, worst ${(Math.max(...off) * 1000).toFixed(2)} ms, out level ${lvl.toFixed(2)}`); await p.context().close();
    }
    const p = await open({ ...BASE, music: false }); await tap(p, 'Open morning'); await tap(p, 'Start'); await p.waitForSelector('.play'); await p.waitForTimeout(3000); assert.equal((await M(p)).playing, false); assert.equal((await M(p)).bytes, 0, 'music off: nothing decoded'); ok('music off: nothing plays, nothing is decoded'); await p.context().close();
    const q = await open({ ...BASE, voice: 'off' }); await begin(q); await toExercise(q); await q.waitForTimeout(6000); const l = await LOG(q); assert(!l.some(e => e.say) && l.some(e => e.accent === 'go' || e.beep === 'go')); assert((await M(q)).playing); ok('voice off: Roll plays, no words, Go cue on the beat'); await q.context().close();
  }
  { // failures: song missing, connection reset: the session must run with voice
    for (const mode of ['404', 'reset']) {
      rollMode = mode; const p = await open({ ...BASE }, { expect: /Failed to load resource|ERR_|net::/ }); await tap(p, 'Open morning'); await tap(p, 'Start'); await p.waitForSelector('.play'); await p.waitForTimeout(2500);
      await toExercise(p); await p.waitForTimeout(7000); const l = await LOG(p), s = await M(p); assert(!s.playing && s.bytes === 0, JSON.stringify(s)); assert(l.some(e => e.say === 'Go!') && l.filter(e => e.say).length > 6, 'voice goes on'); assert(await p.locator('.play').count() === 1, 'session still on');
      const t0 = hits.roll; await p.waitForTimeout(6000); assert(hits.roll - t0 <= 1, 'does not hammer the server: ' + (hits.roll - t0)); await stopSession(p); ok(`song ${mode}: no music, voice and cues-less session run on, no endless retries`, `${l.filter(e => e.say).length} words`); await p.context().close();
    }
    rollMode = 'ok';
  }
  { // download: a slow or failing song never blocks install/update; the offline story
    for (const mode of ['slow', '404']) {
      rollMode = mode; const p = await open({ ...BASE, track: 1 }, { sw: 1, expect: /Failed to load resource|ERR_|net::/ }); const t0 = Date.now();
      const r = await p.evaluate(async () => { const reg = await navigator.serviceWorker.ready; for (let i = 0; i < 100 && reg.active.state !== 'activated'; i++) await new Promise(r => setTimeout(r, 100)); const k = await caches.keys(); const c = await caches.open(k[0]); return { ms: performance.now(), active: reg.active && reg.active.state, cache: k, n: (await c.keys()).length, hasRoll: !!(await c.match('music/track-3-roll.m4a')) }; });
      assert.equal(r.active, 'activated'); assert(r.cache.includes('floor90-6.4'), JSON.stringify(r.cache)); assert(Date.now() - t0 < 10000, 'install took ' + (Date.now() - t0)); assert(r.n >= 30 && !r.hasRoll, JSON.stringify(r)); ok(`song ${mode}: the app installs and activates anyway, ${r.n} files cached, without Roll`, `${Date.now() - t0} ms`); await p.context().close();
    }
    rollMode = 'ok'; // normal: the background request puts it in the cache; offline works afterwards
    { const p = await open({ ...BASE, track: 1 }, { sw: 1 }); await p.evaluate(() => navigator.serviceWorker.ready); await until(p, async () => !!(await caches.match('music/track-3-roll.m4a')), 20000); ok('install: the song is fetched in the background and kept in the cache');
      // an update: the old cache has the song, the new version takes it from there without downloading it again
      await p.evaluate(async () => { const r = await caches.match('music/track-3-roll.m4a'), old = await caches.open('floor90-0.1'); await old.put('music/track-3-roll.m4a', r.clone()); await caches.delete('floor90-6.4'); (await navigator.serviceWorker.getRegistration()).unregister(); });
      const before = hits.roll; await p.reload(); await p.evaluate(() => navigator.serviceWorker.ready); await until(p, async () => (await caches.keys()).includes('floor90-6.4') && !!(await (await caches.open('floor90-6.4')).match('music/track-3-roll.m4a')), 15000); await p.waitForTimeout(1000);
      assert.equal(hits.roll, before, 'no new download'); const keys = await p.evaluate(() => caches.keys()); ok('update: Roll is copied from the previous version\'s cache, no second 3.8 MB download', JSON.stringify(keys)); await p.context().close(); }
    { // never fetched in the background (worker killed / failed): picking Roll in More keeps it; then it works offline
      rollMode = '404'; const p = await open({ ...BASE, track: 1 }, { sw: 1, expect: /Failed to load resource|ERR_|net::/ }); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(1500);
      assert(!(await p.evaluate(async () => !!(await caches.match('music/track-3-roll.m4a'))))); rollMode = 'ok'; await p.reload(); await p.click('text=More'); await p.click('[data-x=track][data-v="3"]');
      await until(p, async () => !!(await caches.match('music/track-3-roll.m4a')), 15000); ok('picking Roll in More keeps the song in the cache');
      await p.context().setOffline(true); await p.goto(url); await p.waitForSelector('text=Open morning'); await begin(p); const s = await M(p); assert(s.playing && s.track === 3, JSON.stringify(s)); ok('offline, after Roll was fetched once: the session plays Roll'); await p.context().setOffline(false); await p.context().close();
      // offline and never fetched: voice only
      rollMode = '404'; const q = await open({ ...BASE, track: 3 }, { sw: 1, expect: /Failed to load resource|ERR_|net::/ }); await q.evaluate(() => navigator.serviceWorker.ready); await q.waitForTimeout(1000); await q.context().setOffline(true); await q.goto(url); await q.waitForSelector('text=Open morning');
      await tap(q, 'Open morning'); await tap(q, 'Start'); await q.waitForSelector('.play'); await q.waitForTimeout(2500); await toExercise(q); await q.waitForTimeout(5000); assert(!(await M(q)).playing && (await LOG(q)).some(e => e.say === 'Go!')); ok('offline and never fetched: no music, the session runs with the voice'); await q.context().close(); rollMode = 'ok';
    }
  }
  if (!QUICK) { // tests 2 and 3: a REAL run across the 236.5 s loop, pause and resume at about 80 s and 200 s
    const p = await open({ ...BASE }); await begin(p); const t0 = Date.now(); let log = [], trace = [], checked = 0, bad = [], paused = [];
    await toExercise(p); const seenEv = new Set(), check = async () => { // every new Go / count / cue is on a pulse of the CURRENT alignment
      const l = await LOG(p), fresh = l.filter(e => (e.accent === 'go' || /^(One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Go!|cd1|cd2|cd3)\.?$/.test(e.say || '')) && !seenEv.has(e.at + (e.say || e.accent))); fresh.forEach(e => seenEv.add(e.at + (e.say || e.accent)));
      if (fresh.length) { const off = await onBeat(p, fresh.map(e => e.at)); off.forEach((o, i) => { checked++; if (o > 0.003) bad.push([fresh[i].say || fresh[i].accent, fresh[i].at.toFixed(2), o.toFixed(4)]); }); } };
    const skipOld = async () => (await LOG(p)).forEach(e => seenEv.add(e.at + (e.say || e.accent))); await skipOld(); // events planned before a tap or a pause belong to the old alignment and were cut
    let wrapAt = null, prev = null, did = { 80: false, 200: false }, lastGo = 0;
    while (Date.now() - t0 < 262000) {
      await p.waitForTimeout(250); const s = await M(p), now = (Date.now() - t0) / 1000; if (s.at != null) { if (prev != null && s.at < prev - 100 && wrapAt == null) wrapAt = { from: prev, to: s.at, sec: now }; prev = s.at; } trace.push([now, s.at, s.playing]);
      if (s.playing) await check();
      for (const mark of [80, 200]) if (!did[mark] && s.at != null && (s.at - 0.5) + 0 >= mark - 0.0 && s.playing) { // pause here, resume 1.5 s later
        did[mark] = true; await check(); const a = (await M(p)).at; await tap(p, 'Pause'); await p.waitForTimeout(900); await skipOld(); const q = await M(p); assert(!q.playing && q.at != null, 'paused keeps the position ' + JSON.stringify(q)); await p.waitForTimeout(600); await tap(p, 'Resume'); await p.waitForTimeout(1200); const r = await M(p);
        const moved = ((r.at - a) + 236) % 236; assert(r.playing && moved > 0.4 && moved < 3.2, `resume at ${mark}: from ${a.toFixed(2)} to ${r.at.toFixed(2)}`); assert(r.at > mark - 5 && r.at < mark + 12, 'continues there, not at the start'); paused.push([mark, +a.toFixed(2), +q.at.toFixed(2), +r.at.toFixed(2)]);
      }
      if (await p.locator('text=Well done').count()) break;
    }
    await check(); assert(wrapAt, 'the song never wrapped: ' + JSON.stringify(trace.slice(-3))); assert(wrapAt.from > 235.5 && wrapAt.to < 2.5, JSON.stringify(wrapAt)); assert(did[80] && did[200], 'pauses done ' + JSON.stringify(did)); assert(bad.length === 0, 'off the beat: ' + JSON.stringify(bad)); assert(checked > 40, 'only ' + checked + ' events checked');
    const gaps = trace.filter(x => x[2]).length; const l = await LOG(p), gos = l.filter(e => e.say === 'Go!'), after = await p.evaluate(([a]) => 0, [0]);
    const goPos = await p.evaluate(g => g.map(t => +(MUSIC.posAt(t) - 0.5).toFixed(3)), gos.slice(-2).map(e => e.at)); ok('REAL run across the loop: the song wrapped at 236.5 s -> 0.5 s, every Go, count and cue on a pulse (before, at and after the join)', `wrap ${wrapAt.from.toFixed(2)} -> ${wrapAt.to.toFixed(2)} at ${wrapAt.sec.toFixed(0)} s of the run; ${checked} events checked, 0 off; ${gos.length} Go in the run`);
    ok('pause and resume at about 80 s and 200 s: the song carries on from there', JSON.stringify(paused)); fs.writeFileSync(path.join(__dirname, '..', 'roll-trace.tmp.json'), JSON.stringify({ wrapAt, paused, checked, trace: trace.filter((_, i) => i % 8 === 0) })); await stopSession(p); await p.context().close();
  }
  await browser.close(); front.close(); inner.close(); assert.deepEqual(problems, []); ok('no unexpected console errors'); front.closeAllConnections && front.closeAllConnections(); process.exit(0);
})().catch(e => { console.error('FAIL ', e.message, e.stack.split('\n').filter(l => l.includes('roll-test')).slice(0, 3).join('\n'), '\nconsole:', problems); process.exit(1); });
