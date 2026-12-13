/* Swordsman Web service worker
 * - Precache core shell.
 * - Cache-first for same-origin assets.
 * - New versions auto-activate when the page says it's safe (no mid-game disruption).
 */
const CACHE = 'swordsman-pwa-v28';
const CORE = [
  './',
  './index.html',
  './install.html',
  './menu.html',
  './css/style.css',
  './js/appearance.js',
  './js/multiplayer.js',
  './js/audio.js',
  './js/menu.js',
  './js/game.js',
  './assets/audio/sword-swing.wav',
  './assets/audio/slime-hit-1.ogg',
  './assets/audio/slime-hit-2.ogg',
  './assets/audio/footstep.ogg',
  './assets/audio/knife_slice.ogg',
  './assets/audio/knife_slice_2.ogg',
  './assets/audio/chop.ogg',
  './assets/audio/handle_coins.ogg',
  './assets/audio/handle_coins_2.ogg',
  './assets/sprites/monster/skeleton/boss/idle/0.png',
  './assets/sprites/monster/skeleton/boss/idle/1.png',
  './assets/sprites/monster/skeleton/boss/idle/2.png',
  './assets/sprites/monster/skeleton/boss/idle/3.png',
  './assets/sprites/monster/skeleton/boss/cast/0.png',
  './assets/sprites/monster/skeleton/boss/cast/1.png',
  './assets/sprites/monster/skeleton/boss/cast/2.png',
  './assets/sprites/monster/skeleton/boss/cast/3.png',
  './assets/sprites/monster/skeleton/boss/cast/4.png',
  './assets/sprites/monster/skeleton/boss/cast/5.png',
  './assets/sprites/monster/skeleton/boss/lightning/0.png',
  './assets/sprites/monster/skeleton/boss/lightning/1.png',
  './assets/sprites/monster/skeleton/boss/lightning/2.png',
  './assets/sprites/monster/skeleton/boss/lightning/3.png',
  './assets/sprites/monster/skeleton/boss/lightning/4.png',
  './assets/sprites/monster/skeleton/boss/lightning/5.png',
  './assets/sprites/monster/skeleton/boss/beam/0.png',
  './assets/sprites/monster/skeleton/boss/beam/1.png',
  './assets/sprites/monster/skeleton/boss/beam/2.png',
  './assets/sprites/monster/skeleton/boss/beam/3.png',
  './assets/sprites/monster/skeleton/boss/beam/4.png',
  './assets/sprites/monster/skeleton/boss/beam/5.png',
  './assets/manifest.js',
  './assets/menu/frames.js',
  './manifest.webmanifest',
  './assets/icons/icon-64.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(CORE.map((url) =>
      cache.add(new Request(url, { cache: 'reload' }))
    ));
    // Do NOT skipWaiting here. The page will ask us to activate only when safe.
  })());
});

self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (data && data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isNavigation = req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html');

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);

    if (isNavigation) {
      // Network-first for HTML so users get fresh shell when online.
      try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      } catch (_) {
        const cached = await cache.match(req, { ignoreSearch: true }) ||
          await cache.match('./index.html', { ignoreSearch: true });
        if (cached) return cached;
        throw _;
      }
    }

    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) {
      // Update in background for next time.
      event.waitUntil(fetch(req).then((res) => {
        if (res && res.ok) cache.put(req, res.clone());
      }).catch(() => {}));
      return cached;
    }
    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      const fallback = await cache.match('./index.html', { ignoreSearch: true });
      if (fallback) return fallback;
      throw err;
    }
  })());
});
