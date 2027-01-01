/** Something in the pan: it is done on one side, turned with a swipe, done on the other side, and taken out. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { around, boxed, over, Rub } from './dish'
import { inside, type Area, type Point } from './lay'
import { Carry, useEvery, useNow } from './scene'
import { runs, sound } from './sounds'
import { Pan } from './treats-drawn'
import type { Words } from './words'

/** Seconds for one side. */
const COOKS = 1.6, TICK = 80
export interface InPan<T> { what: T; side: 0 | 1; /** How done this side is, from 0 to 1. */ heat: number }
export function useFry<T>(onServe: (what: T) => void) {
  const [fry, now, setFry] = useNow<InPan<T> | null>(null, 'fry'), swiped = useRef(0), hot = !!fry && fry.heat >= 1
  useEvery(TICK, () => { const f = now.current; if (f && f.heat < 1) setFry({ ...f, heat: Math.min(1, f.heat + TICK / 1000 / COOKS) }) }, !!fry && !hot)
  useEffect(() => fry ? runs('fry') : undefined, [!fry])
  return {
    fry, hot, ready: hot && fry.side === 1, busy: () => !!now.current, lay: (what: T) => { swiped.current = 0; setFry({ what, side: 0, heat: 0 }) },
    flip: (by: number) => { const f = now.current; if (!f || f.side || f.heat < 1) return; swiped.current += by; if (swiped.current < 1) return; setFry({ ...f, side: 1, heat: 0 }); sound('swish') },
    serve: () => { const f = now.current; if (!f?.side || f.heat < 1) return; setFry(null); onServe(f.what) },
  }
}
/** The pan in its own place: the middle of what lies in it, how wide that is, and where a finger goes to turn it. */
export function panIn(area: Area) { const all = inside(area, 1), wide = all.w * .56, hob: Point = { x: all.x + all.w * .54, y: all.y + all.w * .46 }; return { all, wide, hob, up: { x: hob.x, y: hob.y - wide * .6 } } }
interface Shown<T> { f: ReturnType<typeof useFry<T>>; pan: ReturnType<typeof panIn>; plate: Area; hands: boolean; w: Words; ask: (from: Point, to?: Point) => void; to: Point; children: (what: T, heat: number) => ComponentChildren }
export function Frying<T>({ f: { fry, hot, ready, flip, serve }, pan: { all, wide, hob, up }, plate, hands, w, ask, to, children }: Shown<T>) {
  return <>
    <span class="ck-pan" aria-hidden="true" style={boxed(all)}><Pan /></span>
    {fry && !ready && <Rub at={around(hob, wide)} far={wide * .8} tap={1} label={w.dish.flip} kind={hot ? 'ck-calls' : ''} onPart={flip} {...(hands && { onStill: () => { if (hot) ask(hob, up) } })}><span key={fry.side} class={`ck-fills${fry.side ? ' ck-turns' : ''}`}>{children(fry.what, fry.side ? 1 : 0)}</span></Rub>}
    {fry && ready && <Carry at={hob} size={wide} label={w.dish.fried} kind="ck-calls" onTap={serve} {...(hands && { onStill: () => ask(hob, to) })} onDrop={p => { if (over(p, plate)) serve() }}>{children(fry.what, 1)}</Carry>}
    {hot && <svg class="ck-pan ck-puffs" viewBox="0 0 100 40" aria-hidden="true" style={boxed({ x: hob.x - wide * .4, y: hob.y - wide * .95, w: wide * .8, h: wide * .32 })}><path d="M30 38c-6-10 6-14 0-26M50 34c-6-10 6-14 0-26M70 38c-6-10 6-14 0-26" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" /></svg>}
  </>
}
