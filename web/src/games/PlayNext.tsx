import { useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { COLOURS } from '../kids/looks'
import { FORM } from './forms'
import type { Game, Playing } from './game'
import { crawl, grid, stacked } from './lay'
import { make, same, type Next, type Tile } from './next'
import { at, Hand, Hills } from './parts'
import type { Words } from './words'

/** Smaller than this, and it needs another row; a short one stays in one row as long as it can. */
const LEAST = 54, LARGE = 88
const nameOf = (t: Tile, w: Words) => 'n' in t ? `${t.n}` : `${w.form[t.form]}, ${w.colours[t.colour]!.toLowerCase()}`
const Ball = ({ t, i = 0 }: { t: Tile; i?: number }) => { const colour = 'n' in t ? COLOURS[i % 2 ? 7 : 1]![0] : COLOURS[t.colour]![0]; return <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill={colour} />{'n' in t ? <text x="50" y="50" dy=".36em" text-anchor="middle" font-size={t.n > 9 ? 46 : 58} font-weight="900" fill="#3f1f07">{t.n}</text> : <path d={FORM[t.form]} transform="translate(22 22) scale(.56)" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round" />}</svg> }

function Play({ round: { row, gaps, choices }, box, w, hint, onGood, onMiss, onDone }: Playing<Next>) {
  const [filled, setFilled] = useState<number[]>([]), [on, setOn] = useState(gaps[0]!), [no, setNo] = useState(''), [body, low] = stacked(box, .6), lay = crawl(row.length + 1, { ...body, y: body.y + body.h * .08, h: body.h * .86 }, row.length > 6 ? LARGE : LEAST), size = Math.min(lay.size, 150), picks = grid(choices.length, low), pick = Math.min(picks.size * .92, 150)
  const place = (i: number) => { const p = lay.at(i + 1); return { x: p.x, y: p.y + (lay.rows > 1 ? 0 : Math.sin(i * .9) * Math.min(size * .24, body.h * .12)) } }, open = gaps.filter(g => !filled.includes(g)), need = row[on]!, head = lay.at(0), wide = size * .98
  const tap = (t: Tile) => {
    if (!open.length) return
    if (!same(t, need)) { setNo(nameOf(t, w)); setTimeout(() => setNo(''), 500); onMiss(); return }
    const left = open.filter(g => g !== on)
    setFilled([...filled, on]); onGood()
    if (left.length) setOn(left.find(g => g > on) ?? left[0]!); else onDone()
  }
  return (
    <>
      <Hills />
      <svg class="g-spine" aria-hidden="true"><path d={`M${[head, ...row.map((_, i) => place(i))].map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`} fill="none" stroke="#8fb52e" stroke-width={size * .5} stroke-linejoin="round" /></svg>
      {row.map((t, i) => [t, i] as const).reverse().map(([t, i]) => { const gap = open.includes(i), style = at(place(i), wide); return gap
        ? <button type="button" key={i} class="g-tile g-gap" aria-pressed={i === on} aria-label={`${i + 1}: ?`} style={style} onClick={() => setOn(i)}><svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45" fill="#fff" stroke="#263500" stroke-width="5" stroke-dasharray="1 11" stroke-linecap="round" /><path d="M38 40c1-17 26-14 24 3-2 9-12 9-12 20M50 77v.1" fill="none" stroke="#263500" stroke-width="8" stroke-linecap="round" /></svg></button>
        : <span key={i} class="g-tile" role="img" aria-label={nameOf(t, w)} style={style} data-new={filled.includes(i) || undefined}><i /><Ball t={t} i={i} /></span> })}
      <span class="g-head" aria-hidden="true" style={{ ...at(head, wide * 1.15), '--figure': `${wide * 1.15}px` }}><svg viewBox="0 0 100 40"><path d="M34 40Q26 14 10 12M66 40Q74 14 90 12" fill="none" stroke="#263500" stroke-width="6" stroke-linecap="round" /><circle cx="10" cy="11" r="8" fill="#ff8ccb" /><circle cx="90" cy="11" r="8" fill="#ff8ccb" /></svg><Figure look={{ shape: 'circle', colour: COLOURS[3][0], ink: COLOURS[3][1] }} glad={!open.length} /></span>
      {choices.map((t, i) => <button type="button" key={i} class={`g-pick ${no === nameOf(t, w) ? 'g-no' : ''}`} aria-label={nameOf(t, w)} style={at(picks.at(i), pick)} onClick={() => tap(t)}><Ball t={t} i={'n' in t ? on : 0} /></button>)}
      {hint && open.length > 0 && <Hand from={picks.at(choices.findIndex(t => same(t, need)))} to={place(on)} />}
    </>
  )
}
export const next: Game<Next> = { id: 'next', make, task: (_, w) => w.next, end: w => w.whole, back: ['#dff48f', '#cfe970'], Play }
