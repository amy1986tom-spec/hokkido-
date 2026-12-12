/* Hokkaido 7-Day Trip Guide — Offline Service Worker */
const CACHE_NAME = 'hokkaido-2026-v2';
const CORE_ASSETS = ['./', './index.html'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache live weather or live exchange rate APIs (page caches them in localStorage)
  if (
    url.hostname.includes('open-meteo.com') ||
    url.hostname.includes('jma.go.jp') ||
    url.hostname.includes('er-api.com') ||
    url.hostname.includes('frankfurter.app') ||
    url.hostname.includes('jsdelivr.net')
  ) {
    return;
  }

  // Same-origin navigation & HTML: Network-first with 2.5s timeout, fallback to cache
  if (url.origin === self.location.origin) {
    event.respondWith(
      new Promise((resolve) => {
        let settled = false;
        const fallback = () => {
          if (settled) return;
          settled = true;
          caches.match(req, { ignoreSearch: true })
            .then((hit) => hit || caches.match('./index.html') || caches.match('./'))
            .then((res) => resolve(res || new Response('目前離線，請先於有網路時開啟過一次首頁。', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' }
            })));
        };
        const timer = setTimeout(fallback, 2500);
        fetch(req).then((res) => {
          clearTimeout(timer);
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          if (!settled) {
            settled = true;
            resolve(res);
          }
        }).catch(() => {
          clearTimeout(timer);
          fallback();
        });
      })
    );
    return;
  }

  // Google Fonts: Cache-first so custom font also works offline once visited
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.match(req).then((cached) => {
        const net = fetch(req).then((res) => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => cached);
        return cached || net;
      })
    );
  }
});
