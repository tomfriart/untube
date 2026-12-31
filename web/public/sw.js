/* Keeps the interface itself available without a connection. Data and videos
   (/api/, /media/) are never stored here. */
const CACHE = 'untube-2'
const PAGE = '/'

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.add(new Request(PAGE, { cache: 'reload' }))).catch(() => {}))
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  // Also removes what version 1 kept ("untube-shell-…"), so nobody stays on it.
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(n => n.startsWith('untube-') && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()))
})

const keep = (key, answer) => {
  const copy = answer.clone()
  return caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {})
}

self.addEventListener('fetch', event => {
  const { request } = event, url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate' && !/^\/(api|media|healthz|signed-in|together)/.test(url.pathname)) {
    // The newest page when there is a connection, the kept one when there is not.
    event.respondWith(fetch(request).then(r => {
      if (r.ok && (r.headers.get('Content-Type') || '').includes('text/html')) event.waitUntil(keep(PAGE, r))
      return r
    }).catch(async () => (await caches.match(PAGE)) || Response.error()))
  } else if (url.pathname.startsWith('/assets/')) {
    // These names change with their content, so a kept one is always right.
    event.respondWith(caches.match(request).then(hit => hit || fetch(request).then(r => {
      if (r.ok) event.waitUntil(keep(request, r).then(tidy))
      return r
    })))
  }
})

/* Old files pile up with every update; keep only the newest ones. */
const MOST = 120
async function tidy() {
  const cache = await caches.open(CACHE), all = (await cache.keys()).filter(r => new URL(r.url).pathname.startsWith('/assets/'))
  await Promise.all(all.slice(0, Math.max(0, all.length - MOST)).map(r => cache.delete(r)))
}
