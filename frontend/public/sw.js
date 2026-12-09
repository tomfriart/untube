/* UnTube app-shell service worker. Media and API stay network-only. */
const CACHE = 'untube-shell-v2'
const SHELL = ['/', '/manifest.json', '/apple-touch-icon.png']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}))
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/') ||
      url.pathname.startsWith('/healthz')) return

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(r => {
        const copy = r.clone()
        caches.open(CACHE).then(c => c.put('/', copy)).catch(() => {})
        return r
      }).catch(() => caches.match('/'))
    )
    return
  }

  event.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(r => {
      if (r.ok && (url.pathname.startsWith('/assets/') || url.pathname === '/manifest.json')) {
        const copy = r.clone()
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {})
      }
      return r
    }))
  )
})
