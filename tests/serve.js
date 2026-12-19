// Run: node tests/serve.js [port]   Serves the app to THIS computer only (127.0.0.1).
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.bin': 'application/octet-stream', '.json': 'application/json', '.mjs': 'text/javascript', '.webmanifest': 'application/manifest+json' };
module.exports = port => new Promise(ok => {
  const s = http.createServer((q, r) => {
    let f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f.endsWith('/')) f += 'index.html';
    const p = path.join(root, f);
    if (!p.startsWith(root + path.sep) || p.includes('.git') || !TYPES[path.extname(p)] || !fs.existsSync(p)) { r.writeHead(404); return r.end(); }
    const size = fs.statSync(p).size, m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || ''), h = { 'content-type': TYPES[path.extname(p)], 'accept-ranges': 'bytes' }; // video needs byte ranges, like a real web host
        if (m && (m[1] || m[2])) { const a = m[1] ? +m[1] : size - +m[2], z = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1; r.writeHead(206, { ...h, 'content-range': `bytes ${a}-${z}/${size}`, 'content-length': z - a + 1 }); return fs.createReadStream(p, { start: a, end: z }).pipe(r); }
        r.writeHead(200, { ...h, 'content-length': size }); fs.createReadStream(p).pipe(r);
  });
  s.listen(port, '127.0.0.1', () => ok(s));
});
if (require.main === module) module.exports(+process.argv[2] || 8090).then(s => console.log('http://127.0.0.1:' + s.address().port));
