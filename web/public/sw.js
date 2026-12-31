/* Keeps the interface itself available without a connection, and pictures for as
   long as the server says. Data and videos (/api/, /media/) are never stored here. */
const CACHE = 'untube-2', PICTURES = 'untube-pictures-1' // src/lib/images.ts empties the second when somebody signs out
const PAGE = '/'

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.add(new Request(PAGE, { cache: 'reload' }))).catch(() => {}))
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  // Also removes what version 1 kept ("untube-shell-…"), so nobody stays on it.
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(n => n.startsWith('untube-') && n !== CACHE && n !== PICTURES).map(n => caches.delete(n))))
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
  } else if (request.destination === 'image' && url.pathname.startsWith('/api/')) event.respondWith(picture(event))
})

/* Not every browser keeps pictures by itself: an iPhone asked for all of them, 15 MB, each time UnTube was opened. */
const AGAIN = /[?&]again=\d+$/ // src/lib/again.ts asks once more
const lasts = r => { const how = r.headers.get('Cache-Control') || ''; return /no-store/.test(how) ? 0 : Number((/max-age=(\d+)/.exec(how) || [])[1] || 0) }

async function picture(event) {
  const { request } = event, key = request.url.replace(AGAIN, ''), cache = await caches.open(PICTURES).catch(() => null)
  const had = key === request.url && cache && await cache.match(key).catch(() => null)
  if (!had) return ask(event, request, cache, key)
  if (Date.now() - Number(had.headers.get('X-Kept')) > lasts(had) * 1000) event.waitUntil(ask(event, new Request(key, { cache: 'no-cache' }), cache, key).catch(() => {}))
  return had
}

/* Whole or not at all: while a picture comes in a browser draws the half of it, and Firefox leaves one that broke off like that. */
async function ask(event, request, cache, key) {
  const r = await fetch(request)
  if (!r.ok) {
    if ([401, 403, 404].includes(r.status) && cache) await cache.delete(key).catch(() => {})
    return r
  }
  const body = await r.arrayBuffer(), long = r.headers.get('Content-Length'), headers = new Headers(r.headers)
  if (long && !r.headers.get('Content-Encoding') && body.byteLength !== Number(long)) return Response.error()
  headers.set('X-Kept', Date.now())
  if (cache && lasts(r) > 0) event.waitUntil(cache.put(key, new Response(body, { headers })).then(() => fewer(cache)).catch(() => {}))
  return new Response(body, { headers })
}

const MOST_PICTURES = 1500
let put = 0
/* Counting them takes a while, so not after each one. */
async function fewer(cache) {
  if (put++ % 50) return
  const all = await cache.keys()
  await Promise.all(all.slice(0, Math.max(0, all.length - MOST_PICTURES)).map(r => cache.delete(r)))
}

/* Old files pile up with every update; keep only the newest ones. */
const MOST = 120
async function tidy() {
  const cache = await caches.open(CACHE), all = (await cache.keys()).filter(r => new URL(r.url).pathname.startsWith('/assets/'))
  await Promise.all(all.slice(0, Math.max(0, all.length - MOST)).map(r => cache.delete(r)))
}
