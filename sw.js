// Keeps the whole app on the phone. Change VERSION whenever any file changes, so phones fetch the new one.
const VERSION = 'floor90-6.3.1';
const FILES = ['./', 'index.html', 'style.css', 'exercises.js', 'program.js', 'figures.js', 'body-skel.js', 'body.js', 'poses.js', 'man.js', 'flat.js', 'motion.js', 'man/man.bin', 'media.js', 'media/slots.json', 'intro.js', 'music.js', 'voice/clips.js', 'guide.js', 'coach.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'voice/clips.bin', 'music/track-1-work.m4a', 'music/track-1-rest.m4a', 'music/track-2-work.m4a', 'music/track-2-rest.m4a', 'music/cue-down.m4a', 'music/cue-up.m4a', 'music/cue-go.m4a'];
// The clips and sounds that have been delivered are listed in media/slots.json: they are kept for offline use too (a list entry without a file is ignored). See media.js.
const slotFiles = j => [...(j.clips || []).map(n => `clips/${n}.mp4`), ...(j.audio || []).map(n => `audio/${n}.m4a`), ...(j.jingles || []).map(n => `jingles/${n}`)].filter(f => /^(clips|audio)\/[a-z-]+\.(mp4|m4a)$|^jingles\/(am|pm)-start-jingle\.(m4a|mp3|ogg|wav)$/.test(f));
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(async c => { await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))); try { const j = await (await c.match('media/slots.json')).json(); await Promise.all(slotFiles(j).map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => {}))); } catch (e) { /* no list, no extra files */ } }).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('floor90-') && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('index.html')) || fetch(e.request)));
});
