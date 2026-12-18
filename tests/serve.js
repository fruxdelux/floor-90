// Run: node tests/serve.js [port]   Serves the app to THIS computer only (127.0.0.1).
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.m4a': 'audio/mp4', '.bin': 'application/octet-stream', '.json': 'application/json', '.mjs': 'text/javascript', '.webmanifest': 'application/manifest+json' };
module.exports = port => new Promise(ok => {
  const s = http.createServer((q, r) => {
    let f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f.endsWith('/')) f += 'index.html';
    const p = path.join(root, f);
    if (!p.startsWith(root + path.sep) || p.includes('.git') || !TYPES[path.extname(p)] || !fs.existsSync(p)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(p)] }); fs.createReadStream(p).pipe(r);
  });
  s.listen(port, '127.0.0.1', () => ok(s));
});
if (require.main === module) module.exports(+process.argv[2] || 8090).then(s => console.log('http://127.0.0.1:' + s.address().port));
