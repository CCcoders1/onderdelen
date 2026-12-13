// Service worker: app en gegevens offline (vooraf in de cache); foto's worden bij eerste keer bekijken bewaard.
const VERSION = 'onderdelen-v0.6.4-voorraad';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './css/app.css', './js/app.js', './css/app.css?v=0.6.4', './js/app.js?v=0.6.4',
  './data/sisu/sisu-book.json', './data/sisu/sisu-parts.json', './data/inventaris.json', './data/review-test.json', './data/deutz/deutz-book.json', './data/deutz/deutz-parts.json', './data/inventaris-records.json', './data/matching-trial.json', './data/voorraad.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k.startsWith('onderdelen-')).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Gedrukte index (komt later van Data Merger Bot): eerst netwerk, zodat een nieuw of bijgewerkt bestand meteen gebruikt wordt.
  if (new URL(req.url).pathname.includes('/data/index-search/')) { e.respondWith(fetch(req).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(VERSION).then((c) => c.put(req, cp)); } return res; }).catch(() => caches.match(req).then((h) => h || Response.error()))); return; }
  if (req.mode === 'navigate') { e.respondWith(caches.match('./index.html').then((h) => h || fetch(req))); return; }
  e.respondWith(caches.open(VERSION).then((c) => c.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }))));
});
