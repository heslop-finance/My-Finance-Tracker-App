// Offline support for the app shell only. Bank replies are never cached.
// v2: replaces finance-tracker-v1, which cached bank replies; activate deletes it.
const CACHE = 'finance-tracker-v2';
const PAGE = '/';

// Only successful, same-origin replies may be stored.
const cacheable = res => res && res.ok && res.type === 'basic' && !res.redirected;
const isHtml = res => (res.headers.get('content-type') || '').includes('text/html');

// Netlify answers a missing file with index.html (200), so an HTML reply isn't a real asset.
const storeAsset = async (cache, req, res) => {
  if (cacheable(res) && !isHtml(res)) await cache.put(req, res);
};

// Store the page after the built files it needs, so the cached page always opens offline.
const storePage = async res => {
  const cache = await caches.open(CACHE);
  const html = await res.clone().text();
  const assets = [...new Set(html.match(/\/assets\/[^"'\s)]+/g) || [])];
  for (const path of assets) {
    if (await cache.match(path)) continue;
    await storeAsset(cache, path, await fetch(path));
    if (!(await cache.match(path))) return;
  }
  await cache.put(PAGE, res);
};

self.addEventListener('install', e => {
  e.waitUntil(
    fetch(PAGE)
      .then(res => { if (cacheable(res) && isHtml(res)) return storePage(res); })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/.netlify/')) return;

  // Page loads: network first, cached page only when offline.
  if (request.mode === 'navigate') {
    e.respondWith(
      fetch(request).then(res => {
        if (url.pathname === PAGE && cacheable(res) && isHtml(res)) {
          e.waitUntil(storePage(res.clone()).catch(() => {}));
        }
        return res;
      }).catch(async err => {
        const cached = await caches.match(PAGE);
        if (cached) return cached;
        throw err;
      })
    );
    return;
  }

  // Built files: cache first, because their names change with each build.
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.match(request).then(cached => cached || fetch(request).then(res => {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then(c => storeAsset(c, request, copy)).catch(() => {}));
        return res;
      }))
    );
  }
});
