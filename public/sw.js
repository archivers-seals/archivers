// Keeps the keeper's shell available offline. Never caches the coordinator's answers.
const CACHE = 'shell-v1';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.add('/keep')).catch(() => {})); });
self.addEventListener('activate', (e) => e.waitUntil(Promise.all([self.clients.claim(), caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))])));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (u.pathname.startsWith('/_next/static/')) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })));
  } else if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then((r) => { if (u.pathname === '/keep') { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('/keep', copy)); } return r; }).catch(() => caches.match('/keep')));
  }
});
