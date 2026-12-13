// Card motion for the video grids: rejected and deleted cards animate out or
// into the grey "Deleted" card, the cards around them slide into place, and
// freshly downloaded videos unblur. Everything works on the DOM after React
// has rendered, so callers only say which video changed and how.
import { flushSync } from 'react-dom'

const ARRIVAL_TTL_MS = 10000
const SLIDE_MS = 500
const RED = 'rgba(239, 68, 68, 0.9)'
const RED_OFF = 'rgba(239, 68, 68, 0)'

const arrivals = new Map()

const reducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const canAnimate = () => typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function'

const cardsWithId = id => [...document.querySelectorAll('[data-video-id]')].filter(el => el.dataset.videoId === id)

function play(el, frames, options) {
  try {
    return el.animate(frames, options).finished.catch(() => {})
  } catch {
    return Promise.resolve()
  }
}

// Leave animations, played on a clone of the card that has already left the list.
const LEAVE = {
  reject: {
    frames: [
      { opacity: 1, filter: 'grayscale(0) brightness(1)', transform: 'translateY(0)' },
      { opacity: 0, filter: 'grayscale(1) brightness(0.6)', transform: 'translateY(12px)' },
    ],
    duration: 700,
  },
  delete: {
    frames: [
      { opacity: 1, transform: 'scale(1)', filter: 'blur(0)', boxShadow: `0 0 0 2px ${RED}` },
      { offset: 0.3, opacity: 1, transform: 'scale(0.97)', filter: 'blur(0)', boxShadow: `0 0 0 2px ${RED}` },
      { opacity: 0, transform: 'scale(0.85)', filter: 'blur(8px)', boxShadow: `0 0 0 2px ${RED_OFF}` },
    ],
    duration: 600,
  },
}

// The card is still listed after the change (a deleted video shown as a grey
// "Deleted" card): flash red and let the colour drain into the ghost look.
function morph(el, reduced) {
  if (reduced) return play(el, [{ opacity: 0.4 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' })
  const img = el.querySelector('.video-card-thumb img')
  // Only the Re-download overlay fades in; the title just dims with the card.
  const overlay = el.querySelector('.ghost-overlay')
  return Promise.all([
    play(el, [{ boxShadow: `0 0 0 2px ${RED}`, opacity: 1 }, { boxShadow: `0 0 0 2px ${RED_OFF}` }],
      { duration: 800, easing: 'ease-out' }),
    img && play(img, [{ filter: 'grayscale(0) brightness(1)' }, { filter: 'grayscale(1) brightness(1)' }],
      { duration: 800, easing: 'ease-in-out' }),
    overlay && play(overlay, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 300, easing: 'ease-out', fill: 'backwards' }),
  ])
}

// The list a card belongs to: a grid, or the Continue watching row.
const hostOf = el => el.closest('.video-grid, .continue-row') || el.parentNode

// A copy of the card, absolutely positioned over it inside the same list so
// the list's styles still apply, to animate after React has removed it.
function cloneInPlace(el) {
  const host = hostOf(el)
  if (!host) return null
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
  const r = el.getBoundingClientRect()
  const h = host.getBoundingClientRect()
  const c = el.cloneNode(true)
  c.removeAttribute('data-video-id')
  c.setAttribute('aria-hidden', 'true')
  c.classList.add('card-fx-clone')
  Object.assign(c.style, {
    position: 'absolute', margin: '0', pointerEvents: 'none', zIndex: '5',
    left: `${r.left - h.left - host.clientLeft + host.scrollLeft}px`,
    top: `${r.top - h.top - host.clientTop + host.scrollTop}px`,
    width: `${r.width}px`, height: `${r.height}px`,
  })
  host.appendChild(c)
  return c
}

function positions(except) {
  const map = new Map()
  for (const el of document.querySelectorAll('[data-video-id]')) {
    if (!except.has(el)) map.set(el, el.getBoundingClientRect())
  }
  return map
}

// FLIP: cards that moved because of the change glide from where they were.
function slide(before, delay) {
  const moves = []
  for (const [el, was] of before) {
    if (!el.isConnected) continue
    const now = el.getBoundingClientRect()
    const dx = was.left - now.left
    const dy = was.top - now.top
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue
    moves.push(play(el,
      [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
      { duration: SLIDE_MS, delay, easing: 'ease-in-out', fill: 'backwards' }))
  }
  return Promise.all(moves)
}

/**
 * Applies `update` (React state changes for video `id`) and animates the
 * result. `kind` is 'reject' or 'delete'. Cards still on screen after the
 * update morph into their new look; cards that are gone animate out and the
 * cards around them slide into place. Resolves when the motion is done.
 */
export async function animateCardChange(id, kind, update) {
  const targets = cardsWithId(id)
  if (!targets.length || !canAnimate()) {
    flushSync(update)
    return
  }
  const reduced = reducedMotion()
  const before = reduced ? new Map() : positions(new Set(targets))
  const clones = targets.map(cloneInPlace)
  try {
    flushSync(update)
  } catch (e) {
    clones.forEach(c => c?.remove())
    throw e
  }

  // Decide per list: the same video can leave the feed grid while its copy
  // in Continue watching stays, or the other way round.
  const after = cardsWithId(id)
  const work = []
  const survivors = new Set()
  let left = false
  clones.forEach((c, i) => {
    if (!c) return
    const host = hostOf(targets[i]) || c.parentNode
    const kept = after.find(el => host.contains(el))
    if (kept) { survivors.add(kept); c.remove(); return }
    left = true
    const leave = reduced ? { frames: [{ opacity: 1 }, { opacity: 0 }], duration: 400 } : LEAVE[kind]
    work.push(play(c, leave.frames, { duration: leave.duration, easing: 'ease-in', fill: 'forwards' })
      .then(() => c.remove()))
  })
  if (kind === 'delete') survivors.forEach(el => work.push(morph(el, reduced)))
  if (left && !reduced) work.push(slide(before, LEAVE[kind].duration * 0.6))
  await Promise.all(work)
}

/** Remembers videos that just finished downloading, for `takeArrival`. */
export function markArrivals(ids) {
  const now = Date.now()
  for (const id of ids) arrivals.set(id, now)
}

/** True once for a video marked by `markArrivals` in the last 10 seconds. */
export function takeArrival(id) {
  const at = arrivals.get(id)
  if (at === undefined) return false
  arrivals.delete(id)
  return Date.now() - at <= ARRIVAL_TTL_MS
}

/** The new card's thumbnail goes from blurred and dimmed to sharp. */
export function playArrival(cardEl) {
  if (!cardEl || !canAnimate()) return
  const target = cardEl.querySelector('.video-card-thumb img') || cardEl.querySelector('.video-card-thumb') || cardEl
  if (reducedMotion()) {
    play(target, [{ opacity: 0 }, { opacity: 1 }], { duration: 600, easing: 'ease-out' })
    return
  }
  play(target, [{ filter: 'blur(12px) brightness(0.5)' }, { filter: 'blur(0) brightness(1)' }],
    { duration: 1000, easing: 'ease-out' })
}
