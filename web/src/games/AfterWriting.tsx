/** What comes after the last letter: ducks to count, or a sign for the door with stickers on it. */
import { read, write } from '../lib/storage'
import { says } from './chatter'
import { grid, type Area, type Box, type Point } from './lay'
import { itemsOf, type Sign } from './letters'
import { at, Hand, useLater } from './parts'
import { Written } from './pens'
import { Carry, useClicks, useNow } from './scene'
import { drawing, Thing } from './Thing'
import { THINGS, type ThingName } from './things'
import type { Words } from './words'
import type { Writing } from './writing'

/** How long one looks at the end of it. */
const LOOKS = 1500
/** As many ducks as the number; above ten there are boats with ten of them. */
export function Ducks({ n, box, w, idle, onGood, onSay, onDone }: { n: number; box: Box; w: Words; idle: boolean; onGood: () => void; onSay: (text: string) => void; onDone: () => void }) {
  const boats = n > 10 ? Math.floor(n / 10) : 0, all = Array.from({ length: boats + (boats ? n % 10 : n) }, (_, i) => i < boats ? 10 : 1), [order, now, set] = useNow<number[]>([]), later = useLater(), clicks = useClicks()
  const top = Math.min(130, box.h * .24), area: Area = { x: 14, y: top, w: box.w - 28, h: box.h - top - 14 }, lay = grid(all.length, area), size = Math.min(lay.size * .92, 170), until = (i: number) => order.slice(0, order.indexOf(i) + 1).reduce((s, k) => s + all[k]!, 0), sum = order.reduce((s, k) => s + all[k]!, 0)
  const count = (i: number) => { if (now.current.includes(i)) return; set([...now.current, i]); says('duck'); onGood(); if (now.current.length === all.length) { onSay(w.ducks.all(n)); later.after(LOOKS, onDone) } }
  const next = all.findIndex((_, i) => !order.includes(i))
  return (
    <div class="act-all">
      <b class="act-total" aria-live="polite" style={{ height: `${top}px`, fontSize: `${top * .8}px` }}>{sum || ''}</b>
      {all.map((of, i) => { const on = order.includes(i); return <button type="button" key={i} class="act-count-me" data-on={on ? '' : undefined} aria-label={of > 1 ? w.ducks.ten : w.thing.duck} style={{ ...at(lay.at(i), size), '--late': `${i * .06}s` }} onPointerUp={e => { clicks.mark(e.currentTarget); count(i) }} onClick={e => { if (clicks.free(e.currentTarget)) count(i) }}>{of > 1 ? <Boat /> : <Thing name="duck" />}{on && <b>{until(i)}</b>}</button> })}
      {idle && next >= 0 && <Hand from={lay.at(next)} />}
    </div>
  )
}
/** Two rows of five in a boat. */
const Boat = () => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true">{Array.from({ length: 10 }, (_, k) => <g key={k} transform={`translate(${(k % 5) * 18 + (k < 5 ? 5 : 9)} ${k < 5 ? 18 : 36}) scale(.2)`}>{drawing('duck')}</g>)}<path d="M4 60h92q-6 30-22 30H26Q10 90 4 60z" fill="#f2543d" /><path d="M10 70h80" stroke="#fff" stroke-width="6" stroke-linecap="round" /></svg>

export interface Stuck { what: ThingName; /** In parts of the sign. */ x: number; y: number }
export interface Hangs { signs: Sign[]; hand: Writing['hand']; stickers: Stuck[] }
const KEY = 'kids_signs', HANDS = ['capitals', 'print', 'joined'], MOST = 24
const known = (v: unknown): v is Hangs => { const s = v as Hangs | null; return !!s && Array.isArray(s.signs) && s.signs.length > 0 && s.signs.every(l => typeof l.sign === 'string' && typeof l.mark === 'string') && HANDS.includes(s.hand) && Array.isArray(s.stickers) && s.stickers.every(t => THINGS.includes(t.what) && Number.isFinite(t.x) && Number.isFinite(t.y)) }
const kept = () => read<Record<string, Hangs>>(KEY, {}, (v): v is Record<string, Hangs> => typeof v === 'object' && v !== null && !Array.isArray(v) && Object.values(v).every(known))
/** The sign of this child, which stays until there is another one. */
export const signFor = (who: number): Hangs | undefined => kept()[who]
export const WIDE = 1.7

/** The board with the name, on its string. */
export const Plate = ({ signs, hand, children }: { signs: Sign[]; hand: Writing['hand']; children?: preact.ComponentChildren }) => <><svg class="act-string" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d="M10 24 50 3l40 21" fill="none" stroke="#fff" stroke-width="2" /><circle cx="50" cy="3" r="2.400" fill="#ffcb2e" /></svg><span class="act-plate"><Written items={itemsOf(signs, hand)} /></span>{children}</>
export const Hung = ({ sign, label }: { sign: Hangs; label: string }) => <div class="act-hung" role="img" aria-label={label}><Plate signs={sign.signs} hand={sign.hand}>{sign.stickers.map((s, i) => <span key={i} class="act-on-it" style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}><Thing name={s.what} /></span>)}</Plate></div>

const SET: ThingName[] = ['ball', 'balloon', 'duck', 'cat', 'car', 'rocket', 'strawberry', 'kite']
/** Where a sticker goes that was only tapped: around the name. */
const SPOTS = [[.1, .16], [.9, .84], [.9, .16], [.1, .84], [.5, .12], [.5, .88], [.3, .12], [.7, .88], [.7, .12], [.3, .88], [.08, .5], [.92, .5]] as const
export function SignMaker({ signs, hand, who, box, w, idle, onGood, onSay, onDone }: { signs: Sign[]; hand: Writing['hand']; who: number; box: Box; w: Words; idle: boolean; onGood: () => void; onSay: (text: string) => void; onDone: () => void }) {
  const [all, now, set] = useNow<Stuck[]>([]), later = useLater(), [ready, readyNow, setReady] = useNow(false), beside = box.w > box.h * 1.1
  const lies: Area = beside ? { x: box.w * .68, y: 14, w: box.w * .32 - 14, h: box.h - 28 } : { x: 14, y: box.h * .6, w: box.w - 28, h: box.h * .4 - 14 }, room: Area = beside ? { x: 14, y: 14, w: box.w * .68 - 28, h: box.h - 28 } : { x: 14, y: 14, w: box.w - 28, h: box.h * .6 - 28 }
  // The string is above it, and there is a button below.
  const wide = Math.min(room.w * .86, (room.h - 84) / 1.25 * WIDE), high = wide / WIDE, x = room.x + (room.w - wide) / 2, y = room.y + (room.h - 84 - high * 1.24) / 2 + high * .24, sticker = Math.min(wide * .17, 96)
  const lay = grid(SET.length, lies), size = Math.min(lay.size * .8, 104), spot = (s: Stuck): Point => ({ x: x + s.x * wide, y: y + s.y * high }), on = (p: Point) => p.x > x - 10 && p.x < x + wide + 10 && p.y > y - 10 && p.y < y + high + 10, part = (p: Point) => ({ x: (p.x - x) / wide, y: (p.y - y) / high })
  const stick = (s: Stuck) => { if (readyNow.current || now.current.length >= MOST) return; set([...now.current, s]); onGood() }
  const hang = () => { if (readyNow.current) return; setReady(true); write(KEY, { ...kept(), [who]: { signs, hand, stickers: now.current } satisfies Hangs }); onSay(w.plate.hangs); later.after(LOOKS, onDone) }
  return (
    <div class="act-all">
      <i class="act-wood" aria-hidden="true" style={{ left: `${room.x}px`, top: `${room.y}px`, width: `${room.w}px`, height: `${box.h - room.y}px` }} />
      <div class="act-sign" data-hangs={ready ? '' : undefined} style={{ left: `${x}px`, top: `${y}px`, width: `${wide}px`, height: `${high}px` }}>
        <Plate signs={signs} hand={hand} />
        {all.map((s, i) => { const p = { x: s.x * wide, y: s.y * high }; return <Carry key={i} at={p} size={sticker} kind="act-stuck" off={ready} label={`${w.plate.on}: ${w.thing[s.what].toLowerCase()}`} onTap={() => set(now.current.filter((_, k) => k !== i))} onDrop={q => set(on(q) ? now.current.map((o, k) => k === i ? { ...o, ...part(q) } : o) : now.current.filter((_, k) => k !== i))}><Thing name={s.what} /></Carry> })}
      </div>
      {!ready && SET.map((name, i) => <Carry key={name} at={lay.at(i)} size={size} label={`${w.plate.sticker}: ${w.thing[name].toLowerCase()}`} onTap={() => { const [px, py] = SPOTS[now.current.length % SPOTS.length]!; stick({ what: name, x: px, y: py }) }} onDrop={p => { if (on(p)) stick({ what: name, ...part(p) }) }}><Thing name={name} /></Carry>)}
      {!ready && <button type="button" class="act-ready" style={{ left: `${room.x + room.w / 2}px`, top: `${y + high + 14}px` }} onClick={hang}>{w.plate.ready}</button>}
      {idle && !ready && !all.length && <Hand from={lay.at(0)} to={spot({ what: 'ball', x: .1, y: .16 })} />}
    </div>
  )
}
