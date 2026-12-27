/** Building: like the example, and then somebody lives there. */
import { useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { useBoard } from './board'
import { Brick } from './Blocks'
import { homesOf, make, reach, site, sort, stands, type Block, type Building } from './building'
import type { Game, Playing } from './game'
import { at, Hand, useLater } from './parts'
import { Friend, useNow } from './scene'
import type { Words } from './words'

/** So long everybody looks at it before the end is said. */
const LOOK = 1500, MOVES = 800
export const nameOf = ({ kind, hue }: Pick<Block, 'kind' | 'hue'>, w: Words) => kind === 'flag' ? w.building.kind.flag : `${w.building.kind[kind]}, ${w.paint[hue]!.toLowerCase()}`

function Play({ round, box, look, w, hint, idle, onGood, onMiss, onDone, onFree, onSay, onEarn }: Playing<Building>) {
  const { stones, extra, help, tray } = round, s = site(box, round), later = useLater(), [glad, setGlad] = useState(false), [home, setHome] = useState(false), [on, onNow, setOn] = useNow<string[]>([]), blocks: Block[] = [...stones, ...extra], of = (id: string) => blocks.find(b => b.id === id)!
  const { placed, picked, thing, goal } = useBoard({
    goals: stones.map(t => ({ id: t.id, at: s.at(t), reach: reach(t, s.unit) })), fits: (b, g) => sort(of(b)) === sort(of(g)), open: (g, there) => stands(round, g, there), count: stones.length, onGood, onMiss, onDone: () => { setGlad(true); onEarn(); later.after(MOVES, () => { setHome(true); onSay(w.building.move) }) },
  })
  // Where one was taken the next one comes.
  const there = Object.values(placed), slots = [...tray], coming = stones.map(t => t.id).filter(id => !tray.includes(id)); for (const id of Object.keys(placed)) slots[slots.indexOf(id)] = coming.shift() ?? ''
  const cell = Math.min(s.lies.size * .94, 132), lying = (id: string) => s.lies.at(Math.max(0, slots.indexOf(id))), cw = s.card, small = Math.min((cw.w - 28) / round.wide, (cw.h - 28) / round.high)
  const next = stones.find(t => !there.includes(t.id) && stands(round, t.id, there) && slots.some(id => id && sort(of(id)) === sort(t))), take = next && slots.find(id => id && sort(of(id)) === sort(next))
  const homes = homesOf(stones), dark = homes.find(t => !on.includes(t.id))
  const tap = (id: string) => { if (onNow.current.includes(id)) return; setOn([...onNow.current, id]); onGood(); if (onNow.current.length === homes.length) { onSay(w.building.lives); later.after(LOOK, () => onDone()) } }
  return (
    <>
      <i class="g-ground" aria-hidden="true" style={{ top: `${s.board.y + s.board.h - 2}px` }} />
      <div class="g-plan" role="img" aria-label={w.example} style={{ left: `${cw.x}px`, top: `${cw.y}px`, width: `${cw.w}px`, height: `${cw.h}px` }}><span style={{ width: `${round.wide * small}px`, height: `${round.high * small}px` }}>{stones.map(t => <span key={t.id} style={{ left: `${t.x * small}px`, bottom: `${t.y * small}px` }}><Brick of={t} unit={small} /></span>)}</span></div>
      {s.guest && <span class="g-guest" style={{ ...at(s.guest, s.guest.size), '--figure': `${s.guest.size * .92}px` }}><Figure look={look} glad={glad} /></span>}
      {onFree && <button type="button" class="g-round g-free" aria-label={w.building.free} style={at(s.free, s.free.size)} onClick={onFree}><Bricks /></button>}
      {stones.map(t => { const open = stands(round, t.id, there); return <button type="button" key={t.id} class={`g-goal g-spot${help ? '' : ' plain'}`} data-open={open || undefined} data-full={there.includes(t.id) || undefined} aria-label={`${w.place(stones.indexOf(t) + 1)}: ${nameOf(t, w)}`} style={at(s.at(t), t.w * s.unit, t.h * s.unit)} {...goal(t.id)} /> })}
      {blocks.filter(b => placed[b.id] || slots.includes(b.id)).map(b => { const on = placed[b.id], spot = on ? s.at(stones.find(t => t.id === on)!) : lying(b.id), k = Math.min(1, cell / (Math.max(b.w, b.h) * s.unit)); return <button type="button" key={b.id} class="g-carry g-brick act-stone" aria-label={nameOf(b, w)} {...thing(b.id, lying(b.id))} style={{ ...at(spot, cell), '--k': picked === b.id ? Math.min(1, k * 1.2) : k }}><Brick of={b} unit={s.unit} /></button> })}
      {home && homes.map((t, i) => { const lit = on.includes(t.id), wide = t.w * s.unit, high = t.h * s.unit, size = Math.min(wide, high) * (t.kind === 'window' ? .32 : .46); return <button type="button" key={t.id} class="act-home" data-kind={t.kind} data-on={lit ? '' : undefined} aria-label={t.kind === 'window' ? w.building.light : t.kind === 'door' ? w.building.knocks : w.building.who} aria-pressed={lit} style={at(s.at(t), wide, high)} onClick={() => tap(t.id)}>{lit && <>
        {t.kind !== 'block' && <Light of={t} />}<span class="act-lives" style={{ '--up': t.kind === 'window' ? '-4%' : t.kind === 'door' ? '18%' : '0%' }}><Friend n={i + 2} size={size} glad /></span></>}</button> })}
      {idle && home && dark && <Hand from={s.at(dark)} />}
      {hint && take && !glad && <Hand from={lying(take)} to={s.at(next)} />}
    </>
  )
}
/** The light behind a window, and in an open door: in the same places as in the drawing of the block. */
function Light({ of: { kind, w, h } }: { of: Block }) {
  const W = w * 100, H = h * 100, s = (.5 + Math.min(W, H) / 200 * .9) * 27, r = Math.min(W * .32, 52), top = H * .3
  return <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">{kind === 'window' ? <><rect x={W / 2 - s} y={H / 2 - 8 - s} width={2 * s} height={2 * s} rx={s * .3} fill="#ffe27a" /></> : kind === 'door' && <path d={`M${W / 2 - r} ${H - 3}V${top + r}a${r} ${r} 0 0 1 ${2 * r} 0v${H - 3 - top - r}z`} fill="#ffe27a" />}</svg>
}
/** The sign of building whatever one likes. */
export const Bricks = () => <svg viewBox="0 0 40 40" aria-hidden="true"><rect x="4" y="21" width="15" height="15" rx="3" fill="#5b9dff" /><rect x="21" y="21" width="15" height="15" rx="3" fill="#ffcb2e" /><path d="M12.500 19 20 6l7.500 13z" fill="#f2543d" stroke="#f2543d" stroke-width="2" stroke-linejoin="round" /></svg>
export const building: Game<Building> = { id: 'building', make, task: (_, w) => w.building.like, end: w => w.building.whole, back: ['#8edcff', '#8edcff'], Play }
