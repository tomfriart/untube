/** Pairs: little doors, and who is found comes out to dance. */
import { useEffect } from 'preact/hooks'
import type { Game, Playing } from './game'
import { grid, stacked } from './lay'
import { make, type Card, type Face, type Pairs } from './pairs'
import { at, Hand, Hills, useLater } from './parts'
import { Friend, useGoesOn, useNow } from './scene'
import { Shape, Thing } from './Thing'
import type { Words } from './words'

/** So long one sees who belongs together before they come out, and two that do not before the doors close; the last ones dance a while. */
const COMES = 850, LOOK = 1400, DANCE = 1900
const DOORS = ['#ff8a6b', '#5b9dff', '#ffcb2e', '#b394ff', '#35d6c7', '#ff8ccb'], WIDE = .84
const nameOf = (f: Face, w: Words) => 'figure' in f ? w.figure(f.figure + 1) : 'thing' in f ? w.thing[f.thing] : 'form' in f ? `${w.form[f.form]}, ${w.colours[f.colour]!.toLowerCase()}` : 'number' in f ? `${f.number}` : 'dots' in f ? w.dots(f.dots) : f.letter
/** Dots as on a die, in rows of so many that one can count them. */
const Dots = ({ n }: { n: number }) => { const g = grid(n, { x: 8, y: 8, w: 84, h: 84 }), r = Math.min(13, g.size * .36); return <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true">{Array.from({ length: n }, (_, i) => { const p = g.at(i); return <circle key={i} cx={p.x} cy={p.y} r={r} fill="#f2543d" /> })}</svg> }
const Inside = ({ f, size, glad }: { f: Face; size: number; glad?: boolean }) => 'figure' in f ? <Friend n={f.figure} size={size} glad={glad} />
  : <span class="act-face" style={{ width: `${size}px`, height: `${size}px`, fontSize: `${size * .96}px` }}>{'thing' in f ? <Thing name={f.thing} /> : 'form' in f ? <Shape form={f.form} colour={f.colour} /> : 'dots' in f ? <Dots n={f.dots} /> : <b>{'number' in f ? f.number : f.letter}</b>}</span>

/** Where the doors are, and the grass where who was found dances. */
export function lay(box: { w: number; h: number }, n: number) {
  const wide = box.w > box.h, [house, meadow] = stacked(box, wide ? .78 : .82), top = Math.min(44, box.h * .1), doors = grid(n, { x: house.x + 14, y: house.y + top, w: house.w - 28, h: house.h - top - 6 }, WIDE, wide && n < 13 ? 2 : undefined)
  return { doors, high: Math.min(doors.size * .9, 250), dance: grid(n / 2, { ...meadow, x: meadow.x + meadow.w * .04, w: meadow.w * .92 }, 1.7, 1), meadow }
}
function Play({ round: { cards, together, peek, swaps }, box, w, hint, onGood, onMiss, onDone, onSay, onEarn }: Playing<Pairs>) {
  const later = useLater(), goesOn = useGoesOn(), looks = goesOn ? 0 : peek, n = cards.length, t = w.pairs, what = together ? t.together : t.same, { doors, high: h, dance, meadow } = lay(box, n), wide = h * WIDE, small = Math.min(dance.size * .82, meadow.h * .82, 120)
  // Each card stands behind the door with its own number, until two change places.
  const [place, places, setPlace] = useNow(() => cards.map((_, i) => i), 'place'), [open, opens, setOpen] = useNow<string[]>(looks ? cards.map(c => c.id) : [], 'open'), [out, outs, setOut] = useNow<number[]>([], 'out'), [busy, busyNow, setBusy] = useNow(looks > 0), [no, , setNo] = useNow(false), [, known, setKnown] = useNow<readonly string[]>([], 'known'), seen = (id: string) => known.current.includes(id)
  const spots = cards.map((_, i) => doors.at(i)), left = Math.min(...spots.map(p => p.x)) - wide * .66, right = Math.max(...spots.map(p => p.x)) + wide * .66, top = Math.min(...spots.map(p => p.y)) - h * .5 - Math.min(44, box.h * .1), wall = { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${Math.max(...spots.map(p => p.y)) + h * .54 - top}px` }
  useEffect(() => {
    if (!looks) return
    onSay(t.look); cards.forEach((c, i) => later.after(peek + i * 160, () => setOpen(opens.current.filter(o => o !== c.id)))); later.after(peek + n * 160 + 200, () => { setBusy(false); onSay(what) })
  }, [])
  const swap = () => {
    const shut = cards.map((c, i) => ({ c, i })).filter(x => !outs.current.includes(x.c.pair))
    if (shut.length < 4) return
    const a = shut.splice(Math.floor(Math.random() * shut.length), 1)[0]!, b = shut[Math.floor(Math.random() * shut.length)]!, to = [...places.current]; [to[a.i], to[b.i]] = [to[b.i]!, to[a.i]!]
    setBusy(true); onSay(t.swap); later.after(700, () => setPlace(to)); later.after(1900, () => { setBusy(false); onSay(what) })
  }
  const tap = (c: Card) => {
    if (busyNow.current || opens.current.includes(c.id) || outs.current.includes(c.pair)) return
    const now = [...opens.current, c.id], knew = cards.some(x => x.pair === c.pair && x.id !== c.id && seen(x.id)); setOpen(now); if (!seen(c.id)) setKnown([...known.current, c.id])
    if (now.length < 2) return
    const other = cards.find(x => x.id === now[0])!; setBusy(true)
    // It is only a miss when one could have known.
    if (other.pair !== c.pair) { if (knew || cards.some(x => x.pair === other.pair && x.id !== other.id && seen(x.id))) onMiss(); later.after(LOOK - 500, () => setNo(true)); later.after(LOOK, () => { setNo(false); setOpen([]); setBusy(false) }); return }
    onGood()
    later.after(COMES, () => { setOut([...outs.current, c.pair]); setOpen([]); setBusy(false); if (outs.current.length === n / 2) { onEarn(); later.after(DANCE, () => onDone()) } else if (swaps) later.after(700, swap) })
  }
  const shut = cards.filter(c => !out.includes(c.pair)), next = open.length === 1 ? shut.find(c => c.id !== open[0] && c.pair === cards.find(x => x.id === open[0])!.pair) : shut.find(c => seen(c.id)) ?? shut[0], spot = (c: Card) => spots[place[cards.indexOf(c)]!]!
  return (
    <>
      <Hills />
      <div class="act-house" style={wall}><i /><span>{Array.from({ length: n / 2 }, (_, i) => <b key={i} data-on={i < out.length ? '' : undefined} style={{ '--c': DOORS[i % 6]! }} />)}</span></div>
      {cards.map((c, i) => { const gone = out.includes(c.pair), is = open.includes(c.id); return (
        <button type="button" key={c.id} class={`act-door ${no && is ? 'g-no' : ''}`} data-open={is || gone ? '' : undefined} data-gone={gone ? '' : undefined} disabled={gone} aria-label={is ? nameOf(c.face, w) : w.door(place[i]! + 1)} style={{ ...at(spot(c), wide, h), '--c': DOORS[i % 6]!, '--h': `${h}px` }} onClick={() => tap(c)}>
          <span class="act-room">{is && !gone && <span class="act-looks"><Inside f={c.face} size={wide * .66} glad /></span>}</span><span class="act-leaf"><i /><b /></span>
        </button>) })}
      {cards.map((c, i) => { const gone = out.includes(c.pair), k = out.indexOf(c.pair), p = gone ? dance.at(k) : spot(c), s = gone ? small : wide * .66, side = cards.findIndex(x => x.pair === c.pair) === i ? -.42 : .42; return <span key={`w${c.id}`} class="act-walker" aria-hidden="true" data-out={gone ? '' : undefined} style={{ left: `${p.x + (gone ? side * small : 0)}px`, top: `${p.y}px`, animationDelay: `${k * 130}ms` }}><span>{gone && <Inside f={c.face} size={s} glad />}</span></span> })}
      {hint && !busy && next && <Hand from={spot(next)} />}
    </>
  )
}
export const pairs: Game<Pairs> = { id: 'pairs', make, task: (r, w) => r.peek ? w.pairs.look : r.together ? w.pairs.together : w.pairs.same, end: w => w.pairs.found, back: ['#c4ebff', '#aee1fb'], Play }
