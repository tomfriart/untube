/** The one who asked for it eats it, bite by bite, until nothing is left. */
import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { inside, near, type Area, type Box, type Point } from './lay'
import { Hand, useLater } from './parts'
import { Carry, Friend, useNow } from './scene'
import { sound, type Sound } from './sounds'
import type { Words } from './words'

export const BITES = 6
const CHEWS = 700, LOOKS = 1900, SHOWS = 2200
/** When all is gone: a burp, or how good it was. Never the same twice in a row. */
const AFTER = ['burp', 'mmm', 'yum'] as const
type After = typeof AFTER[number]
let latest: After | undefined
function after() { const others = AFTER.filter(a => a !== latest); latest = others[Math.floor(Math.random() * others.length)]!; return latest }

/** Something loose on the plate, measured from its corner. */
export interface Piece { at: Point; size: number; /** Only here it can be seen and touched. */ clip?: string; /** Where a finger takes it. */ grip: Point; draw: ComponentChildren }
/** Something round in so many slices, each of which can be taken. */
export const wedges = (size: number, draw: () => ComponentChildren, of = BITES): Piece[] => Array.from({ length: of }, (_, i) => {
  const EDGE = .012, from = i / of * 2 * Math.PI + EDGE, to = (i + 1) / of * 2 * Math.PI - EDGE, mid = (from + to) / 2, on = (a: number, r: number) => `${(50 + r * Math.sin(a)).toFixed(2)}% ${(50 - r * Math.cos(a)).toFixed(2)}%`
  return { at: { x: size / 2, y: size / 2 }, size, clip: `polygon(${[on(mid, .6), ...Array.from({ length: 7 }, (_, n) => on(from + (to - from) * n / 6, 52))].join(', ')})`, grip: { x: size * (.5 + .3 * Math.sin(mid)), y: size * (.5 - .3 * Math.cos(mid)) }, draw: draw() }
})
export const Bowl = ({ broth, part, children }: { broth: string; part: number; children: ComponentChildren }) => <svg class="act-rest" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="76" fill="#c23a26" /><circle cx="100" cy="100" r="68" fill="#ffe9dc" /><g style={{ transform: `scale(${part ? .45 + .55 * part : 0})` }} class="act-broth"><circle cx="100" cy="100" r="68" fill={broth} />{children}</g></svg>
export const Spoon = ({ broth }: { broth: string }) => <svg viewBox="0 0 200 200" aria-hidden="true"><path d="M112 96 186 30" stroke="#8a96b8" stroke-width="11" stroke-linecap="round" /><ellipse cx="96" cy="110" rx="27" ry="20" transform="rotate(-42 96 110)" fill="#cfd7ea" /><ellipse cx="96" cy="109" rx="19" ry="13" transform="rotate(-42 96 109)" fill={broth} /></svg>

interface Props {
  box: Box; w: Words; who: number; /** How a bite sounds. */ eats: Sound; /** A tap is not enough: it has to be brought to the mouth. */ hands: boolean; idle: boolean
  /** Loose pieces; or else what one takes again and again, */ pieces?: (size: number) => Piece[]; bite?: (left: number, size: number) => ComponentChildren; /** and what stays on the table meanwhile. */ plate?: (left: number, size: number) => ComponentChildren
  onGood: () => void; onSay: (text: string) => void; onDone: () => void
}
export function Meal({ box, w, who, eats, hands, idle, pieces, bite, plate, onGood, onSay, onDone }: Props) {
  const [gone, goneNow, setGone] = useNow<number[]>([]), [opens, setOpens] = useState(false), [chews, setChews] = useState(false), [end, setEnd] = useState<After | null>(null), [asks, setAsks] = useState(false), later = useLater(), beside = box.w > box.h
  const area: Area = beside ? { x: 14, y: 14, w: box.w * .58 - 14, h: box.h - 28 } : { x: 14, y: box.h * .4, w: box.w - 28, h: box.h * .6 - 14 }, disc = inside(area, 1), size = disc.w, mid: Point = { x: disc.x + size / 2, y: disc.y + size / 2 }, on = (p: Point): Point => ({ x: disc.x + p.x, y: disc.y + p.y })
  const big = Math.min(beside ? box.w * .3 : box.w * .5, box.h * (beside ? .62 : .32), 300), friend: Point = beside ? { x: box.w * .8, y: box.h * .5 } : { x: box.w / 2, y: 14 + big / 2 }, close = (p: Point) => near(p, friend) < big * .75
  const loose = pieces?.(size), most = loose?.length ?? BITES, left = most - gone.length, first = loose?.find((_, i) => !gone.includes(i))
  const eat = (i: number) => {
    if (goneNow.current.includes(i)) return
    const now = [...goneNow.current, i]; setGone(now); setOpens(false); setAsks(false); setChews(true); sound(eats); later.stop(); later.after(CHEWS, () => setChews(false)); onGood()
    if (now.length === most) { later.after(CHEWS, () => { const a = after(); setEnd(a); sound(a); onSay(w.cooking.after[a]) }); later.after(CHEWS + LOOKS, onDone) }
  }
  const way = (i: number) => ({ label: w.cooking.bite, kind: 'act-bite', name: `${i}`, onMove: (p: Point | null) => setOpens(!!p && close(p)), onTap: () => eat(i), onDrop: (p: Point) => { if (close(p)) eat(i) }, ...(hands && { onStill: () => { setAsks(true); later.after(SHOWS, () => setAsks(false)) } }) })
  return (
    <div class="act-all act-meal" data-left={left} data-asks={asks ? '' : undefined}>
      <span class="act-eats" data-chews={chews ? '' : undefined} data-end={end ?? undefined} style={{ left: `${friend.x - big / 2}px`, top: `${friend.y - big / 2}px`, width: `${big}px`, height: `${big}px` }}><Friend n={who} size={big} glad={opens || chews || !left} />{end === 'burp' && <svg class="act-puff" viewBox="0 0 100 70" aria-hidden="true"><path d="M26 58a18 18 0 0 1 0-36 24 24 0 0 1 44-6 21 21 0 0 1 4 42z" fill="#fff" /></svg>}</span>
      <span class="act-plate-round" aria-hidden="true" style={{ left: `${disc.x}px`, top: `${disc.y}px`, width: `${size}px`, height: `${size}px` }} />
      {plate && <div class="act-lies" aria-hidden="true" style={{ left: `${disc.x}px`, top: `${disc.y}px`, width: `${size}px`, height: `${size}px` }}>{plate(left, size)}</div>}
      {loose ? loose.map((p, i) => !gone.includes(i) && <Carry key={i} at={on(p.at)} size={p.size} clip={p.clip} {...way(i)}>{p.draw}</Carry>) : left > 0 && <Carry key={left} at={mid} size={size} {...way(gone.length)}>{bite?.(left, size)}</Carry>}
      {(idle || asks) && left > 0 && <Hand from={first ? on(first.grip) : mid} to={friend} />}
    </div>
  )
}
