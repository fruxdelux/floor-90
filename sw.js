// Keeps the whole app on the phone. Change VERSION whenever any file changes, so phones fetch the new one.
const VERSION = 'floor90-5';
const FILES = ['./', 'index.html', 'style.css', 'exercises.js', 'program.js', 'figures.js', 'body-skel.js', 'body.js', 'poses.js', 'man.js', 'flat.js', 'motion.js', 'man/man.bin', 'music.js', 'voice/clips.js', 'guide.js', 'coach.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'voice/clips.bin', 'music/track-1-work.m4a', 'music/track-1-rest.m4a', 'music/track-2-work.m4a', 'music/track-2-rest.m4a', 'music/cue-down.m4a', 'music/cue-up.m4a', 'music/cue-go.m4a'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('floor90-') && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('index.html')) || fetch(e.request)));
});
