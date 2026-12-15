/* Home Base offline cache. Bump VERSION whenever any file changes so phones pick up the update.
   Your saved jobs and clients live in the phone's app storage, not in this cache, so updates never touch them. */
const VERSION = 'hb-1.1.2';
const FILES = ['./', './index.html', './app.css', './app.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];
const KIND = { '.js': 'javascript', '.css': 'css', '.png': 'image', '.webmanifest': 'json' };
/* Only accept real app files. If the site answers with a sign-in or error page, keep the old version. */
async function fetchGood(path) {
  const res = await fetch(new Request(path, { cache: 'reload' }));
  if (!res.ok || res.redirected) throw new Error('bad response for ' + path);
  const type = res.headers.get('content-type') || '';
  const ext = Object.keys(KIND).find(e => path.endsWith(e));
  if (ext && !type.includes(KIND[ext]) && !(ext === '.webmanifest' && type.includes('manifest'))) throw new Error('wrong file type for ' + path);
  if (!ext) { const text = await res.clone().text(); if (!text.includes('Spring Cleaning home base')) throw new Error('not the app page'); }
  return res;
}
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const pairs = await Promise.all(FILES.map(async f => [f, await fetchGood(f)]));
    const c = await caches.open(VERSION);
    await Promise.all(pairs.map(([f, r]) => c.put(f, r)));
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html').then(r => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
