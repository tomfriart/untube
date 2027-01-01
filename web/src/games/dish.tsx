/** What the dishes share: who asked for it with the order, and the things one does with a finger besides carrying. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { nth } from '../kids/looks'
import { PAIR, type Ask } from './cooking'
import { Tick } from './Food'
import type { Area, Point } from './lay'
import { at, type useLater } from './parts'
import { useClicks, useEvery, useNow } from './scene'
import type { Words } from './words'
import './dish.css'

type Later = ReturnType<typeof useLater>
export const boxed = ({ x, y, w, h }: Area) => ({ left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
export const middleOf = (a: Area): Point => ({ x: a.x + a.w / 2, y: a.y + a.h / 2 })
export const around = (p: Point, w: number, h = w): Area => ({ x: p.x - w / 2, y: p.y - h / 2, w, h })
/** Close enough to a place to count as on it. */
export const over = ({ x, y }: Point, a: Area, more = 24) => x > a.x - more && x < a.x + a.w + more && y > a.y - more && y < a.y + a.h + more

/** What somebody would like, with who asks for it. */
export function Order({ k, cell, no, glad, who, children }: { k: { card: Area; guest: (Point & { size: number }) | null }; cell?: number; no: boolean; glad: boolean; who: number; children: ComponentChildren }) {
  return <>
    <div class={`g-order${no ? ' g-no' : ''}`} data-tail={k.guest ? k.guest.x > k.card.x + k.card.w ? 'right' : 'down' : undefined} style={{ ...boxed(k.card), ...(cell && { '--cell': `${cell}px` }) }}>{children}</div>
    {k.guest && <span class="g-guest" style={{ ...at(k.guest, k.guest.size), '--figure': `${k.guest.size * .9}px` }}><Figure look={nth(who)} glad={glad} /></span>}
  </>
}
export const Counted = ({ a, w, children, tick }: { a: Ask; w: Words; children: ComponentChildren; tick?: boolean | undefined }) => <span class="g-counted" role="img" aria-label={`${w.food[a.food]}: ${a.n}`} style={{ width: `calc(var(--cell) * ${PAIR})` }}>{children}<b>{a.n}</b>{tick && <Tick />}</span>
/** The back of a recipe that turned over: a tap shows it again. */
export const Peek = ({ w, onLook }: { w: Words; onLook: () => void }) => <button type="button" class="g-peek" aria-label={w.cooking.look} onClick={onLook}><svg viewBox="0 0 110 80" aria-hidden="true"><path d="M5 40Q55-14 105 40 55 94 5 40z" fill="#fff" stroke="#0e2350" stroke-width="7" stroke-linejoin="round" /><circle cx="55" cy="40" r="17" fill="#0e2350" /></svg></button>
const AGAIN = 3000, SHAKES = 450, SHOWS = 2200
/** Whether the recipe can be seen: it turns over after so many milliseconds, 0 is never. */
export function useHides(ms: number, later: Later) { const [open, setOpen] = useState(true); useEffect(() => { if (ms) later.after(ms, () => setOpen(false), true) }, []); return [open, () => { setOpen(true); later.after(AGAIN, () => setOpen(false), true) }] as const }
/** The card shakes its head. Gives whether it began now. */
export function useNo(later: Later) { const [no, setNo] = useState(false), now = useRef(false); return [no, () => { if (now.current) return false; now.current = true; setNo(true); later.after(SHAKES, () => { now.current = false; setNo(false) }, true); return true }] as const }
/** For a finger that taps where a tap does nothing: the hand shows for a moment how it goes. */
export function useAsk(later: Later) { const [asks, setAsks] = useState<{ from: Point; to?: Point } | null>(null), n = useRef(0); return [asks, (from: Point, to?: Point) => { const mine = ++n.current; setAsks({ from, ...(to && { to }) }); later.after(SHOWS, () => { if (n.current === mine) setAsks(null) }, true) }] as const }

/** Less is a finger that does not hold still. */
const MOVES = 7
interface Rubbed { at: Area; label: string; /** So many pixels to and fro is all of it. */ far: number; /** So much of it is a tap. */ tap?: number; onPart: (part: number) => void; /** Instead of a tap, when a tap is not enough. */ onStill?: (() => void) | undefined; off?: boolean; kind?: string; children?: ComponentChildren }
/** A place in which a finger goes to and fro. */
export function Rub({ at: a, label, far, tap = .2, onPart, onStill, off, kind = '', children }: Rubbed) {
  const last = useRef<{ id: number; x: number; y: number; far: number } | null>(null), clicks = useClicks()
  return <button type="button" data-one="" class={`ck-rub ${kind}`} aria-label={label} disabled={off} style={boxed(a)}
    onPointerDown={e => { if (e.button || last.current) return; last.current = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; e.currentTarget.setPointerCapture?.(e.pointerId) }}
    onPointerMove={e => { const l = last.current; if (l?.id !== e.pointerId) return; const d = Math.hypot(e.clientX - l.x, e.clientY - l.y), was = l.far; l.x = e.clientX; l.y = e.clientY; l.far += d; if (l.far > MOVES) onPart((was > MOVES ? d : l.far) / far) }}
    onPointerUp={e => { const l = last.current; if (l?.id !== e.pointerId) return; last.current = null; clicks.mark(e.currentTarget); if (l.far <= MOVES) if (onStill) onStill(); else onPart(tap) }}
    onPointerCancel={e => { if (last.current?.id === e.pointerId) last.current = null }}
    onClick={e => { if (clicks.free(e.currentTarget)) onPart(tap) }}>{children}</button>
}
interface Held { at: Point; size: number; label: string; /** A tap will not do: it is held until the ring is full. Letting go keeps what there is. */ hands: boolean; seconds?: number; onFull: () => void; /** While it is held. */ onHold?: (on: boolean) => void; /** It asks for a finger. */ calls?: boolean; kind?: string; children: ComponentChildren }
const TICK = 60
/** A button that works for as long as it is held. */
export function Hold({ at: p, size, label, hands, seconds = 1.8, onFull, onHold, calls, kind = '', children }: Held) {
  const [part, now, setPart] = useNow(0), [on, setOn] = useState(false), clicks = useClicks(), hold = (is: boolean) => { setOn(is); onHold?.(is) }
  const add = (by: number) => { if (now.current >= 1) return; setPart(Math.min(1, now.current + by)); if (now.current >= 1) { hold(false); onFull() } }
  useEvery(TICK, () => add(TICK / 1000 / seconds), on)
  const off = (e: PointerEvent) => { clicks.mark(e.currentTarget); if (!on) return; hold(false); if (!hands && e.type === 'pointerup') add(1) }
  return <button type="button" class={`ck-hold ${kind}`} data-calls={calls ? '' : undefined} aria-label={label} style={{ ...at(p, size), '--part': part }} onPointerDown={e => { if (e.button || part >= 1) return; e.currentTarget.setPointerCapture?.(e.pointerId); hold(true) }} onPointerUp={off} onPointerCancel={off} onClick={e => { if (clicks.free(e.currentTarget)) add(1) }}>{children}</button>
}
export const Fire = () => <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6c6 22 32 28 32 56a32 32 0 0 1-64 0c0-14 8-20 12-30 6 4 8 8 10 14 8-10 12-24 10-40z" fill="#ff8a2b" /><path d="M50 50c4 12 16 14 16 26a16 16 0 0 1-32 0c0-12 12-14 16-26z" fill="#ffcb2e" /></svg>
