import { useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { COLOURS } from '../kids/looks'
import { useBoard } from './board'
import type { Game, Playing } from './game'
import { grid, stacked } from './lay'
import { at, Hand, Hills, useLater } from './parts'
import { Shape, Thing } from './Thing'
import { make, type Cargo, type Train, type Wagon } from './train'
import type { Words } from './words'

/** How long it drives off before the end is said. */
const DRIVE = 1500, WIDE = 1.35
/** For wagons that say nothing with their colour. */
const PLAIN = [0, 4, 2, 6, 3, 5]

const What = ({ of: { thing, form, colour, size = 1 } }: { of: Wagon['sign'] }) => <span class="g-what" style={{ width: `${size * 100}%` }}>{thing ? <Thing name={thing} {...(colour === undefined ? {} : { colour })} /> : form ? <Shape form={form} colour={colour ?? 5} /> : null}</span>
const nameOf = ({ thing, form, colour, size }: Cargo | Wagon['sign'], by: Train['by'], w: Words) => [thing ? w.thing[thing] : form ? w.form[form] : '', by !== 'kind' && by !== 'size' && colour !== undefined ? w.colours[colour]!.toLowerCase() : '', by === 'size' ? w.sizes[size === 1 ? 0 : size! > .5 ? 1 : 2]!.toLowerCase() : ''].filter(Boolean).join(', ')
const Wheel = ({ x, r = 9 }: { x: number; r?: number }) => <><circle cx={x} cy={100 - r} r={r} fill="#0e2350" /><circle cx={x} cy={100 - r} r={r * .4} fill="#fff" /></>

function Play({ round, box, look, w, hint, onGood, onMiss, onDone }: Playing<Train>) {
  const { by, wagons, cargo } = round, [goes, setGoes] = useState(false), later = useLater(), [board, tray] = stacked(box, .52)
  // The engine has a place as the wagons do, and is the last of the row.
  const parts = wagons.length + 1, row = grid(parts, board, WIDE, box.w / parts / WIDE > 100 ? 1 : parts), cw = row.size * WIDE * .98, ch = row.size * .98, lies = grid(cargo.length, tray), unit = Math.min(lies.size * .94, 124), most = Math.max(...wagons.map(g => cargo.filter(c => c.wagon === g.id).length))
  const middle = (i: number) => row.at(i), inWagon = (i: number) => { const m = middle(i); return grid(most, { x: m.x - cw * .43, y: m.y - ch * .5, w: cw * .86, h: ch * .5 }) }
  const wagonAt = (id: string) => wagons.findIndex(g => g.id === id), homeOf = (c: Cargo) => lies.at(cargo.indexOf(c))
  const { placed, picked, thing, goal } = useBoard({ goals: wagons.map((g, i) => ({ id: g.id, at: middle(i), reach: cw * .62 })), fits: (c, g) => cargo.find(x => x.id === c)!.wagon === g, count: cargo.length, many: true, onGood, onMiss, onDone: () => { later.after(400, () => setGoes(true)); later.after(400 + DRIVE, onDone) } })
  const into = Object.keys(placed), first = cargo.find(c => !placed[c.id]), engine = middle(wagons.length)
  return (
    <>
      <Hills />
      {Array.from({ length: row.rows }, (_, r) => <i key={r} class="g-track" aria-hidden="true" style={{ top: `${row.at(Math.min(r * row.cols, wagons.length)).y + ch * .5 - 3}px` }} />)}
      <div class="g-train" data-goes={goes || undefined}>
        {wagons.map((g, i) => { const colour = COLOURS[by === 'colour' ? g.sign.colour! : PLAIN[i]!]![0]; return (
          <button type="button" key={g.id} class="g-goal g-wagon" aria-label={`${w.wagon(i + 1)}: ${g.sign.kind ? w.kind[g.sign.kind] : by === 'colour' ? w.colours[g.sign.colour!] : nameOf(g.sign, by, w)}`} style={at(middle(i), cw, ch)} {...goal(g.id)}>
            <svg viewBox="0 0 135 100" aria-hidden="true"><path d="M126 84h16" stroke="#0e2350" stroke-width="5" /><path d="M6 50h123l-7 36a5 5 0 0 1-5 4H18a5 5 0 0 1-5-4z" fill={colour} /><rect x="2" y="46" width="131" height="9" rx="4.500" fill={`color-mix(in srgb, ${colour} 70%, #0e2350)`} /><Wheel x={36} /><Wheel x={99} /></svg>
            <span class="g-sign"><What of={g.sign} /></span>
          </button>
        ) })}
        <div class="g-engine" aria-hidden="true" style={at(engine, cw, ch)}><svg viewBox="0 0 135 100"><g class="g-steam" fill="#fff"><circle cx="100" cy="10" r="7" /><circle cx="90" cy="2" r="9" /></g><path d="M16 26h44v24h46q20 0 20 20v18H16z" fill="#8a5cf6" /><rect x="8" y="16" width="60" height="11" rx="5.500" fill="#4a2aa8" /><path d="M92 51V32h-6v-9h28v9h-6v19z" fill="#4a2aa8" /><rect x="23" y="31" width="30" height="21" rx="5" fill="#fff" /><path d="M122 74l11 16h-24z" fill="#ffcb2e" /><Wheel x={34} r={14} /><Wheel x={74} r={10} /><Wheel x={104} r={10} /></svg><span><Figure look={look} glad /></span></div>
        {cargo.map(c => { const g = placed[c.id], n = g ? wagonAt(g) : -1, rack = g ? inWagon(n) : null, spot = g ? rack!.at(into.filter(x => placed[x] === g).indexOf(c.id)) : homeOf(c), size = unit * (picked === c.id ? 1.12 : 1); return <button type="button" key={c.id} class="g-carry" aria-label={nameOf(c, by, w)} {...thing(c.id, homeOf(c))} style={{ ...at(spot, unit), '--scale': rack ? Math.min(1.1, rack.size / unit) : size / unit }}><What of={c} /></button> })}
      </div>
      {hint && first && <Hand from={homeOf(first)} to={middle(wagonAt(first.wagon))} />}
    </>
  )
}
export const train: Game<Train> = { id: 'train', make, task: (r, w) => w.train[r.by], end: w => w.aboard, back: ['#8edcff', '#8edcff'], Play }
