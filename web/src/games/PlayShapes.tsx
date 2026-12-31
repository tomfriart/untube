/** Shapes: build the rocket, fill it up, count down, and fly it oneself. */
import { useRef } from 'preact/hooks'
import { COLOURS } from '../kids/looks'
import { useBoard } from './board'
import { FORM, type Form } from './forms'
import type { Game, Playing } from './game'
import { grid, inside, sides, type Area, type Box } from './lay'
import { at, Hand, useLater } from './parts'
import { Friend, hold, Meadow, Sun, useClicks, useFrames, useNow } from './scene'
import { fits, make, SMALL, type Flight, type Shapes } from './shapes'
import { Shape } from './Thing'

/** Behind it above. From lift-off to the stars; how long one stands there before the end is said. */
const NIGHT = '#14183f', UP = 1500, LANDS = 3000
/** How large a hole should be, and how large it always is. */
const ROOM = 46, LEAST = 40
/** How slim a rocket is and how wide for its height, from the finest to the one with the most room. */
const ROCKETS = [[1, 1.12], [.75, 1.12], [.6, 1.12], [.6, 1.3], [.5, 1.5], [.4, 1.5], [.35, 1.5]] as const
const STARS = Array.from({ length: 44 }, (_, i) => ({ x: i * 37 % 100, y: i * 61 % 97, r: 1.4 + i % 3, warm: i % 7 === 0 }))
/** A rocket as large as the place it has, with its nose up. The holes are in its belly. */
export function rocketIn({ x, y, w, h }: Area, slim: number) {
  const nose = Math.min(h * .3, w * .42) * slim, tail = h * (.04 + .06 * slim), fin = w * (.03 + .07 * slim), body: Area = { x: x + fin, y: y + nose * .92, w: w - 2 * fin, h: h - nose * .92 - tail - 6 }
  return { nose, tail, fin, body }
}
/** On a small screen with many holes the rocket is wider and less slim, so that a finger can hit each. */
export function lay(half: Area, n: number) {
  const tries = [[1, Math.min(1.12, .62 + .02 * n)] as const, ...ROCKETS].map(([slim, wide]) => { const board = inside(half, Math.min(half.w / half.h, wide)), { body } = rocketIn(board, slim); return { board, slim, in_: grid(n, { x: body.x + 6, y: body.y + 6, w: body.w - 12, h: body.h - 12 }) } })
  return tries.find(t => t.in_.size >= ROOM) ?? tries.slice(-2).find(t => t.in_.size >= LEAST) ?? tries.at(-1)!
}
/** Its fins and its nose, for each paint. */
const PAINTED = [['#f2543d', '#b394ff'], ['#2f6bff', '#ffcb2e'], ['#8b5cf6', '#ff8ccb'], ['#0fa88f', '#ff9e3d']] as const
function Rocket({ area, slim, flies, burns, paint }: { area: Area; slim: number; flies: boolean; burns: boolean; paint: number }) {
  const [fins, tip] = PAINTED[paint]!
  const { w: wide, h: long } = area, { nose, tail, fin } = rocketIn(area, slim), l = fin, r = wide - fin, end = long - tail, m = wide / 2, fire = tail * (flies ? 2.4 : 1), hull = `M${m} 4C${m + (r - m) * .5} ${nose * .28} ${r} ${nose * .7} ${r} ${nose * 1.25}V${end - 22}a22 22 0 0 1-22 22H${l + 22}a22 22 0 0 1-22-22V${nose * 1.25}C${l} ${nose * .7} ${m - (m - l) * .5} ${nose * .28} ${m} 4z`
  return (
    <svg class="g-rocket" viewBox={`0 0 ${area.w} ${area.h}`} style={{ left: `${area.x}px`, top: `${area.y}px`, width: `${area.w}px`, height: `${area.h}px` }} aria-hidden="true">
      {burns && <path class="g-flame" d={`M${m - wide * .2} ${end - 4}h${wide * .4}q${wide * .02} ${fire * .6}-${wide * .2} ${fire}q-${wide * .22}-${fire * .4}-${wide * .2}-${fire}z`} fill="#ff8a2b" />}
      <path d={`M${l + 2} ${end * .62} 0 ${end * .84}v${long * .1}l${l + 14}-${long * .03}zM${r - 2} ${end * .62} ${wide} ${end * .84}v${long * .1}l-${l + 14}-${long * .03}z`} fill={fins} stroke={fins} stroke-width="8" stroke-linejoin="round" />
      <path d={hull} fill="#fff" />
      <clipPath id="g-hull"><path d={hull} /></clipPath><path clip-path="url(#g-hull)" d={`M0 0h${wide}v${nose * .8}Q${m} ${nose * .96} 0 ${nose * .8}z`} fill={tip} />
    </svg>
  )
}

/** The way through the stars. It says itself where the rocket is, picture after picture, so that only what comes down is drawn anew. */
interface Falls { x: number; y: number; form: Form; colour: number; good: boolean; key: number; past?: boolean }
function Sky({ flight: { form, colour, only, others, need, speed }, box, ship, wide, high, label, idle, onGood, onDone }: { flight: Flight; box: Box; ship: (x: number, tilt: number) => void; wide: number; high: number; label: string; idle: boolean; onGood: () => void; onDone: () => void }) {
  const [got, gotNow, setGot] = useNow(0), [falls, fallsNow, setFalls] = useNow<Falls[]>([]), me = useRef(box.w / 2), aim = useRef(box.w / 2), since = useRef(1), nr = useRef(0), missed = useRef(0), over = useRef(false), star = Math.max(44, Math.min(box.w, box.h) * .13), hue = colour ?? (form === 'star' ? 7 : 6)
  useFrames(s => {
    if (over.current) return
    since.current += s; let all = fallsNow.current
    if (since.current > .3 / speed) {
      since.current = 0; const k = nr.current++, good = !only || k % 2 === 0 || missed.current > 2, other = others[k % 3 % Math.max(1, others.length)]
      // Who does not catch any gets one right in front of the nose.
      all = [...all, { x: missed.current > 2 && good ? me.current : box.w * (.12 + .76 * ((k * 37 + 13) % 100) / 100), y: -star, ...(good ? { form, colour: hue } : other!), good, key: k }]
    }
    const by = aim.current - me.current; me.current += by * Math.min(1, s * 7); ship(me.current, Math.max(-16, Math.min(16, by * .16)))
    const y = box.h - high * .72, hits = (f: Falls) => !f.past && Math.abs(f.x - me.current) < wide * .55 && Math.abs(f.y - y) < high * .46
    all = all.map(f => ({ ...f, y: f.y + box.h * speed * s })).filter(f => { if (f.y < box.h + star) return true; if (f.good) missed.current++; return false })
    const hit = all.find(hits)
    if (hit?.good) { all = all.filter(f => f !== hit); missed.current = 0; setGot(gotNow.current + 1); onGood(); if (gotNow.current >= need) { over.current = true; setFalls([]); onDone(); return } } else if (hit) all = all.map(f => f === hit ? { ...f, past: true } : f)
    setFalls(all)
  }, true)
  const steer = (e: PointerEvent) => { aim.current = e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left; hold(e, { move: p => { aim.current = p.x } }) }
  return (
    <>
      {falls.map(f => <span key={f.key} class="act-star" data-good={f.good ? '' : undefined} style={{ transform: `translate(${f.x - star / 2}px, ${f.y - star / 2}px)`, width: `${star}px`, height: `${star}px`, opacity: f.past ? .3 : 1 }}><Shape form={f.form} colour={f.colour} /></span>)}
      <span class="act-got" role="img" aria-label={`${got} / ${need}`}>{Array.from({ length: need }, (_, i) => <i key={i} data-on={i < got ? '' : undefined}><Shape form={form} colour={hue} /></i>)}</span>
      <button type="button" class="act-steer" aria-label={label} onPointerDown={steer} onKeyDown={e => { const to = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (to) { e.preventDefault(); aim.current = Math.max(0, Math.min(box.w, aim.current + to * box.w * .16)) } }} />
      {idle && <Hand from={{ x: box.w * .3, y: box.h * .8 }} to={{ x: box.w * .7, y: box.h * .8 }} />}
    </>
  )
}
/** The moon, a red one, one of ice and one with a ring. */
const PLACES = [['#eceefa', '#cfd3e6'], ['#ff9a6b', '#e67645'], ['#b9f1ee', '#8fdcd8'], ['#ffe08a', '#f2c14e']] as const
const Land = ({ to, box, high, x }: { to: number; box: Box; high: number; x: number }) => { const [light, dark] = PLACES[to]!; return <>
  {to === 3 && <svg class="act-ring" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><ellipse cx="50" cy="20" rx="48" ry="15" fill="none" stroke="#ffb3dc" stroke-width="5" opacity=".8" /></svg>}
  <div class="act-moon" style={{ '--c': light, '--d': dark }} />
  <span class="act-flag" style={{ left: `${Math.min(box.w / 2 + x, box.w - high * .6)}px`, top: `${box.h * .66 - high * .5}px` }}><Friend n={3 + to} size={high * .36} glad /><svg viewBox="0 0 40 80" style={{ width: `${high * .2}px` }} aria-hidden="true"><path d="M6 80V4" stroke="#fff" stroke-width="5" /><path d="M8 5l30 11L8 28z" fill="#ff8ccb" /></svg></span>
</> }

type Phase = 'build' | 'fuel' | 'count' | 'up' | 'fly' | 'land'
function Play({ round, box, w, hint, idle, onGood, onMiss, onDone, onSay, onPaint, onEarn }: Playing<Shapes>) {
  const { holes, pieces, hues, flight, paint } = round, t = w.fly, later = useLater(), clicks = useClicks(), [phase, phaseNow, setPhase] = useNow<Phase>('build'), [fuel, fuelNow, setFuel] = useNow(0), [pumps, , setPumps] = useNow(false), [count, countNow, setCount] = useNow(flight.from), ship = useRef<HTMLDivElement>(null)
  const [half, tray] = sides(box, box.w > box.h ? .58 : holes.length > 24 ? .6 : .56), { board, slim, in_ } = lay(half, holes.length), lies = grid(pieces.length, tray), unit = Math.min(in_.size * .9, 170), small = Math.min(1.300, lies.size * (lies.size < 46 ? .97 : .92) / unit)
  const byId = <T extends { id: string }>(list: T[], id: string) => list.find(x => x.id === id)!, there = (id: string) => in_.at(holes.findIndex(h => h.id === id)), home = (id: string) => lies.at(pieces.findIndex(p => p.id === id))
  const { placed, picked, thing, goal } = useBoard({ goals: holes.map(h => ({ id: h.id, at: there(h.id), reach: in_.size * .7 })), fits: (p, h) => fits(byId(pieces, p), byId(holes, h)), count: pieces.length, onGood, onMiss, onDone: () => { onEarn(); later.after(800, () => { setPhase('fuel'); onSay(t.pump) }) } })
  const fill = (by: number) => { if (phaseNow.current !== 'fuel') return; const f = Math.min(1, fuelNow.current + by); setFuel(f); if (f < 1) return; setPumps(false); onGood(); later.after(500, () => { setPhase('count'); onSay(t.count) }) }
  useFrames(s => { if (fuelNow.current < 1) fill(s * .42) }, phase === 'fuel' && pumps)
  const down = () => {
    if (phaseNow.current !== 'count') return
    onGood(); setCount(countNow.current - 1); if (countNow.current > 0) return
    setPhase('up'); later.after(700, () => onPaint(NIGHT)); onSay(t.off); later.after(UP, () => { setPhase('fly'); onSay(flight.only ? t.only : t.stars) })
  }
  const landed = () => { setPhase('land'); onSay(t.there); later.after(LANDS, () => onDone()) }
  // Above it is the same rocket, only smaller.
  const mid = { x: board.x + board.w / 2, y: board.y + board.h / 2 }, high = Math.min(box.h * .34, box.w * .46 * board.h / board.w), part = high / board.h, wide = board.w * part, to = (x: number, y: number, tilt = 0) => `translate(${x - mid.x}px, ${y - mid.y}px) rotate(${tilt}deg) scale(${part})`, flies = (x: number, tilt: number) => { if (ship.current) ship.current.style.transform = to(x, box.h - high * .68, tilt) }
  const first = pieces.find(p => !placed[p.id]), aim = first && holes.find(h => fits(first, h) && !Object.values(placed).includes(h.id)), name = (x: Shapes['pieces'][number]) => x.size === SMALL ? w.small(w.form[x.form]) : w.form[x.form]
  const pump = { x: tray.x + tray.w / 2, y: tray.y + tray.h / 2 }, large = Math.min(tray.w * .6, tray.h * .8, 250), high_ = phase === 'fly' || phase === 'land', near = 1 - (count - 1) / flight.from
  return (
    <div class="act-all act-space" data-high={high_ || phase === 'up' ? '' : undefined}>
      <div class="act-sky" data-moves={phase === 'fly' ? '' : undefined}>{STARS.map((s, i) => <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, '--s': `${s.r * 2.4}px` }} data-warm={s.warm ? '' : undefined} />)}</div>
      {!high_ && <div class="act-falls"><Sun size={Math.min(box.w, box.h) * .13} left={box.w > box.h} /><Meadow from={(board.y + board.h * .9) / box.h} /></div>}
      {phase === 'build' && <div class="g-tray" style={{ left: `${tray.x}px`, top: `${tray.y}px`, width: `${tray.w}px`, height: `${tray.h}px` }} />}
      {phase === 'land' && <Land to={flight.to} box={box} high={high} x={wide * .8} />}
      <div ref={ship} key={high_ ? phase : 'ground'} class={`act-ship ${phase === 'count' ? 'trembles' : ''} ${phase === 'land' ? 'lands' : ''}`} data-up={phase === 'up' ? '' : undefined} style={{ '--near': `${near}`, transformOrigin: `${mid.x}px ${mid.y}px`, transform: phase === 'fly' ? to(box.w / 2, box.h - high * .68) : phase === 'land' ? to(box.w / 2, box.h * .66 - high / 2) : undefined }}>
        <Rocket paint={paint} area={board} slim={slim} flies={phase === 'up' || phase === 'fly'} burns={phase !== 'build' && phase !== 'fuel' && phase !== 'land'} />
        {holes.map(h => <button type="button" key={h.id} class="g-goal" aria-label={w.hole(name(h))} style={at(there(h.id), in_.size)} {...goal(h.id)}><svg viewBox="0 0 100 100" aria-hidden="true" style={{ width: `${unit * h.size}px`, height: `${unit * h.size}px` }}><path d={FORM[h.form]} transform={h.turn ? `rotate(${h.turn} 50 50)` : undefined} fill="#1c2468" stroke={hues ? COLOURS[h.colour]![0] : '#8f9bd6'} stroke-width="6" stroke-linejoin="round" /></svg></button>)}
        {pieces.map(p => { const hole = placed[p.id]; return <button type="button" key={p.id} class="g-carry" aria-label={name(p)} {...thing(p.id, home(p.id))} style={{ ...at(hole ? there(hole) : home(p.id), unit), '--scale': hole ? 1 : picked === p.id ? Math.max(1, small) : small }}><span class="g-what" style={{ width: `${p.size * 100}%` }}><Shape form={p.form} colour={p.colour} turn={hole ? byId(holes, hole).turn : 0} /></span></button> })}
      </div>
      {phase === 'fuel' && <button type="button" class="act-pump" data-pumps={pumps ? '' : undefined} aria-label={t.pumps} style={at(pump, large)} onPointerDown={e => { if (e.button) return; const el = e.currentTarget; fill(.06); setPumps(true); hold(e, { up: () => { clicks.mark(el); setPumps(false) } }) }} onClick={e => { if (clicks.free(e.currentTarget)) fill(.12) }}><svg viewBox="0 0 100 100" aria-hidden="true"><rect x="22" y="44" width="56" height="50" rx="9" fill="#2f6bff" /><rect x="30" y="58" width="40" height="22" rx="6" fill="#fff" /><rect x="33" y="61" width={34 * fuel} height="16" rx="4" fill="#33bd74" /><g class="act-handle"><path d="M50 46V20" stroke="#0e2350" stroke-width="8" /><path d="M24 16h52" stroke="#f2543d" stroke-width="13" stroke-linecap="round" /></g></svg></button>}
      {phase === 'count' && <button type="button" class="act-count red" aria-label={`${t.count} ${count}`} style={at(pump, Math.min(large, 190))} onPointerDown={e => { if (e.button) return; clicks.mark(e.currentTarget); down() }} onClick={e => { if (clicks.free(e.currentTarget)) down() }}><b key={count}>{count}</b><i /></button>}
      {phase === 'fly' && <Sky flight={flight} box={box} ship={flies} wide={wide} high={high} label={t.steer} idle={idle} onGood={onGood} onDone={landed} />}
      {hint && phase === 'build' && first && aim && <Hand from={home(first.id)} to={there(aim.id)} />}
      {idle && ((phase === 'fuel' && !pumps) || phase === 'count') && <Hand from={pump} />}
    </div>
  )
}
export const shapes: Game<Shapes> = { id: 'shapes', make, task: (_, w) => w.shapes, end: w => w.fly.done, back: ['#8edcff', '#8edcff'], Play }
