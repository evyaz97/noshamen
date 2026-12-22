// Uses the newest version when online, and the saved copy when offline.
const CACHE = 'noshamen';
const HERO = 'https://img.redbull.com/images/c_crop,x_1723,y_0,h_2560,w_1440/c_fill,w_1290,h_2293/q_auto:good,f_webp/redbullcom/2025/6/5/xomkobe2gyp50i8z7kj2/joanna-wietrzyk-hyrox-major-hong-kong-2024';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'exercises.js', 'food.js', 'shame.js', 'sim.js', 'countdown.js', 'surprise.js', 'team.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all([
    c.addAll(FILES),
    c.add(HERO).catch(() => {}),   // the app still works without the photo
  ])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  if (e.request.url === HERO) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const saved = await cache.match(HERO, { ignoreVary: true });
      if (saved) return saved;
      const res = await fetch(e.request);
      if (res.ok) await cache.put(HERO, res.clone());
      return res;
    })());
    return;
  }
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(4000) });
      if (res.ok) await cache.put(e.request, res.clone());
      return res;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  })());
});
