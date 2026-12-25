import { useRef, useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { COLOURS, SHAPES } from '../kids/looks'
import type { Game, Playing } from './game'
import { grid } from './lay'
import { make, type Face, type Pairs } from './pairs'
import { at, Hand, useLater } from './parts'
import { Shape, Thing } from './Thing'
import type { Words } from './words'

/** So long two that do not belong together stay open; the next tap closes them at once. */
const LOOK = 1300
const EDGE = 12

const nameOf = (f: Face, w: Words) => 'figure' in f ? w.figure(f.figure + 1) : 'thing' in f ? w.thing[f.thing] : 'form' in f ? `${w.form[f.form]}, ${w.colours[f.colour]!.toLowerCase()}` : 'number' in f ? `${f.number}` : 'dots' in f ? w.dots(f.dots) : f.letter
/** Dots as on a die, in rows of so many that one can count them. */
const Dots = ({ n }: { n: number }) => { const g = grid(n, { x: 8, y: 8, w: 84, h: 84 }), r = Math.min(13, g.size * .36); return <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true">{Array.from({ length: n }, (_, i) => { const p = g.at(i); return <circle key={i} cx={p.x} cy={p.y} r={r} fill="#f2543d" /> })}</svg> }
const Front = ({ f }: { f: Face }) => 'figure' in f ? <Figure look={{ shape: SHAPES[f.figure]!, colour: COLOURS[f.figure]![0], ink: COLOURS[f.figure]![1] }} glad={f.figure % 2 === 0} />
  : 'thing' in f ? <Thing name={f.thing} /> : 'form' in f ? <Shape form={f.form} colour={f.colour} /> : 'dots' in f ? <Dots n={f.dots} /> : <b>{'number' in f ? f.number : f.letter}</b>

function Play({ round: { cards }, box, w, hint, onGood, onMiss, onDone }: Playing<Pairs>) {
  const [open, setOpen] = useState<string[]>([]), [found, setFound] = useState<string[]>([]), seen = useRef(new Set<string>()), later = useLater(), lay = grid(cards.length, { x: EDGE, y: EDGE, w: box.w - 2 * EDGE, h: box.h - 2 * EDGE }), size = Math.min(lay.size * .9, 220), of = (id: string) => cards.find(c => c.id === id)!, other = (id: string) => cards.find(c => c.pair === of(id).pair && c.id !== id)!
  const tap = (id: string) => {
    if (found.includes(id) || open.length === 1 && open[0] === id) return
    later.stop()
    const now = open.length === 1 ? [open[0]!, id] : [id], knew = seen.current.has(other(id).id)
    if (now.length === 2) {
      if (of(now[0]!).pair === of(id).pair) { const all = [...found, ...now]; setFound(all); setOpen([]); onGood(); if (all.length === cards.length) onDone(); return }
      // Only when it could have known.
      if (seen.current.has(other(now[0]!).id) || knew) onMiss()
      later.after(LOOK, () => setOpen([]))
    }
    seen.current.add(id); setOpen(now)
  }
  const closed = cards.filter(c => !found.includes(c.id)), aim = open.length === 1 ? other(open[0]!) : open.length ? undefined : closed.find(c => seen.current.has(c.id)) ?? closed[0]
  return (
    <>
      {cards.map((c, i) => { const right = found.includes(c.id), shows = right || open.includes(c.id); return (
        <button type="button" key={c.id} class="g-card" data-open={shows || undefined} data-right={right || undefined} aria-label={shows ? nameOf(c.face, w) : w.card(i + 1)} style={{ ...at(lay.at(i), size), '--of': `${size}px` }} onClick={() => tap(c.id)}>
          {shows ? <span class="g-front"><Front f={c.face} /></span> : <svg class="g-back" viewBox="0 0 40 40" aria-hidden="true"><g fill="#cbb8ff">{[0, 1, 2, 3, 4].map(k => <circle key={k} cx={20 + 9 * Math.sin(k * 1.2566)} cy={20 - 9 * Math.cos(k * 1.2566)} r="7" />)}</g><circle cx="20" cy="20" r="6" fill="#ffcb2e" /></svg>}
        </button>
      ) })}
      {hint && aim && <Hand from={lay.at(cards.indexOf(aim))} />}
    </>
  )
}
export const pairs: Game<Pairs> = { id: 'pairs', make, task: (r, w) => r.together ? w.pairs.together : w.pairs.same, end: w => w.allFound, back: ['#ffb3dc', '#ffa1d3'], Play }
