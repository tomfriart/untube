/** Cards that leave, change or arrive, and a thumbnail that grows into the player. */
import { flush } from '../lib/flush'

export type Kind = 'reject' | 'delete' | 'leave'
const RED = 'rgb(239 68 68 / .9)', RED_OFF = 'rgb(239 68 68 / 0)', SLIDE = 450, FRESH = 10_000
const LEAVE: Record<Kind, [Keyframe[], number]> = {
  reject: [[{ opacity: 1, filter: 'grayscale(0) brightness(1)', transform: 'none' }, { opacity: 0, filter: 'grayscale(1) brightness(.6)', transform: 'translateY(12px)' }], 600],
  delete: [[{ opacity: 1, transform: 'scale(1)', filter: 'blur(0)', boxShadow: `0 0 0 2px ${RED}` }, { offset: 0.3, opacity: 1, transform: 'scale(.97)', filter: 'blur(0)', boxShadow: `0 0 0 2px ${RED}` },
    { opacity: 0, transform: 'scale(.85)', filter: 'blur(8px)', boxShadow: `0 0 0 2px ${RED_OFF}` }], 600],
  leave: [[{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.92)' }], 260],
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const able = () => typeof Element.prototype.animate === 'function'
const cards = (id: string) => [...document.querySelectorAll<HTMLElement>('[data-video-id]')].filter(e => e.dataset.videoId === id)
const hostOf = (e: Element) => e.parentElement!
const play = (e: Element, frames: Keyframe[], o: KeyframeAnimationOptions) => e.animate(frames, o).finished.catch(() => {})

/** A copy over the card inside the same list, to animate once the card is gone. */
function copyOf(e: HTMLElement) {
  const host = hostOf(e), r = e.getBoundingClientRect(), h = host.getBoundingClientRect(), c = e.cloneNode(true) as HTMLElement
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
  c.removeAttribute('data-video-id'); c.setAttribute('aria-hidden', 'true'); c.inert = true
  Object.assign(c.style, { position: 'absolute', margin: '0', pointerEvents: 'none', zIndex: '5', left: `${r.left - h.left - host.clientLeft + host.scrollLeft}px`,
    top: `${r.top - h.top - host.clientTop + host.scrollTop}px`, width: `${r.width}px`, height: `${r.height}px` })
  return { host, card: c }
}

/** The card stays, now grey: a red flash, then the colour drains away. */
function drain(e: HTMLElement) {
  const picture = e.querySelector('.th img')
  return Promise.all([play(e, [{ boxShadow: `0 0 0 2px ${RED}` }, { boxShadow: `0 0 0 2px ${RED_OFF}` }], { duration: 800, easing: 'ease-out' }),
    picture && play(picture, [{ filter: 'grayscale(0)', opacity: 1 }, {}], { duration: 800, easing: 'ease-in-out' })])
}

/** Makes a change to video `id` visible: its cards leave or turn grey, and the cards around them slide into the gap. */
export async function changeCard(id: string, kind: Kind, update: () => void) {
  const mine = cards(id)
  if (!mine.length || !able()) { flush(update); return }
  const quiet = calm(), before = new Map<Element, DOMRect>()
  if (!quiet) document.querySelectorAll('[data-video-id]').forEach(e => { if (!mine.includes(e as HTMLElement)) before.set(e, e.getBoundingClientRect()) })
  const copies = mine.map(copyOf)
  flush(update)
  const after = cards(id), work: unknown[] = []
  let gone = false
  copies.forEach(({ host, card }) => {
    const stays = after.find(e => hostOf(e) === host)
    if (stays) { if (kind === 'delete') work.push(quiet ? play(stays, [{ opacity: 0.4 }, { opacity: 1 }], { duration: 400 }) : drain(stays)); return }
    if (!host.isConnected) return
    gone = true
    host.append(card)
    const [frames, duration] = quiet ? [[{ opacity: 1 }, { opacity: 0 }], 300] : LEAVE[kind]
    work.push(play(card, frames, { duration, easing: 'ease-in', fill: 'forwards' }).then(() => card.remove()))
  })
  if (gone) for (const [e, was] of before) {
    if (!e.isConnected) continue
    const now = e.getBoundingClientRect(), x = was.left - now.left, y = was.top - now.top
    if (Math.abs(x) >= 1 || Math.abs(y) >= 1) work.push(play(e, [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: SLIDE, delay: LEAVE[kind][1] * 0.5, easing: 'cubic-bezier(.2,0,0,1)', fill: 'backwards' }))
  }
  await Promise.all(work)
}

const arrivals = new Map<string, number>()
/** Remembers videos whose download just finished, for the first time their card is drawn. */
export const arrived = (ids: string[]) => ids.forEach(id => arrivals.set(id, Date.now()))
export function playArrival(id: string, card: HTMLElement | null) {
  const at = arrivals.get(id), picture = card?.querySelector('.th img')
  arrivals.delete(id)
  if (at === undefined || Date.now() - at > FRESH || !picture || !able()) return
  void (calm() ? play(picture, [{ opacity: 0 }, { opacity: 1 }], { duration: 500 })
    : play(picture, [{ filter: 'blur(12px) brightness(.5)' }, { filter: 'blur(0) brightness(1)' }], { duration: 1000, easing: 'ease-out' }))
}

let launched: { id: string; from: DOMRect; at: number } | undefined
/** Called when a video is opened from its thumbnail. */
export const launch = (id: string, thumb: Element | null | undefined) => { launched = thumb ? { id, from: thumb.getBoundingClientRect(), at: Date.now() } : undefined }
/** The player starts where the thumbnail was. */
export function land(id: string, player: HTMLElement) {
  const l = launched
  launched = undefined
  if (!l || l.id !== id || Date.now() - l.at > 3000 || calm() || !able() || !l.from.width) return
  const to = player.getBoundingClientRect()
  if (!to.width) return
  void play(player, [{ transformOrigin: '0 0', transform: `translate(${l.from.left - to.left}px, ${l.from.top - to.top}px) scale(${l.from.width / to.width}, ${l.from.height / to.height})` },
    { transformOrigin: '0 0', transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,0,0,1)' })
}
