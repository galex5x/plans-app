// Changing any precached file requires a new revision. See tools/revision.mjs.
const REVISION = '266a26fca4cd7b84';
const SCOPE = self.registration.scope;
const PREFIX = 'plans-shell:' + SCOPE + '|';
const CACHE = PREFIX + REVISION;
const ASSETS = [
  './index.html',
  './styles.css',
  './app.js',
  './lib/backup.js',
  './lib/calendar.js',
  './lib/strings.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];
const urls = new Set(ASSETS.map(ref => new URL(ref, SCOPE).href));
const entry = new URL('./index.html', SCOPE).href;

self.addEventListener('install', event => {
  // A failed download leaves the old worker active. Allow open tabs to finish
  // on one complete version instead of mixing modules from different builds.
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll([...urls].map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // ?demo=1 and ?lang=en use the exact same shell as the main entry.
  if (request.mode === 'navigate') url.search = '';
  const key = request.mode === 'navigate' && url.href === SCOPE ? entry : url.href;
  if (!urls.has(key)) return;
  event.respondWith((async () => {
    try {
      const match = await (await caches.open(CACHE)).match(key);
      if (match) return match;
    } catch { /* The browser may have evicted storage. Prefer a live response. */ }
    return fetch(request);
  })());
});
