/** After so many milliseconds a picture that failed is asked for again; after the last time its place stays empty. */
const AFTER = [2000, 8000]
/** So often one looks for pictures that stay half loaded. */
const LOOK = 10_000

const tries = new WeakMap<HTMLImageElement, { of: string; n: number }>()
const mine = (src: string | null): src is string => !!src && (src.startsWith('/') || src.startsWith(`${location.origin}/`))
/** What this place should show, without the mark of asking again. */
const plain = (src: string) => src.replace(/[?&]again=\d+$/, '')

/** The connection breaks, or a phone puts the app to sleep, while pictures are coming in: iOS then leaves them out, or half drawn.
    Every picture of UnTube itself is asked for again, at another address, so that no half one from a cache comes back. */
export function again(): () => void {
  const waiting = new Set<HTMLImageElement>(), timers = new Set<ReturnType<typeof setTimeout>>()
  const count = (i: HTMLImageElement, src: string) => { const t = tries.get(i), of = plain(src); return t?.of === of ? t : { of, n: 0 } }
  const ask = (i: HTMLImageElement, src: string) => {
    if (!i.isConnected || i.getAttribute('src') !== src) return
    const t = count(i, src); tries.set(i, { of: t.of, n: t.n + 1 })
    i.setAttribute('src', `${t.of}${t.of.includes('?') ? '&' : '?'}again=${t.n + 1}`)
  }
  const later = (i: HTMLImageElement, src: string) => { const timer = setTimeout(() => { timers.delete(timer); if (navigator.onLine) ask(i, src); else waiting.add(i) }, AFTER[count(i, src).n]); timers.add(timer) }
  // On the way down, before the place itself hears of it and hides the picture.
  const failed = (e: Event) => {
    const i = e.target, src = i instanceof HTMLImageElement ? i.getAttribute('src') : null
    if (!(i instanceof HTMLImageElement) || !mine(src) || count(i, src).n >= AFTER.length) return
    e.stopImmediatePropagation(); if (navigator.onLine) later(i, src); else waiting.add(i)
  }
  const back = () => { for (const i of waiting) { const src = i.getAttribute('src'); if (mine(src)) later(i, src) } waiting.clear() }
  let half = new Map<HTMLImageElement, string>()
  const look = setInterval(() => {
    if (document.hidden || !navigator.onLine) return
    const now = new Map<HTMLImageElement, string>()
    for (const i of document.images) {
      const src = i.getAttribute('src'); if (i.complete || !mine(src) || count(i, src).n >= AFTER.length) continue
      const at = i.getBoundingClientRect(); if (!at.width || at.bottom < 0 || at.top > innerHeight || at.right < 0 || at.left > innerWidth) continue
      if (half.get(i) === src) ask(i, src); else now.set(i, src)
    }
    half = now
  }, LOOK)
  document.addEventListener('error', failed, true); addEventListener('online', back)
  return () => { clearInterval(look); timers.forEach(clearTimeout); document.removeEventListener('error', failed, true); removeEventListener('online', back) }
}
