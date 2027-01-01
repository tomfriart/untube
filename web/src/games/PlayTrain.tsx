/** Sorting: loading the train, the whistle, and the ride. */
import { useEffect } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { COLOURS } from '../kids/looks'
import { useBoard } from './board'
import type { Game, Playing } from './game'
import { grid, stacked } from './lay'
import { at, Hand, useLater } from './parts'
import { Friend, hold, Sun, useClicks, useGoesOn, useNow } from './scene'
import { Shape, Thing } from './Thing'
import type { ThingName } from './things'
import { make, type Cargo, type Train, type Wagon } from './train'
import { sound } from './sounds'
import type { Words } from './words'

/** Until it stands still; from the whistle until it goes; how long the ride is, and until it is out of sight. So far one pulls the rope. */
const COMES = 1500, STARTS = 700, RIDE = 6000, AWAY = 1100, PULL = 70, ENOUGH = 26, WIDE = 1.35
const BESIDE: ThingName[] = ['tree', 'house', 'tree', 'tree', 'house', 'tree', 'cactus', 'tree']
/** For wagons that say nothing with their colour. */
const PLAIN = [0, 4, 2, 6, 3, 5]

const What = ({ of: { thing, form, colour, size = 1 } }: { of: Wagon['sign'] }) => <span class="g-what" style={{ width: `${size * 100}%` }}>{thing ? <Thing name={thing} {...(colour === undefined ? {} : { colour })} /> : form ? <Shape form={form} colour={colour ?? 5} /> : null}</span>
const nameOf = ({ thing, form, colour, size }: Cargo | Wagon['sign'], by: Train['by'], w: Words) => [thing ? w.thing[thing] : form ? w.form[form] : '', by !== 'kind' && by !== 'size' && colour !== undefined ? w.colours[colour]!.toLowerCase() : '', by === 'size' ? w.sizes[size === 1 ? 0 : size! > .5 ? 1 : 2]!.toLowerCase() : ''].filter(Boolean).join(', ')
const Wheel = ({ x, r = 9 }: { x: number; r?: number }) => <g class="act-wheel"><circle cx={x} cy={100 - r} r={r} fill="#0e2350" /><path d={`M${x} ${100 - r * 1.75}v${r * 1.5}M${x - r * .75} ${100 - r}h${r * 1.5}`} stroke="#c9d3f2" stroke-width={r * .3} /></g>

function Play({ round, box, look, w, hint, idle, onGood, onMiss, onDone, onSay, onEarn }: Playing<Train>) {
  const { by, wagons, cargo } = round, goesOn = useGoesOn(), later = useLater(), clicks = useClicks(), t = w.ride, [board, tray] = stacked(box, .52), [phase, phaseNow, setPhase] = useNow<'comes' | 'load' | 'whistle' | 'ride' | 'gone'>(goesOn ? 'load' : 'comes'), [pulled, , setPulled] = useNow(0), [toots, , setToots] = useNow(0), [bump, bumps, setBump] = useNow<Record<string, number>>({})
  // The engine has a place as the wagons do, and is the last of the row.
  const parts = wagons.length + 1, row = grid(parts, board, WIDE, box.w / parts / WIDE > 100 ? 1 : parts), cw = row.size * WIDE * .98, ch = row.size * .98, lies = grid(cargo.length, tray), unit = Math.min(lies.size * .94, 124), most = Math.max(...wagons.map(g => cargo.filter(c => c.wagon === g.id).length))
  const middle = (i: number) => row.at(i), inWagon = (i: number) => { const m = middle(i); return grid(most, { x: m.x - cw * .43, y: m.y - ch * .5, w: cw * .86, h: ch * .5 }) }
  const wagonAt = (id: string) => wagons.findIndex(g => g.id === id), homeOf = (c: Cargo) => lies.at(cargo.indexOf(c))
  const bumped = (g: string) => setBump({ ...bumps.current, [g]: (bumps.current[g] ?? 0) + 1 })
  useEffect(() => { if (goesOn) return; onSay(t.comes); later.after(COMES, () => { setPhase('load'); onSay('') }) }, [])
  const toot = () => {
    setToots(toots + 1); sound('train'); onGood()
    if (phaseNow.current !== 'whistle') return
    later.after(STARTS, () => { setPhase('ride'); onSay(t.goes) }); later.after(STARTS + RIDE, () => setPhase('gone')); later.after(STARTS + RIDE + AWAY, () => onDone())
  }
  const pull = (e: PointerEvent) => { const el = e.currentTarget; let far = 0; hold(e, { move: (_, by) => { far = Math.min(PULL, Math.max(0, by.y)); setPulled(far) }, up: (_, moved) => { clicks.mark(el); setPulled(0); if (!moved || far > ENOUGH) toot() } }) }
  const { placed, picked, thing, goal } = useBoard({ goals: wagons.map((g, i) => ({ id: g.id, at: middle(i), reach: cw * .62 })), fits: (c, g) => cargo.find(x => x.id === c)!.wagon === g, count: cargo.length, many: true, onGood: (_, g) => { bumped(g); onGood() }, onMiss: (_, g) => { bumped(g); onMiss() }, onDone: () => { onEarn(); later.after(600, () => { setPhase('whistle'); onSay(t.aboard) }) } })
  const into = Object.keys(placed), first = cargo.find(c => !placed[c.id]), engine = middle(wagons.length), rides = phase === 'ride' || phase === 'gone', rail = middle(0).y + ch * .5, low = row.at(wagons.length).y + ch * .5, sun = Math.min(box.w, box.h) * .13, rope = { x: box.w - (box.w > box.h ? 74 : 56), y: Math.min(190, box.h * .32) }
  return (
    <div class="act-all" data-ride={rides ? '' : undefined}>
      {middle(0).y - ch * .55 > box.h * .05 + sun && <Sun size={sun} left />}
      <svg class="act-roll far" viewBox="0 0 2360 700" preserveAspectRatio="none" aria-hidden="true"><path d="M0 240Q300 150 600 220T1180 240Q1480 150 1780 220T2360 240V700H0z" fill="#33bd74" /></svg>
      <svg class="act-roll" viewBox="0 0 2360 700" preserveAspectRatio="none" aria-hidden="true"><path d="M0 330Q380 270 740 322T1180 330Q1560 270 1920 322T2360 330V700H0z" fill="#5dd88b" /></svg>
      {rides && <div class="act-passes" aria-hidden="true" style={{ '--w': `${box.w}px` }}>{BESIDE.map((k, i) => <span key={i} style={{ left: `${box.w * (.7 + i * .34)}px`, top: `${rail - ch * 1.3}px`, width: `${ch * .95}px` }}><Thing name={k} /></span>)}</div>}
      {!rides && <div class="act-platform" style={{ top: `${low + 16}px` }} />}
      {Array.from({ length: row.rows }, (_, r) => <i key={r} class="g-track" aria-hidden="true" style={{ top: `${row.at(Math.min(r * row.cols, wagons.length)).y + ch * .5 - 3}px` }} />)}
      <div class="act-train" data-comes={phase === 'comes' ? '' : undefined} data-gone={phase === 'gone' ? '' : undefined}>
        {wagons.map((g, i) => { const colour = COLOURS[by === 'colour' ? g.sign.colour! : PLAIN[i]!]![0]; return (
          <button type="button" key={g.id} class="g-goal g-wagon" aria-label={`${w.wagon(i + 1)}: ${g.sign.kind ? w.kind[g.sign.kind] : by === 'colour' ? w.colours[g.sign.colour!] : nameOf(g.sign, by, w)}`} style={at(middle(i), cw, ch)} {...goal(g.id)}>
            <svg key={bump[g.id] ?? 0} class={bump[g.id] ? 'act-bumps' : ''} viewBox="0 0 135 100" aria-hidden="true"><path d="M126 84h16" stroke="#0e2350" stroke-width="5" /><path d="M6 50h123l-7 36a5 5 0 0 1-5 4H18a5 5 0 0 1-5-4z" fill={colour} /><rect x="2" y="46" width="131" height="9" rx="4.500" fill={`color-mix(in srgb, ${colour} 70%, #0e2350)`} /><Wheel x={36} /><Wheel x={99} /></svg>
            <span class="g-sign"><What of={g.sign} /></span>
          </button>
        ) })}
        <div class="g-engine" aria-hidden="true" style={at(engine, cw, ch)}><svg viewBox="0 0 135 100"><path d="M16 26h44v24h46q20 0 20 20v18H16z" fill="#8a5cf6" /><rect x="8" y="16" width="60" height="11" rx="5.500" fill="#4a2aa8" /><path d="M92 51V32h-6v-9h28v9h-6v19z" fill="#4a2aa8" /><rect x="23" y="31" width="30" height="21" rx="5" fill="#fff" /><path d="M122 74l11 16h-24z" fill="#ffcb2e" /><Wheel x={34} r={14} /><Wheel x={74} r={10} /><Wheel x={104} r={10} /></svg><span><Figure look={look} glad /></span>{(rides || toots > 0) && <i class="act-steam" key={rides ? 'r' : toots}><u /><u /><u /></i>}</div>
        {cargo.map(c => { const g = placed[c.id], n = g ? wagonAt(g) : -1, rack = g ? inWagon(n) : null, spot = g ? rack!.at(into.filter(x => placed[x] === g).indexOf(c.id)) : homeOf(c), size = unit * (picked === c.id ? 1.12 : 1); return <button type="button" key={c.id} class="g-carry" aria-label={nameOf(c, by, w)} data-waits={phase === 'comes' ? '' : undefined} {...thing(c.id, homeOf(c))} style={{ ...at(spot, unit), '--scale': rack ? Math.min(1.1, rack.size / unit) : size / unit }}><What of={c} /></button> })}
      </div>
      {rides && <div class="act-passes near" aria-hidden="true" style={{ '--w': `${box.w}px` }}>{[5, 7, 2, 6, 3, 4].map((n, i) => { const size = Math.min(ch * 1.2, (box.h - low) * .62); return <span key={n} style={{ left: `${box.w * (.9 + i * .5)}px`, top: `${low + (box.h - low) * .52 - size / 2}px` }}><i class="act-waves"><Friend n={n} size={size} glad /></i></span> })}</div>}
      {(phase === 'whistle' || phase === 'ride') && <button type="button" class="act-rope" aria-label={t.whistle} data-calls={phase === 'whistle' && !toots ? '' : undefined} onPointerDown={pull} onClick={e => { if (clicks.free(e.currentTarget)) toot() }} style={{ left: `${rope.x - 44}px`, '--down': `${pulled}px`, height: `${rope.y}px` }}><i /><b /></button>}
      {hint && phase === 'load' && first && <Hand from={homeOf(first)} to={middle(wagonAt(first.wagon))} />}
      {idle && phase === 'whistle' && !toots && <Hand from={{ x: rope.x, y: rope.y - 34 }} to={{ x: rope.x, y: rope.y + 40 }} />}
    </div>
  )
}
export const train: Game<Train> = { id: 'train', make, task: (r, w) => w.train[r.by], end: w => w.ride.away, back: ['#8edcff', '#8edcff'], Play }
