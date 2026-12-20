/* Home Base offline cache. Bump VERSION whenever any file changes so phones pick up the update,
   and put the same number in app.js and version.json.
   Your saved jobs and clients live in the phone's app storage, not in this cache, so updates never touch them. */
const VERSION = 'hb-1.18.0';
/* The app can't run without CORE, so an update only installs if they all load. EXTRA files are nice to have. */
const CORE = ['./', './index.html', './app.css', './car.js', './schedule.js', './tools.js', './handoff-round2.js', './supplies.js', './app.js'];
const EXTRA = ['./manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];
const KIND = { '.js': 'javascript', '.css': 'css', '.png': 'image', '.webmanifest': 'json' };
/* Only accept real app files. If the site answers with a sign-in or error page, keep the old version. */
async function fetchGood(path) {
  let res = await fetch(new Request(path, { cache: 'reload' }));
  if (!res.ok) throw new Error('bad response for ' + path);
  /* Some hosts send /index.html on to / . That's fine as long as it stays on this site,
     but Safari won't show a page the offline copy got through a redirect, so keep a plain copy. */
  if (res.redirected) {
    if (new URL(res.url).origin !== location.origin) throw new Error('left the site for ' + path);
    res = new Response(await res.blob(), { status: 200, statusText: 'OK', headers: res.headers });
  }
  const type = res.headers.get('content-type') || '';
  const ext = Object.keys(KIND).find(e => path.endsWith(e));
  if (ext && !type.includes(KIND[ext]) && !(ext === '.webmanifest' && type.includes('manifest'))) throw new Error('wrong file type for ' + path);
  if (!ext) { const text = await res.clone().text(); if (!text.includes('Spring Cleaning home base')) throw new Error('not the app page'); }
  return res;
}
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const pairs = await Promise.all(CORE.map(async f => [f, await fetchGood(f)]));
    const extra = await Promise.allSettled(EXTRA.map(async f => [f, await fetchGood(f)]));
    const c = await caches.open(VERSION);
    await Promise.all([...pairs, ...extra.filter(x => x.status === 'fulfilled').map(x => x.value)].map(([f, r]) => c.put(f, r)));
    /* Take over right away, so a phone or browser stuck on an older version moves to this one. */
    await self.skipWaiting();
  })());
});
/* Pages from 1.3.1 on answer 'hb-here' and reload themselves when it's safe.
   Older pages that don't answer (like the very first version, which never reloads) get reopened. */
const answered = new Set();
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    /* GitHub Pages shares one address across your apps, so only clear Home Base's own old caches. */
    await Promise.all(keys.filter(k => k.startsWith('hb-') && k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
    const wins = await self.clients.matchAll({ type: 'window' });
    wins.forEach(w => { try { w.postMessage('hb-hello'); } catch (err) {} });
    await new Promise(r => setTimeout(r, 2000));
    await Promise.all(wins.filter(w => !answered.has(w.id) && w.navigate).map(w => w.navigate(w.url).catch(() => {})));
  })());
});
self.addEventListener('message', e => {
  if (e.data === 'skip') self.skipWaiting();
  if (e.data === 'hb-here' && e.source) answered.add(e.source.id);
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  /* version.json always comes from the site, so the app can tell when it's behind */
  if (new URL(req.url).pathname.endsWith('/version.json')) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html').then(r => r || caches.match('./')).then(r => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
