import { useEffect, useRef, useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { COLOURS, nth } from '../kids/looks'
import { Bump, Car, Flag, Horn, OneWheel, PAINTS, Puddle, Star, WHEELS } from './Cars'
import type { Form } from './forms'
import type { Game, Playing } from './game'
import { Hand, useLater } from './parts'
import { useKept } from './keep'
import { begin, go, honk, LEAD, lies, make, road, type Land, type Racing, type Row, type Sign } from './racing'
import { Shape, Thing } from './Thing'
import { sound } from './sounds'
import type { Words } from './words'

/** Between two lights, and how long it drives off before the end is said. */
const LIGHT = 650, AWAY = 900
/** After so many pixels the lines on the road and what grows beside it look the same again, and the hills. */
const TILE = 280, FAR = 1180
/** Of each land the sky, the hills, the ground, and what lies beside the road: a flower with its middle, a stone, or a bit of snow. */
const LOOKS: Record<Land, { sky: string; hill: string; ground: string; beside: readonly (readonly [string, string])[] }> = {
  meadow: { sky: '#8edcff', hill: '#33bd74', ground: '#5dd88b', beside: [['#fff', '#ffcb2e'], ['#ff8ccb', '#fff'], ['#ffcb2e', '#f2543d'], ['#b394ff', '#ffcb2e'], ['#ff8ccb', '#fff'], ['#fff', '#ffcb2e']] },
  desert: { sky: '#aee6f2', hill: '#e3a552', ground: '#f3cd83', beside: [['#d9a85c', '#c48f45'], ['#c9955a', '#b07d43'], ['#e0b46c', '#cb9750']] },
  snow: { sky: '#b9dcf2', hill: '#d6e7f5', ground: '#f1f8ff', beside: [['#fff', '#dbeaf7'], ['#dceaf7', '#fff']] },
  evening: { sky: '#54479b', hill: '#27407c', ground: '#38599a', beside: [['#8f9be8', '#ffe08a'], ['#c08ad8', '#ffe08a']] },
}
/** The car of the last time. */
let mine = 0, round_ = 0
const nameOf = (s: Sign, asks: Racing['asks'], w: Words) => asks === 'colour' ? w.colours[s as number]! : asks === 'shape' ? w.form[s as Form] : `${s}`
/** What a gate shows, or what is asked for. */
const Shows = ({ of, asks }: { of: Sign; asks: Racing['asks'] }) => asks === 'colour' ? <i class="g-hue" style={{ background: COLOURS[of as number]![0] }} /> : asks === 'shape' ? <Shape form={of as Form} colour={5} /> : <b>{of}</b>
/** As many dots as the number, as on a die. */
const Dots = ({ n }: { n: number }) => <span class="g-pips" style={{ '--n': n < 5 ? 2 : n < 7 ? 3 : 4 }}>{Array.from({ length: n }, (_, i) => <i key={i} />)}</span>
const Asked = ({ row, asks, w }: { row: Row; asks: Racing['asks']; w: Words }) => <span class="g-asked" role="img" aria-label={row.says ?? nameOf(row.asks!, asks, w)} style={{ '--long': row.says?.length ?? 1 }}>{row.says ? <b>{row.says}</b> : asks === 'number' ? <Dots n={row.asks as number} /> : <Shows of={row.asks!} asks={asks} />}</span>

function Play({ round, box, look, w, hint, onGood, onMiss, onDone, onPaint }: Playing<Racing>) {
  const { rows, asks, need } = round, o = road(box), later = useLater(), each = lies(round, o), nose = o.from + o.car / 2
  const [light, setLight] = useState(0), [paint, setPaint] = useKept(mine, 'paint'), [wheels, setWheels] = useKept(round_, 'wheels'), [jumps, setJumps] = useState(false), [toots, setToots] = useState(0), [lane, setLane] = useKept(1, 'lane'), [now, setNow] = useKept(begin, 'trip'), [got, setGot] = useKept<readonly number[]>([], 'got'), [wet, setWet] = useState(false), [gone, setGone] = useState(false)
  const trip = useRef(now), steer = useRef(lane), course = useRef<HTMLDivElement>(null), dash = useRef<HTMLDivElement>(null), verge = useRef<HTMLDivElement>(null), hills = useRef<HTMLDivElement>(null), size = useRef({ each, up: o.up, far: FAR }), presses = useRef(false), tell = useRef({ onGood, onMiss, onDone }), runs = light === 3
  const looks = LOOKS[round.land]; useEffect(() => onPaint(looks.sky), [])
  const grown = o.side < 90 ? 1 : Math.min(1, o.side / 234) // the trees stay below the bar
  size.current = { each, up: o.up, far: FAR * grown }; tell.current = { onGood, onMiss, onDone }
  /** Only these four move all the time; everything else is drawn again when something happens. */
  const paintRoad = () => {
    const { each, up } = size.current, d = trip.current.p * each, to = (el: HTMLElement | null, n: number) => { if (el) el.style.transform = up ? `translate3d(0,${n.toFixed(1)}px,0)` : `translate3d(${(-n).toFixed(1)}px,0,0)` }
    to(course.current, d); to(dash.current, d % TILE); to(verge.current, d % TILE); if (!up) to(hills.current, d * .25 % size.current.far)
  }
  useEffect(paintRoad)
  const drive = (n: number) => { const to = Math.max(0, Math.min(2, n)); if (to !== steer.current) { steer.current = to; setLane(to) } }
  useEffect(() => {
    if (!runs) return undefined
    let before = 0, frame = 0
    const step = (time: number) => {
      const [t, what] = go(trip.current, before ? (time - before) / 1000 : 0, steer.current, round), { next: row, away } = trip.current; before = time; trip.current = t; paintRoad()
      if (what === 'star' || what === 'gate') { setGot(all => [...all.slice(-4), row]); tell.current.onGood() }
      if (what === 'puddle') { setWet(true); later.after(800, () => setWet(false), true) }
      if (what === 'bump') { setJumps(true); later.after(650, () => setJumps(false), true) }
      if (what === 'shut') tell.current.onMiss()
      if (what || t.next !== row || t.away !== away) setNow(t)
      if (what === 'finish') { setGone(true); later.after(AWAY, () => tell.current.onDone()) } else frame = requestAnimationFrame(step)
    }
    const keys = (e: KeyboardEvent) => { const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); drive(steer.current + by) } }
    frame = requestAnimationFrame(step); addEventListener('keydown', keys)
    return () => { cancelAnimationFrame(frame); removeEventListener('keydown', keys) }
  }, [runs])
  const start = () => { if (light) return; mine = paint; round_ = wheels; setLight(1); later.after(LIGHT, () => setLight(2), true); later.after(LIGHT * 2, () => setLight(3), true) }
  const toot = () => { const t = honk(trip.current, round); setToots(n => n + 1); sound('toot'); if (t !== trip.current) { trip.current = t; setNow(t); tell.current.onGood(); later.after(350, () => sound('duck'), true) } }
  const under = (e: PointerEvent) => { const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); drive(Math.floor(((o.up ? e.clientX - b.left : e.clientY - b.top) - o.side) / o.lane)) }

  const seen = Math.ceil(round.ahead / round.gap) + 2, end = now.end, ahead = Array.from({ length: seen + 1 }, (_, i) => now.next - 1 + i).filter(i => i >= 0 && (end === null || i + LEAD < end)), next = rows[now.next % rows.length]!, asked = asks && ahead.filter(i => i >= now.next).map(i => rows[i % rows.length]!).find(r => r.gates), long = 3 * o.lane, mid = (l: number) => o.side + (l + .5) * o.lane
  /** A place on the road: so far along it, in this lane. */
  const place = (along: number, l: number) => o.up ? { left: `${mid(l)}px`, top: `${-along}px` } : { left: `${along}px`, top: `${mid(l)}px` }, far = Math.min(1, now.stars / need), track = [far, Math.min(1, far * .95 + Math.sin(far * 9) * .045 + .015), Math.min(1, far * .92 + Math.sin(far * 7 + 2) * .05)]
  // On a screen that stands all of it goes between the question and the car.
  const above = asks ? 134 : 72, below = nose + 10, tight = o.up ? Math.min(1, (box.h - above - below) / 335) : 1, lamp = Math.min(92, o.up ? box.w * .2 : box.h * .22) * tight, gate = { '--gate': `${o.lane * .9}px`, '--post': `${Math.min(o.lane * .5, each * .36)}px` }
  return (
    <div class="g-race" data-up={o.up || undefined} data-land={round.land}>
      {!o.up && <div class="g-far" ref={hills} aria-hidden="true" style={{ height: `${o.side}px` }}><Scenery land={round.land} size={grown} wide={box.w} /></div>}
      <i class="g-grass" aria-hidden="true" style={{ background: looks.ground, ...(o.up ? { inset: 0 } : { left: 0, right: 0, top: `${o.side - 8}px`, bottom: 0 }) }} />
      <div class="g-verge" ref={verge} aria-hidden="true" style={o.up ? { inset: `${-TILE}px 0 0` } : { inset: `${o.side + long}px ${-TILE}px 0 0` }}>{o.up ? <><Verge of={looks.beside} style={{ left: 0, width: `${o.side}px`, height: '100%' }} /><Verge of={looks.beside} style={{ right: 0, width: `${o.side}px`, height: '100%' }} /></> : <Verge of={looks.beside} style={{ left: 0, width: '100%', height: '100%' }} />}</div>
      <div class="g-road" aria-hidden="true" style={o.up ? { left: `${o.side}px`, width: `${long}px`, top: 0, bottom: 0 } : { left: 0, right: 0, top: `${o.side}px`, height: `${long}px` }}><div ref={dash} style={{ inset: o.up ? `${-TILE}px 0 0` : `0 ${-TILE}px 0 0` }}>{[1, 2].map(n => <i key={n} style={o.up ? { left: `${n * o.lane - 4}px` } : { top: `${n * o.lane - 4}px` }} />)}</div></div>
      <div class="g-course" ref={course} style={o.up ? { top: `${box.h - nose}px`, left: 0 } : { left: `${nose}px`, top: 0 }}>
        {ahead.map(i => { const r = rows[i % rows.length]!, along = (i + LEAD) * each, has = got.includes(i); return r.ducks ? [0, 1, 2].map(l => <span key={`${i}.${l}`} class="act-ducks" data-away={now.away === i || i < now.next || undefined} aria-hidden="true" style={{ ...place(along, l), '--s': `${o.thing * .86}px`, '--late': `${l * .09}s`, '--off': `${(3.4 - l) * o.lane}px` }}><Thing name="duck" /></span>) : r.gates
          ? r.gates.map((s, l) => <span key={`${i}.${l}`} class="g-gate" role="img" aria-label={`${w.racing.gate(l + 1)}: ${nameOf(s, asks, w)}`} data-asks={asks} data-open={has && l === r.right || undefined} data-shut={now.shut && i === now.next && l === lane || undefined} style={{ ...place(along, l), ...gate, ...(asks === 'colour' && { '--c': COLOURS[s as number]![0] }) }}><Shows of={s} asks={asks} /></span>)
          : [<span key={i} class="g-star" data-got={has || undefined} aria-hidden="true" style={{ ...place(along, r.star!), '--s': `${o.thing}px` }}><Star /></span>, ...r.puddles.map(l => <span key={`${i}.${l}`} class="g-puddle" aria-hidden="true" style={{ ...place(along, l), '--s': `${Math.min(o.thing * 1.3, each * .5)}px` }}><Puddle /></span>), r.bump !== null && <span key={`${i}.b`} class="g-puddle" aria-hidden="true" style={{ ...place(along, r.bump), '--s': `${Math.min(o.thing * 1.2, each * .46)}px` }}><Bump /></span>] })}
        {end !== null && <i class="g-finish" aria-hidden="true" style={o.up ? { left: `${o.side}px`, top: `${-end * each - 44}px`, width: `${long}px`, height: '44px' } : { left: `${end * each}px`, top: `${o.side}px`, width: '44px', height: `${long}px` }} />}
      </div>
      <div class="g-driver act-driver" data-wet={wet || undefined} data-jumps={jumps || undefined} data-gone={gone || undefined} aria-hidden="true" style={o.up ? { left: `${mid(0)}px`, top: `${box.h - o.from}px`, translate: `calc(${lane * o.lane}px - 50%) -50%` } : { left: `${o.from}px`, top: `${mid(0)}px`, translate: `-50% calc(${lane * o.lane}px - 56%)` }}><span><Car paint={paint} wheels={wheels} look={look} up={o.up} wide={o.car} /></span>{wet && [0, 1, 2, 3, 4].map(k => <i key={k} class="act-splash" style={{ '--a': `${k * 40 - 170}deg` }} />)}{toots > 0 && <b key={toots} class="act-toot">{w.racing.toot}</b>}</div>
      <div class="g-lanes" onPointerDown={e => { if (runs && !e.button) { presses.current = true; under(e) } }} onPointerMove={e => { if (runs && presses.current) under(e) }} onPointerUp={() => { presses.current = false }} onPointerCancel={() => { presses.current = false }}>{[0, 1, 2].map(l => <button type="button" key={l} aria-label={w.racing.lane(l + 1)} aria-pressed={lane === l} disabled={!runs || gone} onClick={() => drive(l)} style={o.up ? { left: `${o.side + l * o.lane}px`, top: `${o.top}px`, width: `${o.lane}px`, bottom: 0 } : { top: `${o.side + l * o.lane}px`, left: 0, right: 0, height: `${o.lane}px` }} />)}</div>
      {runs && !gone && <button type="button" class="act-horn" aria-label={w.racing.horn} data-calls={next.ducks && now.away !== now.next && now.waits > 0 || undefined} style={o.up ? { right: '10px', top: `${o.top * (asks ? 2 : 1) + 12}px` } : { right: '14px', bottom: '14px' }} onClick={toot}><Horn /></button>}
      <div class="g-top" style={{ height: `${o.top}px` }}>
        <span class="g-got" role="img" aria-label={w.racing.stars(Math.min(now.stars, need), need)}><Star /><b>{now.stars}</b></span>
        <span class="g-track-line" aria-hidden="true"><i>{[2, 1, 0].map(i => <s key={i} data-me={!i || undefined} style={{ left: `${track[i]! * 100}%` }}><Figure look={i ? nth(i * 3 + paint) : look} /></s>)}</i><Flag /></span>
        {!o.up && asked && <Asked row={asked} asks={asks} w={w} />}
      </div>
      {o.up && asked && <div class="g-top second" style={{ top: `${o.top}px` }}><Asked row={asked} asks={asks} w={w} /></div>}
      {light < 3 && <div class="g-start" data-up={o.up || undefined} style={o.up ? { '--tight': tight, paddingTop: `${above}px`, paddingBottom: `${below}px` } : undefined}>
        <span class="g-lit" style={{ '--l': `${lamp}px` }}><button type="button" class="g-lights" aria-label={w.racing.start} onClick={start} data-light={light}><i /><i /><i /></button>{hint && !light && <Hand from={o.up ? { x: lamp * 1.65, y: lamp * .65 } : { x: lamp * .65, y: lamp * 1.65 }} />}</span>
        <div role="radiogroup" aria-label={w.racing.which}>{PAINTS.map((_, i) => <button type="button" key={i} role="radio" aria-checked={paint === i} aria-label={w.racing.car(i + 1)} disabled={light > 0} onClick={() => setPaint(i)}><Car paint={i} wheels={wheels} look={look} wide={Math.min(116, box.w * .2, box.h * .24) * tight} /></button>)}</div>
        <div role="radiogroup" class="act-wheels" aria-label={w.racing.wheels}>{Array.from({ length: WHEELS }, (_, i) => <button type="button" key={i} role="radio" aria-checked={wheels === i} aria-label={w.racing.wheel[i]!} disabled={light > 0} onClick={() => setWheels(i)}><OneWheel kind={i} /></button>)}</div>
      </div>}
      {runs && !gone && next.ducks && now.waits > 0 && now.away !== now.next && <Hand from={o.up ? { x: box.w - 46, y: o.top * (asks ? 2 : 1) + 48 } : { x: box.w - 50, y: box.h - 50 }} />}
      {hint && runs && !gone && !next.ducks && (next.right ?? next.star) !== lane && <Hand from={o.up ? { x: mid(next.right ?? next.star!), y: box.h - o.from } : { x: nose + o.lane, y: mid(next.right ?? next.star!) }} />}
    </div>
  )
}
/** What grows beside the road, the same again every so many pixels. */
const Verge = ({ of, style }: { of: readonly (readonly [string, string])[]; style: Record<string, string | number> }) => <svg style={style} aria-hidden="true"><defs><pattern id="g-verge" width={TILE} height={TILE} patternUnits="userSpaceOnUse">{([[24, 40], [150, 96], [88, 170], [226, 30], [20, 236], [204, 216]] as const).map(([x, y], i) => [x, y, ...of[i % of.length]!] as const).map(([x, y, a, b]) => <g key={`${x}.${y}`} fill={a}>{[0, 1, 2, 3, 4].map(i => <circle key={i} cx={x + 8 * Math.sin(i * 1.2566)} cy={y - 8 * Math.cos(i * 1.2566)} r="6" />)}<circle cx={x} cy={y} r="5" fill={b} /></g>)}</pattern></defs><rect width="100%" height="100%" fill="url(#g-verge)" /></svg>
/** Where something grows on the hills: from the left, where its middle is, and how large. */
const GROWS = [[120, 128, 34], [420, 116, 42], [820, 122, 36], [1060, 128, 40]] as const
const Growing = ({ land }: { land: Land }) => land === 'desert' ? <g fill="none" stroke="#3f9a63" stroke-width="17" stroke-linecap="round" stroke-linejoin="round">{GROWS.map(([x, y, r]) => <path key={x} d={`M${x} 200V${y - r + 8}M${x} ${y + 34}h-${r - 8}v-${r - 12}M${x} ${y + 20}h${r - 6}v-${r - 16}`} />)}</g>
  : land === 'snow' ? <>{GROWS.map(([x, y, r]) => <g key={x}><path d={`M${x} 206V${y + 40}`} stroke="#7a4a20" stroke-width="12" /><path d={`M${x} ${y - r - 14}l${r} ${r + 24}h-${r * .3}l${r * .5} ${r * .8}H${x - r * 1.2}l${r * .5}-${r * .8}h-${r * .3}z`} fill="#2f8a6b" /><path d={`M${x} ${y - r - 14}l${r * .5} ${(r + 24) / 2}q-${r * .25} 8-${r * .5} 0t-${r * .5} 0z`} fill="#fff" /></g>)}</>
  : <><g stroke="#7a4a20" stroke-width="12"><path d="M120 160v44M420 158v44M820 158v44M1060 168v44" /></g><g fill={land === 'evening' ? '#1b2d5e' : '#1f9a59'}>{GROWS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</g></>
/** The clouds; in the evening the moon and the stars. */
const Above = ({ land }: { land: Land }) => land === 'evening' ? <><path d="M300 16a34 34 0 1 0 24 56 28 28 0 0 1-24-56z" fill="#ffe9a8" /><g fill="#ffe9a8">{[[80, 40, 4], [190, 70, 3], [480, 30, 4], [600, 64, 3], [720, 26, 4], [900, 50, 3], [1020, 30, 4], [1130, 66, 3]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</g></> : <g fill="#fff"><circle cx="250" cy="40" r="24" /><circle cx="286" cy="44" r="30" /><circle cx="322" cy="50" r="20" /><circle cx="930" cy="28" r="20" /><circle cx="960" cy="32" r="26" /></g>
const Scenery = ({ land, size, wide, n = Math.ceil(wide / FAR / size) + 1 }: { land: Land; size: number; wide: number; n?: number }) => <svg width={FAR * n * size} height={300 * size} viewBox={`0 0 ${FAR * n} 300`}>{Array.from({ length: n }, (_, i) => i * FAR).map(x => <g key={x} transform={`translate(${x} 0)`}><path d="M-2 300V170h2q150-70 330-20t330-10 260 10 260 20h2v130z" fill={LOOKS[land].hill} /><Growing land={land} /><Above land={land} /></g>)}</svg>
export const racing: Game<Racing> = { id: 'racing', make, task: (r, w) => r.asks ? w.racing[r.asks] : w.racing.catch, end: w => w.racing.cup, back: ['#8edcff', '#8edcff'], Play }
