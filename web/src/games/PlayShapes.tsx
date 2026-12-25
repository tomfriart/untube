import { useState } from 'preact/hooks'
import { COLOURS } from '../kids/looks'
import { useBoard } from './board'
import { FORM } from './forms'
import type { Game, Playing } from './game'
import { grid, inside, sides, type Area } from './lay'
import { at, Hand, useLater } from './parts'
import { fits, make, SMALL, type Shapes } from './shapes'
import { Shape } from './Thing'

/** How long it flies before the end is said. */
const FLIGHT = 1300, ROOM = 46
const STARS = Array.from({ length: 44 }, (_, i) => ({ x: i * 37 % 100, y: i * 61 % 97, r: 1.4 + i % 3, warm: i % 7 === 0 }))
/** A rocket as large as the place it has: upright, or on its side with its nose to the right. The holes are in its belly. */
function rocketIn(a: Area, slim: number) {
  const lies = a.w > a.h * 1.12, long = lies ? a.w : a.h, wide = lies ? a.h : a.w, nose = Math.min(long * .3, wide * .42) * slim, tail = long * (.04 + .06 * slim), fin = wide * (.03 + .07 * slim)
  const body: Area = lies ? { x: a.x + tail + 6, y: a.y + fin, w: long - nose * .92 - tail - 10, h: wide - 2 * fin } : { x: a.x + fin, y: a.y + nose * .92, w: wide - 2 * fin, h: long - nose * .92 - tail - 6 }
  return { lies, long, wide, nose, tail, fin, body }
}
/** On a small screen with many holes the rocket is less slim, so that a finger can hit each. */
function lay(half: Area, n: number) {
  const tries = [1, .75, .5, .25].map(slim => { const wide = half.w / half.h, thin = slim === 1 ? .62 + .02 * n : 9, board = inside(half, wide > 1.12 ? Math.min(wide, Math.max(1.12, 1 / thin * (slim === 1 ? 1 : 99))) : Math.min(wide, thin)), { body } = rocketIn(board, slim); return { board, slim, in_: grid(n, { x: body.x + 6, y: body.y + 6, w: body.w - 12, h: body.h - 12 }) } })
  return tries.find(t => t.in_.size >= ROOM) ?? tries.at(-1)!
}
function Rocket({ area, slim, flies }: { area: Area; slim: number; flies: boolean }) {
  const { lies, long, wide, nose, tail, fin } = rocketIn(area, slim), l = fin, r = wide - fin, end = long - tail, m = wide / 2, hull = `M${m} 4C${m + (r - m) * .5} ${nose * .28} ${r} ${nose * .7} ${r} ${nose * 1.25}V${end - 22}a22 22 0 0 1-22 22H${l + 22}a22 22 0 0 1-22-22V${nose * 1.25}C${l} ${nose * .7} ${m - (m - l) * .5} ${nose * .28} ${m} 4z`
  return (
    <svg class="g-rocket" viewBox={`0 0 ${area.w} ${area.h}`} style={{ left: `${area.x}px`, top: `${area.y}px`, width: `${area.w}px`, height: `${area.h}px` }} aria-hidden="true"><g transform={lies ? `translate(${long} 0) rotate(90)` : undefined}>
      <path class="g-flame" d={`M${m - wide * .2} ${end - 4}h${wide * .4}q${wide * .02} ${tail * .6}-${wide * .2} ${tail * (flies ? 2.4 : 1)}q-${wide * .22}-${tail * .5}-${wide * .2}-${tail}z`} fill="#ff8a2b" />
      <path d={`M${l + 2} ${end * .62} 0 ${end * .84}v${long * .1}l${l + 14}-${long * .03}zM${r - 2} ${end * .62} ${wide} ${end * .84}v${long * .1}l-${l + 14}-${long * .03}z`} fill="#f2543d" stroke="#f2543d" stroke-width="8" stroke-linejoin="round" />
      <path d={hull} fill="#fff" />
      <clipPath id="g-hull"><path d={hull} /></clipPath><path clip-path="url(#g-hull)" d={`M0 0h${wide}v${nose * .8}Q${m} ${nose * .96} 0 ${nose * .8}z`} fill="#b394ff" />
    </g></svg>
  )
}

function Play({ round, box, w, hint, onGood, onMiss, onDone }: Playing<Shapes>) {
  const { holes, pieces, hues } = round, [flies, setFlies] = useState(false), later = useLater()
  const [half, tray] = sides(box, box.w > box.h ? .58 : .56), { board, slim, in_ } = lay(half, holes.length), lies = grid(pieces.length, tray), unit = Math.min(in_.size * .9, 170), small = Math.min(1.300, lies.size * .92 / unit)
  const byId = <T extends { id: string }>(list: T[], id: string) => list.find(x => x.id === id)!, there = (id: string) => in_.at(holes.findIndex(h => h.id === id)), home = (id: string) => lies.at(pieces.findIndex(p => p.id === id))
  const { placed, picked, thing, goal } = useBoard({ goals: holes.map(h => ({ id: h.id, at: there(h.id), reach: in_.size * .7 })), fits: (p, h) => fits(byId(pieces, p), byId(holes, h)), count: pieces.length, onGood, onMiss, onDone: () => { later.after(350, () => setFlies(true)); later.after(350 + FLIGHT, onDone) } })
  const first = pieces.find(p => !placed[p.id]), aim = first && holes.find(h => fits(first, h) && !Object.values(placed).includes(h.id)), name = (x: Shapes['pieces'][number]) => x.size === SMALL ? w.small(w.form[x.form]) : w.form[x.form]
  return (
    <>
      <svg class="g-stars" aria-hidden="true">{STARS.map((s, i) => <circle key={i} cx={`${s.x}%`} cy={`${s.y}%`} r={s.r} fill={s.warm ? '#ffcb2e' : '#fff'} opacity={.5 + i % 5 / 10} />)}</svg>
      <div class="g-tray" style={{ left: `${tray.x}px`, top: `${tray.y}px`, width: `${tray.w}px`, height: `${tray.h}px` }} />
      <div class="g-fly" data-flies={flies || undefined}>
        <Rocket area={board} slim={slim} flies={flies} />
        {holes.map(h => <button type="button" key={h.id} class="g-goal" aria-label={w.hole(name(h))} style={at(there(h.id), in_.size)} {...goal(h.id)}><svg viewBox="0 0 100 100" aria-hidden="true" style={{ width: `${unit * h.size}px`, height: `${unit * h.size}px` }}><path d={FORM[h.form]} transform={h.turn ? `rotate(${h.turn} 50 50)` : undefined} fill="#1c2468" stroke={hues ? COLOURS[h.colour]![0] : '#8f9bd6'} stroke-width="6" stroke-linejoin="round" /></svg></button>)}
        {pieces.map(p => { const hole = placed[p.id]; return <button type="button" key={p.id} class="g-carry" aria-label={name(p)} {...thing(p.id, home(p.id))} style={{ ...at(hole ? there(hole) : home(p.id), unit), '--scale': hole ? 1 : picked === p.id ? Math.max(1, small) : small }}><span class="g-what" style={{ width: `${p.size * 100}%` }}><Shape form={p.form} colour={p.colour} turn={hole ? byId(holes, hole).turn : 0} /></span></button> })}
      </div>
      {hint && first && aim && <Hand from={home(first.id)} to={there(aim.id)} />}
    </>
  )
}
export const shapes: Game<Shapes> = { id: 'shapes', make, task: (_, w) => w.shapes, end: w => w.flies, back: ['#1c2468', '#262f7d'], Play }
