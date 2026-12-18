// node spike/tools/record.js <route> <out.mp4>   the demo (push-up, squat, bird-dog at the plan's tempo) as a 30 fps video
const path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process'), { chromium } = require(path.join(process.env.APPDATA, 'npm/node_modules/openclaw/node_modules/playwright-core')), serve = require('../../tests/serve.js');
(async () => {
  const [route, out] = process.argv.slice(2), W = 540, H = 540, FPS = 30;
  const s = await serve(0), b = await chromium.launch({ channel: 'chrome', args: (process.env.GL || '--use-angle=swiftshader --enable-unsafe-swiftshader').split(' ') }), p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', e => console.log('err', e.message));
  await p.goto(`http://127.0.0.1:${s.address().port}/spike/index.html?route=${route}&capture=1&ratio=1`); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
  const total = await p.evaluate(() => TIMING.total()), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rec-')); let n = 0;
  for (let t = 0; t < total; t += 1 / FPS) { await p.evaluate(t => frameAt(t), t); await p.screenshot({ path: path.join(dir, String(n++).padStart(5, '0') + '.jpg'), type: 'jpeg', quality: 92 }); }
  await b.close(); s.close();
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(dir, '%05d.jpg'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out]);
  fs.rmSync(dir, { recursive: true }); console.log(out, n, 'frames', (fs.statSync(out).size / 1e6).toFixed(2), 'MB');
})();
