// Run: node tests/cue-heard-test.js   Are the Go / Up / Down cue sounds HEARD? Tracks 1, 2 and Roll, in the real app, phone-size Chrome.
// The songs are replaced by silence and the voice is off, so any signal at the output is a cue. A tap on AudioContext.destination
// (everything the app sends to the speakers) measures the peak in 100 ms blocks. A cue that is only planned but not connected shows as silence here.
const path = require('path'), assert = require('assert');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core'));
const serve = require('./serve.js'), KEY = 'floor90-v1';
const BASE = { v: 1, current: 6, done: {}, log: [], swaps: {}, off: [], sound: true, vibrate: true, safetyOk: true, active: null, gapOk: '2026-12-15', music: true, vol: 3, track: 1, voice: 'off' };
const silentWav = () => { const sr = 8000, n = sr * 250, b = Buffer.alloc(44 + n, 128); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b; };
(async () => {
  const srv = await serve(0), url = `http://127.0.0.1:${srv.address().port}/`, wav = silentWav(), results = {};
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', args: ['--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
  try {
    for (const track of [1, 2, 3]) {
      const c = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(), errs = [];
      p.on('pageerror', e => errs.push(e.message));
      await c.route(/music\/track-\d.*\.m4a$/, r => r.fulfill({ contentType: 'audio/wav', body: wav }));
      await c.route('**/media/slots.json', r => r.fulfill({ contentType: 'application/json', body: '{"clips":[],"audio":[]}' }));
      await c.addInitScript(() => {
        window.COACH_LOG = []; window.PEAKS = []; try { localStorage.setItem('floor90-intro', 'off'); localStorage.setItem('floor90-orbit', 'off'); } catch (e) { /* */ }
        const D = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination');
        Object.defineProperty(BaseAudioContext.prototype, 'destination', { configurable: true, get() {
          if (!this.__tap) { const real = D.get.call(this), tap = this.createGain(), sp = this.createScriptProcessor(4096, 2, 2); tap.connect(real); tap.connect(sp); sp.connect(real); // sp outputs silence
            sp.onaudioprocess = e => { let m = 0; for (let ch = 0; ch < e.inputBuffer.numberOfChannels; ch++) { const d = e.inputBuffer.getChannelData(ch); for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i])); } window.PEAKS.push([performance.now(), m]); }; this.__tap = tap; this.__sp = sp; }
          return this.__tap; } });
      });
      await p.goto(url); await p.evaluate(([k, x]) => localStorage.setItem(k, JSON.stringify(x)), [KEY, { ...BASE, track }]); await p.reload();
      const tap = t => p.getByRole('button', { name: t, exact: true }).first().click();
      await tap('Open morning'); await tap('Start'); await p.waitForSelector('.play'); await p.waitForFunction(() => MUSIC.state().playing, null, { timeout: 40000 });
      for (let k = 0; k < 3; k++) await tap('Next'); await p.waitForTimeout(400);
      const t0 = await p.evaluate(() => (window.PEAKS = [], performance.now())); await tap('Start now'); await p.waitForTimeout(9000);
      const r = await p.evaluate(() => ({ peaks: window.PEAKS.map(x => x[1]), cues: COACH_LOG.filter(e => e.accent).map(e => e.accent), words: COACH_LOG.filter(e => e.say).length }));
      const peak = Math.max(0, ...r.peaks), db = peak > 0 ? 20 * Math.log10(peak) : -Infinity;
      console.log(`track ${track}: cues planned ${r.cues.length} (${[...new Set(r.cues)].join(',')}), words ${r.words}, blocks ${r.peaks.length}, peak at the output ${isFinite(db) ? db.toFixed(1) + ' dBFS' : 'none (silence)'}`);
      assert(r.cues.length >= 1, `track ${track}: no cue planned`);
      assert(peak > 0.02, `track ${track}: cue planned but NOT HEARD (output peak ${isFinite(db) ? db.toFixed(1) + ' dBFS' : 'silence'})`); assert.deepEqual(errs, []);
      results[track] = db; await c.close();
    }
    console.log('PASS  cue sounds are heard at the output on track 1, track 2 and Roll', JSON.stringify(results));
  } finally { await browser.close(); srv.close(); }
})().then(() => process.exit(0), e => { console.error('FAIL ', e.message); process.exit(1); });
