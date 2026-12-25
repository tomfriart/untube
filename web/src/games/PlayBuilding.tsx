import { useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { useBoard } from './board'
import { Brick } from './Blocks'
import { make, reach, site, sort, stands, type Block, type Building } from './building'
import type { Game, Playing } from './game'
import { at, Hand, useLater } from './parts'
import type { Words } from './words'

/** So long everybody looks at it before the end is said. */
const LOOK = 1300
export const nameOf = ({ kind, hue }: Pick<Block, 'kind' | 'hue'>, w: Words) => kind === 'flag' ? w.building.kind.flag : `${w.building.kind[kind]}, ${w.paint[hue]!.toLowerCase()}`

function Play({ round, box, look, w, hint, onGood, onMiss, onDone, onFree }: Playing<Building>) {
  const { stones, extra, help, tray } = round, s = site(box, round), later = useLater(), [glad, setGlad] = useState(false), blocks: Block[] = [...stones, ...extra], of = (id: string) => blocks.find(b => b.id === id)!
  const { placed, picked, thing, goal } = useBoard({
    goals: stones.map(t => ({ id: t.id, at: s.at(t), reach: reach(t, s.unit) })), fits: (b, g) => sort(of(b)) === sort(of(g)), open: (g, there) => stands(round, g, there), count: stones.length, onGood, onMiss, onDone: () => { setGlad(true); later.after(LOOK, () => onDone()) },
  })
  // Where one was taken the next one comes.
  const there = Object.values(placed), slots = [...tray], coming = stones.map(t => t.id).filter(id => !tray.includes(id)); for (const id of Object.keys(placed)) slots[slots.indexOf(id)] = coming.shift() ?? ''
  const cell = Math.min(s.lies.size * .94, 132), lying = (id: string) => s.lies.at(Math.max(0, slots.indexOf(id))), cw = s.card, small = Math.min((cw.w - 28) / round.wide, (cw.h - 28) / round.high)
  const next = stones.find(t => !there.includes(t.id) && stands(round, t.id, there) && slots.some(id => id && sort(of(id)) === sort(t))), take = next && slots.find(id => id && sort(of(id)) === sort(next))
  return (
    <>
      <i class="g-ground" aria-hidden="true" style={{ top: `${s.board.y + s.board.h - 2}px` }} />
      <div class="g-plan" role="img" aria-label={w.example} style={{ left: `${cw.x}px`, top: `${cw.y}px`, width: `${cw.w}px`, height: `${cw.h}px` }}><span style={{ width: `${round.wide * small}px`, height: `${round.high * small}px` }}>{stones.map(t => <span key={t.id} style={{ left: `${t.x * small}px`, bottom: `${t.y * small}px` }}><Brick of={t} unit={small} /></span>)}</span></div>
      {s.guest && <span class="g-guest" style={{ ...at(s.guest, s.guest.size), '--figure': `${s.guest.size * .92}px` }}><Figure look={look} glad={glad} /></span>}
      {onFree && <button type="button" class="g-round g-free" aria-label={w.building.free} style={at(s.free, s.free.size)} onClick={onFree}><Bricks /></button>}
      {stones.map(t => { const open = stands(round, t.id, there); return <button type="button" key={t.id} class={`g-goal g-spot${help ? '' : ' plain'}`} data-open={open || undefined} data-full={there.includes(t.id) || undefined} aria-label={`${w.place(stones.indexOf(t) + 1)}: ${nameOf(t, w)}`} style={at(s.at(t), t.w * s.unit, t.h * s.unit)} {...goal(t.id)} /> })}
      {blocks.filter(b => placed[b.id] || slots.includes(b.id)).map(b => { const on = placed[b.id], spot = on ? s.at(stones.find(t => t.id === on)!) : lying(b.id), k = Math.min(1, cell / (Math.max(b.w, b.h) * s.unit)); return <button type="button" key={b.id} class="g-carry g-brick" aria-label={nameOf(b, w)} {...thing(b.id, lying(b.id))} style={{ ...at(spot, cell), '--k': picked === b.id ? Math.min(1, k * 1.2) : k }}><Brick of={b} unit={s.unit} /></button> })}
      {hint && take && !glad && <Hand from={lying(take)} to={s.at(next)} />}
    </>
  )
}
/** The sign of building whatever one likes. */
export const Bricks = () => <svg viewBox="0 0 40 40" aria-hidden="true"><rect x="4" y="21" width="15" height="15" rx="3" fill="#5b9dff" /><rect x="21" y="21" width="15" height="15" rx="3" fill="#ffcb2e" /><path d="M12.500 19 20 6l7.500 13z" fill="#f2543d" stroke="#f2543d" stroke-width="2" stroke-linejoin="round" /></svg>
export const building: Game<Building> = { id: 'building', make, task: (_, w) => w.building.like, end: w => w.building.whole, back: ['#8edcff', '#8edcff'], Play }
