/** After so many milliseconds a picture that failed is asked for again; after the last time its place stays empty, until the device wakes up or is online again. */
const AFTER = [2000, 8000, 30_000]
/** So often one looks for pictures that stay half loaded. */
const LOOK = 10_000
/** So long nothing at all may come in before one begins anew: on a slow line that throws away what is there already. After the device slept nothing comes any more. */
const PATIENCE = 40_000, AWAKE = 10_000

const tries = new WeakMap<HTMLImageElement, { of: string; n: number }>()
const mine = (src: string | null): src is string => !!src && (src.startsWith('/') || src.startsWith(`${location.origin}/`))
/** What this place should show, without the mark of asking again. */
const plain = (src: string) => src.replace(/[?&]again=\d+$/, '')

/** The connection breaks, or a phone puts the app to sleep, while pictures are coming in: iOS then leaves them out, or half drawn.
    Every picture of UnTube itself is asked for again, at another address, so that no half one from a cache comes back.
    One that is whole says so with `data-whole`: until then base.css shows only the colour of its place. */
export function again(): () => void {
  const waiting = new Set<HTMLImageElement>(), lost = new Set<HTMLImageElement>(), timers = new Set<ReturnType<typeof setTimeout>>()
  let moved = 0, woke = 0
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
    if (!(i instanceof HTMLImageElement) || !mine(src)) return
    if (count(i, src).n >= AFTER.length) { lost.add(i); return }
    e.stopImmediatePropagation(); if (navigator.onLine) later(i, src); else waiting.add(i)
  }
  const came = (e: Event) => { if (e.target instanceof HTMLImageElement) { e.target.dataset.whole = ''; moved = Date.now(); lost.delete(e.target) } }
  /** What was given up, once more. Its place hid it. */
  const revive = () => { const all = [...lost]; lost.clear(); for (const i of all) { const src = i.getAttribute('src'); if (i.isConnected && mine(src)) { i.hidden = false; i.style.visibility = ''; ask(i, src) } } }
  const back = () => { for (const i of waiting) { const src = i.getAttribute('src'); if (mine(src)) later(i, src) } waiting.clear(); revive() }
  const wakes = () => { if (document.hidden) return; woke = Date.now(); if (navigator.onLine) revive() }
  let half = new Map<HTMLImageElement, { src: string; since: number }>()
  const look = setInterval(() => {
    if (document.hidden || !navigator.onLine) return
    const now = new Map<HTMLImageElement, { src: string; since: number }>(), at = Date.now()
    for (const i of lost) if (!i.isConnected) lost.delete(i)
    for (const i of document.images) {
      if (i.complete && i.naturalWidth) i.dataset.whole ??= ''
      const src = i.getAttribute('src'); if (i.complete || !mine(src) || count(i, src).n >= AFTER.length) continue
      const b = i.getBoundingClientRect(); if (!b.width || b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth) continue
      const was = half.get(i), since = was?.src === src ? was.since : at
      if (at - Math.max(since, moved, woke) >= (woke > since ? AWAKE : PATIENCE)) ask(i, src); else now.set(i, { src, since })
    }
    half = now
  }, LOOK)
  document.addEventListener('error', failed, true); document.addEventListener('load', came, true); document.addEventListener('visibilitychange', wakes); addEventListener('online', back)
  return () => { clearInterval(look); timers.forEach(clearTimeout); document.removeEventListener('error', failed, true); document.removeEventListener('load', came, true); document.removeEventListener('visibilitychange', wakes); removeEventListener('online', back) }
}
