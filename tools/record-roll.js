// node tools/record-roll.js <outdir> [seconds=60]   A REAL-TIME recording of the real app with Roll at Medium, phone size, WITH SOUND.
// The sound is taken from the app's own Web Audio output (a tap on AudioContext.destination into a MediaRecorder), not mixed afterwards.
// The picture is a screenshot series with timestamps. Writes <outdir>/raw.webm (audio), frames/, timeline.json; ffmpeg joins them (see the last lines).
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core')), serve = require('../tests/serve.js');
(async () => {
  const dir = path.resolve(process.argv[2] || 'roll-rec'), secs = +(process.argv[3] || 60), fr = path.join(dir, 'frames'); fs.mkdirSync(fr, { recursive: true });
  const s = await serve(0), url = `http://127.0.0.1:${s.address().port}/`, b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }), p = await c.newPage();
  await c.addInitScript(() => { window.COACH_LOG = []; try { localStorage.setItem('floor90-intro', 'off'); localStorage.setItem('floor90-orbit', 'off'); } catch (e) { /* */ }
    const D = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination'); // tap: everything the app sends to the speakers also goes to a recorder
    Object.defineProperty(BaseAudioContext.prototype, 'destination', { configurable: true, get() { if (!this.__tap) { const real = D.get.call(this), tapNode = this.createGain(); tapNode.connect(real); const md = this.createMediaStreamDestination(); tapNode.connect(md); this.__tap = tapNode; window.__stream = md.stream; } return this.__tap; } });
    window.__rec = () => { const r = new MediaRecorder(window.__stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 }), ch = []; r.ondataavailable = e => ch.push(e.data); window.__r = r; window.__ch = ch; r.start(); window.__t0 = performance.now(); };
    window.__stop = () => new Promise(res => { window.__r.onstop = async () => { const buf = await new Blob(window.__ch).arrayBuffer(), u = new Uint8Array(buf); let x = ''; for (let i = 0; i < u.length; i += 32768) x += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); res(btoa(x)); }; window.__r.stop(); }); });
  p.on('pageerror', e => console.log('err', e.message));
  await p.goto(url); await p.evaluate(() => localStorage.setItem('floor90-v1', JSON.stringify({ v: 1, current: 1, done: {}, log: [], safetyOk: true, gapOk: '2026-12-15', music: true, vol: 2, track: 3, voice: 'full' }))); await p.reload();
  const tap = t => p.getByRole('button', { name: t, exact: true }).first().click();
  await tap('Open morning'); await tap('Start'); await p.waitForSelector('.play'); await p.waitForFunction(() => MUSIC.state().playing, null, { timeout: 60000 });
  await tap('Next'); await tap('Next'); await tap('Next'); await p.waitForTimeout(500);
  const info = () => p.evaluate(() => ({ step: document.querySelector('.step b') && document.querySelector('.step b').textContent, count: document.querySelector('#count') && document.querySelector('#count').textContent, m: MUSIC.state().at, layer: MUSIC.state().gains && MUSIC.state().gains[0] }));
  await p.evaluate(() => __rec()); const T0 = Date.now(), tl = []; let n = 0, started = false, doneTapped = false;
  while ((Date.now() - T0) / 1000 < secs) {
    const t = (Date.now() - T0) / 1000, name = String(n++).padStart(5, '0') + '.jpg'; await p.screenshot({ path: path.join(fr, name), type: 'jpeg', quality: 80 }); tl.push({ f: name, t, ...(n % 5 === 0 ? await info() : {}) });
    if (!started && t > 2) { started = true; await tap('Start now'); } // the first exercise with repetitions: Go, then counted repetitions
  }
  const b64 = await p.evaluate(() => __stop()); fs.writeFileSync(path.join(dir, 'raw.webm'), Buffer.from(b64, 'base64')); fs.writeFileSync(path.join(dir, 'timeline.json'), JSON.stringify({ log: await p.evaluate(() => COACH_LOG.filter(e => e.say || e.accent).map(e => [+e.at.toFixed(2), e.say || 'cue ' + e.accent])), t0audio: await p.evaluate(() => COACH.ac.currentTime), tl }));
  await b.close(); s.close(); console.log('frames', n, 'secs', secs);
})();
