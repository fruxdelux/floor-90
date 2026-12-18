// node tools/record-session.js <out.mp4> [seconds=37]   A piece of a real session in the app (day 1 morning: the last 6 seconds of the rest
// before the push-ups, the countdown, Go and all ten push-ups with "Last one") as a phone-size video with the voice and the music.
// Also writes <out>-voice.wav and <out>-music.wav next to it, so the sound can be measured (tools/check-recording.py).
// The picture: the app itself, frame by frame on a test clock. The sound: everything the app planned on its audio clock, mixed the same way offline.
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
const { chromium } = require(process.env.PLAYWRIGHT || path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core')), serve = require('../tests/serve.js');
(async () => {
  const out = process.argv[2] || 'screenshots/session.mp4', secs = +(process.argv[3] || 37), FPS = 30, W = 390, H = 844;
  const s = await serve(0), url = `http://127.0.0.1:${s.address().port}/`, b = await chromium.launch({ channel: 'chrome', args: (process.env.GL || '--use-angle=swiftshader --enable-unsafe-swiftshader').split(' ').concat(['--mute-audio']) });
  const c = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }), p = await c.newPage();
  await c.addInitScript({ path: path.join(__dirname, '../tests/fake-audio.js') }); await p.clock.install({ time: new Date('2026-12-16T07:00:00') }); await p.clock.pauseAt(new Date('2026-12-16T07:00:01')); // time moves only when the recording says so
  p.on('pageerror', e => console.log('err', e.message));
  await p.goto(url); await p.evaluate(() => localStorage.setItem('floor90-v1', JSON.stringify({ v: 1, current: 1, done: {}, log: [], safetyOk: true, gapOk: '2026-12-15', music: true, vol: 2, track: 1, voice: 'full' }))); await p.reload();
  const tap = t => p.getByRole('button', { name: t, exact: true }).first().click();
  await tap('Open morning'); await tap('Start'); await p.waitForSelector('.play'); for (let i = 0; i < 200 && !(await p.evaluate(() => COACH_LOG.some(e => e.say))); i++) { await p.clock.runFor(50); await p.waitForTimeout(20); }
  await tap('Next'); await tap('Next'); await tap('Next'); // the rest before the push-ups (35 s)
  for (let i = 0; i < 300 && !(await p.evaluate(() => MUSIC.state().playing)); i++) { await p.clock.runFor(50); await p.waitForTimeout(20); }
  const left = await p.evaluate(() => +document.querySelector('#count').textContent); await p.clock.runFor((left - 6) * 1000);
  const start = await p.evaluate(() => performance.now() / 1000), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'session-'));
  const labels = []; // what the picture shows at each frame: the step label, the counter and how far down the body is
  for (let f = 0; f < secs * FPS; f++) { await p.clock.runFor(f % 3 === 2 ? 34 : 33); await p.screenshot({ path: path.join(dir, String(f).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 82 }); labels.push(await p.evaluate(() => [document.querySelector('.step b').textContent, document.querySelector('#count').textContent, MOTION.last.main ? +MOTION.last.main.p.toFixed(3) : null])); }
  // the sound of these seconds, mixed offline from what the app planned
  const mix = which => p.evaluate(async ([t0, secs, which]) => {
    const R = 48000, ac = new OfflineAudioContext(2, Math.ceil(secs * R), R), get = async u => ac.decodeAudioData(await (await fetch(u)).arrayBuffer());
    const [work, rest, down, up, go] = await Promise.all(['music/track-1-work.m4a', 'music/track-1-rest.m4a', 'music/cue-down.m4a', 'music/cue-up.m4a', 'music/cue-go.m4a'].map(get));
    const all = COACH_LOG, cut = all.map((e, i) => e.hush && e.at <= t0 ? i : -1).reduce((a, b) => Math.max(a, b), -1), ev = all.slice(cut + 1).filter(e => !e.hush && e.at >= t0 - 1 && e.at < t0 + secs); // what was cut before the recording began does not sound
    const LEVEL = 0.25, low = ac.createGain(), out = ac.createGain(), music = which !== 'voice', voice = which !== 'music'; out.gain.value = music ? LEVEL : 0; out.connect(low).connect(ac.destination);
    const pos = MUSIC.posAt(t0), gw = ac.createGain(), gr = ac.createGain();
    for (const [buf, g] of [[work, gw], [rest, gr]]) { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0.5; s.loopEnd = 48.5; s.connect(g).connect(out); s.start(0, pos); }
    const curve = up => Float32Array.from({ length: 32 }, (_, i) => up ? Math.sin(i / 31 * Math.PI / 2) : Math.cos(i / 31 * Math.PI / 2));
    let layer = 'work'; gw.gain.setValueAtTime(1, 0); gr.gain.setValueAtTime(0, 0);
    for (const e of ev.filter(e => e.say)) { const t = e.at - t0; if (/^Stop/.test(e.say) && layer === 'work' && t > 0) { gw.gain.setValueCurveAtTime(curve(false), t, 1); gr.gain.setValueCurveAtTime(curve(true), t, 1); layer = 'rest'; } if (e.say === 'Go!' && layer === 'rest' && t > 1) { gw.gain.setValueCurveAtTime(curve(true), t - 1, 1); gr.gain.setValueCurveAtTime(curve(false), t - 1, 1); layer = 'work'; } }
    const clips = window.VOICE_CLIPS, bin = await (await fetch(clips.file)).arrayBuffer();
    for (const e of ev.filter(e => e.say && e.at >= t0)) { const [a, n] = clips.list[e.say], buf = await ac.decodeAudioData(bin.slice(a, a + n)), src = ac.createBufferSource(), t = e.at - t0; src.buffer = buf; if (voice) src.connect(ac.destination); src.start(t); low.gain.setTargetAtTime(/^(One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Eleven|Twelve)\./.test(e.say) ? 0.5 : 0.3, Math.max(0, t - 0.04), 0.012); low.gain.setTargetAtTime(1, t + buf.duration + 0.06, 0.1); }
    for (const e of ev.filter(e => e.accent && e.at >= t0)) { const buf = e.accent === 'go' ? go : e.accent === 'part2' ? up : down, src = ac.createBufferSource(), g = ac.createGain(); g.gain.value = music ? LEVEL : 0; src.buffer = buf; src.connect(g).connect(ac.destination); src.start(e.at - t0, 0.05); }
    const r = await ac.startRendering(), L = r.getChannelData(0), Rr = r.getChannelData(1), n = L.length, bytes = new DataView(new ArrayBuffer(44 + n * 4)), str = (o, s) => [...s].forEach((ch, i) => bytes.setUint8(o + i, ch.charCodeAt(0)));
    str(0, 'RIFF'); bytes.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 2, true); bytes.setUint32(24, R, true); bytes.setUint32(28, R * 4, true); bytes.setUint16(32, 4, true); bytes.setUint16(34, 16, true); str(36, 'data'); bytes.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) { bytes.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); bytes.setInt16(46 + i * 4, Math.max(-1, Math.min(1, Rr[i])) * 32767, true); }
    let s = ''; const u8 = new Uint8Array(bytes.buffer); for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return { b64: btoa(s), words: ev.filter(e => e.say && e.at >= t0).map(e => [+(e.at - t0).toFixed(2), e.say]) };
  }, [start, secs, which]);
  const wav = await mix('all'); fs.writeFileSync(path.join(dir, 'mix.wav'), Buffer.from(wav.b64, 'base64'));
  for (const k of ['voice', 'music']) fs.writeFileSync(out.replace(/\.mp4$/, `-${k}.wav`), Buffer.from((await mix(k)).b64, 'base64'));
  fs.writeFileSync(out.replace(/\.mp4$/, '-plan.json'), JSON.stringify({ words: wav.words, frames: labels })); await b.close(); s.close();
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(dir, '%05d.jpg'), '-i', path.join(dir, 'mix.wav'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart', out]);
  fs.rmSync(dir, { recursive: true }); console.log(out, (fs.statSync(out).size / 1e6).toFixed(2), 'MB'); console.log(wav.words.map(([t, w]) => t.toFixed(2) + ' ' + w).join('\n'));
})();
