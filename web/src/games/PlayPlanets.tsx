/** Learning the planets: what they look like, their row from the sun, what is special about each, flying to them, and how large they are. */
import { useEffect, useRef } from 'preact/hooks'
import { loadMore, speaks } from '../kids/sound'
import { useBoard } from './board'
import type { Game, Playing } from './game'
import { lately, longAgo, saw } from './lately'
import { near, type Point } from './lay'
import { useNaming } from './naming'
import { at, Hand, useLater } from './parts'
import { ANSWER, laySky, make, orbit, PLANETS, SCALE, type Planet, type Sky } from './planets'
import { ofLevel, PlanetFilm } from './PlanetFilm'
import { Globe, Riddle, Rocket, SunBall } from './Planets'
import { Carry, useFrames, useNow } from './scene'
import { sound } from './sounds'
import './planets.css'

/** So long one hears what is special about it before the next question; how long the poster stays after it was turned back; and so long the bell rings before a name is said. */
const TELLS = 1500, AGAIN = 4000, RINGS = 600
const STARS = Array.from({ length: 40 }, (_, i) => ({ x: i * 37 % 100, y: i * 61 % 97, s: 3 + i % 3 * 2, warm: i % 7 === 0 }))

/** At the end, by itself: where they all belong. */
function Together({ box }: { box: Playing<Sky>['box'] }) {
  const [t, now, setT] = useNow(0); useFrames(dt => setT(now.current + dt), true)
  const unit = Math.min(box.w, box.h), all = PLANETS.map((p, i) => ({ p, ...orbit(box, i, t), size: Math.max(20, unit * (.05 + SCALE[p] * .1)) })), sun = unit * .19
  return (
    <div class="sky-together">
      <svg aria-hidden="true" width={box.w} height={box.h}>{all.map(o => <ellipse key={o.p} class="sky-orbit" cx={box.w / 2} cy={box.h / 2} rx={o.rx} ry={o.ry} />)}</svg>
      <span class="sky-sun" style={at({ x: box.w / 2, y: box.h / 2 }, sun)}><SunBall glad /></span>
      {all.map(o => <span key={o.p} class="sky-goes" style={{ width: `${o.size}px`, height: `${o.size}px`, transform: `translate(${o.x - o.size / 2}px, ${o.y - o.size / 2}px)` }}><Globe of={o.p} glad /></span>)}
    </div>
  )
}

function Play({ round, box, w, look, who, hint, idle, onGood, onMiss, onDone, onSay, onEarn, onTurn }: Playing<Sky>) {
  const t = w.planets, { kind, shown, tray, asks, list } = round, later = useLater(), naming = useNaming(), lay = laySky(box, round), [star, starNow, setStar] = useNow<Planet | ''>(''), end = !!star, [, had, setHad] = useNow<readonly Planet[]>([], 'had'), [away, , setAway] = useNow(false), [turn, turnNow, setTurn] = useNow(0, 'turn'), [glad, gladNow, setGlad] = useNow<Planet | ''>(''), [no, , setNo] = useNow(''), [rides, ridesNow, setRides] = useNow(false), left = useRef<Point>({ x: 0, y: 0 })
  const placeOf = (p: Planet) => lay.places[shown.indexOf(p)]!, liesAt = (p: Planet) => lay.tray(tray.indexOf(p))
  /** How large it is drawn within its place: in the row one sees which is large, and where they only have to be known they are all as large. */
  const scale = (p: Planet) => kind === 'match' || kind === 'flight' ? 1 : kind === 'size' ? SCALE[p] : .3 + SCALE[p] * .7
  /** After the last name comes a short film about one of them: of which it was not there for the longest time. */
  const finish = () => { onEarn(); const [of] = longAgo(ofLevel(had.current), lately(who, 'planets.film'), 1); saw(who, 'planets.film', [of!]); naming.then(kind === 'size' ? 1400 : 900, () => setStar(of!)) }
  useEffect(() => { if (speaks.peek()) void loadMore('sky') }, [])
  const { placed, picked, thing, goal } = useBoard({
    goals: shown.map((p, i) => ({ id: p, at: lay.places[i]!, reach: lay.size * .8 })), fits: (a, b) => a === b, count: tray.length,
    onGood: p => { setHad([...had.current, p as Planet]); sound('plop'); onSay(t.about[p as Planet]); naming.name(t.is[p as Planet]); onGood() }, onMiss: p => { onSay(t.that[p as Planet]); onMiss() }, onDone: finish,
  })
  const shows = () => { setAway(false); later.after(AGAIN, () => { if (!starNow.current) setAway(true) }, true) }
  useEffect(() => { if (round.away) later.after(round.away * 1000, () => { if (!starNow.current) setAway(true) }, true) }, [])
  const next: Planet | undefined = kind === 'who' ? (glad ? undefined : asks[turn] && ANSWER[asks[turn]!]) : kind === 'flight' ? list[turn] : undefined
  const answer = (p: Planet) => {
    if (gladNow.current || starNow.current) return
    if (p !== ANSWER[asks[turnNow.current]!]) { onSay(t.that[p]); setNo(p); later.after(450, () => setNo(''), true); onMiss(); return }
    setHad([...had.current, p]); setGlad(p); sound('ding'); onSay(t.about[p]); naming.name(t.is[p], RINGS); onGood()
    if (turnNow.current + 1 === asks.length) finish(); else naming.then(TELLS, () => { setGlad(''); setTurn(turnNow.current + 1); onSay(''); onTurn(turnNow.current) })
  }
  const visit = () => { const p = list[turnNow.current]; if (!p) return; setHad([...had.current, p]); setTurn(turnNow.current + 1); const last = turnNow.current === list.length; sound(last ? 'ding' : 'swish'); onSay(t.about[p]); naming.name(t.is[p], last ? RINGS : 0); onGood(); if (last) finish() }
  const over = (q: Point) => { const p = list[turnNow.current]; if (p && near(q, placeOf(p)) < lay.size * .52) visit() }
  /** Left on another one: it says who it is, and the rocket goes back to where it was. */
  const lands = (q: Point) => { over(q); const p = shown.find(p => near(q, placeOf(p)) < lay.size * .52); if (p && !list.slice(0, turnNow.current).includes(p)) { onSay(t.that[p]); onMiss() } }
  /** It stands beside the face of the planet it flew to. */
  const beside = (p: Planet): Point => { const q = placeOf(p), by = lay.size * .36; return { x: Math.min(q.x + by, box.w - by), y: Math.max(q.y - by, by) } }
  const rocket = kind === 'flight' && turn ? beside(list[turn - 1]!) : lay.start, stops = [lay.start, ...list.slice(0, turn).map(placeOf)], first = tray.find(p => !placed[p])
  /** So many small pictures beside each other in the strip above. */
  const stamp = (n: number, gap: number) => { const s = Math.min(lay.strip.h - 14, (Math.min(lay.strip.w, 760) - 26 - gap * (n - 1)) / n); return { width: `${s}px`, height: `${s}px` } }
  const line = (all: Point[]) => all.map((p, i) => `${i ? 'L' : 'M'}${Math.round(p.x)} ${Math.round(p.y)}`).join(''), tag = (p: Planet) => <span class="sky-name">{t.name[p]}</span>
  const face = (p: Planet, more: { pale?: boolean; glad?: boolean } = {}) => <span class="sky-place" style={{ width: `${Math.round(100 * scale(p))}%` }}><Globe of={p} {...more} /></span>, strip = { left: `${lay.strip.x}px`, top: `${lay.strip.y}px`, width: `${lay.strip.w}px`, height: `${lay.strip.h}px` }
  return (
    <div class="act-all" data-next={end ? undefined : next} style={{ '--sky': `${lay.size}px` }}>
      {star && <div class="sky-dark" />}
      <div class="sky-stars" aria-hidden="true">{STARS.map((s, i) => <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, '--s': `${s.s}px`, '--d': `${i % 5 * .7}s` }} data-warm={s.warm ? '' : undefined} />)}</div>
      {star ? <PlanetFilm of={star} who={who} box={box} look={look} w={w} onSay={onSay} onDone={onDone} end={() => <Together box={box} />} /> : <>
        {(kind === 'row' || kind === 'all') && <div class="sky-strip" style={strip}><button type="button" class="sky-poster" aria-label={t.poster} data-away={away ? '' : undefined} disabled={!round.away} onClick={shows}>{away ? <svg class="sky-look" viewBox="0 0 100 60" aria-hidden="true"><path d="M6 30Q50-14 94 30 50 74 6 30z" fill="#fff" /><circle cx="50" cy="30" r="15" fill="#3f8cff" /><circle cx="50" cy="30" r="7" fill="#12224f" /></svg> : <><span class="sky-mini" style={stamp(9, 6)}><SunBall /></span>{PLANETS.map(p => <span key={p} class="sky-mini" style={stamp(9, 6)} data-of={p}><Globe of={p} plain /></span>)}</>}</button></div>}
        {kind === 'who' && asks[turn] && <div class="sky-strip" style={strip}><span class="sky-card" key={turn}><Riddle of={asks[turn]!} /></span></div>}
        {kind === 'flight' && <div class="sky-strip" style={strip}><span class="sky-list" role="img" aria-label={t.list}>{list.map((p, i) => <span key={p} class="sky-mini" style={stamp(list.length, 14)} data-of={p} data-done={i < turn ? '' : undefined} data-now={i === turn ? '' : undefined}><Globe of={p} plain /></span>)}</span></div>}
        {(lay.path.length > 0 || kind === 'flight') && <svg class="sky-path" aria-hidden="true" width={box.w} height={box.h}><path d={line(kind === 'flight' ? stops : lay.path)} data-flown={kind === 'flight' ? '' : undefined} /></svg>}
        {lay.sun && <span class="sky-sun" style={at(lay.sun, lay.size)}><SunBall /></span>}
        {kind === 'size' && <svg class="sky-wedge" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true" style={{ left: `${lay.places[0]!.x - lay.size / 2}px`, top: `${lay.places[0]!.y + lay.size / 2 + 2}px`, width: `${lay.places.at(-1)!.x - lay.places[0]!.x + lay.size}px`, height: `${Math.max(8, lay.size * .16)}px` }}><path d="M0 9.500 100 0V10H0z" fill="#ffd23f" /></svg>}
        {shown.map((p, i) => {
          const where = at(lay.places[i]!, lay.size)
          if (kind === 'who' || kind === 'flight') { const been = list.slice(0, turn).includes(p), said = glad === p; return <button type="button" key={p} class={`sky-planet ${no === p ? 'g-no' : ''}`} data-planet={p} data-glad={said ? '' : undefined} data-been={been ? '' : undefined} aria-label={t.name[p]} style={where} onClick={() => { if (kind === 'who') answer(p); else onSay(t.that[p]) }}>{face(p, { glad: said || been })}{(kind === 'flight' || said) && tag(p)}</button> }
          return tray.includes(p)
            ? <button type="button" key={`g${p}`} class="g-goal sky-goal" aria-label={t.place(t.name[p])} style={where} {...goal(p)}>{kind === 'match' ? <span class="sky-place" style={{ width: '100%' }}><Globe of={p} pale /></span> : <span class="sky-place sky-empty" style={{ width: `${Math.round(100 * (round.even || kind !== 'size' ? .9 : scale(p)))}%` }} />}</button>
            : <span key={p} class="sky-there" style={where}>{face(p)}{tag(p)}</span>
        })}
        {tray.map(p => { const on = !!placed[p], s = on ? lay.size : lay.lies; return <button type="button" key={p} class="g-carry sky-carry" aria-label={t.name[p]} {...thing(p, liesAt(p))} style={{ ...at(on ? placeOf(p) : liesAt(p), s), '--scale': picked === p ? 1.1 : 1 }}>{face(p, { glad: on })}{tag(p)}</button> })}
        {kind === 'flight' && <Carry at={rides ? left.current : rocket} size={lay.size * .72} kind="sky-rocket" label={t.rocket} off={turn === list.length} onMove={q => { left.current = rocket; setRides(!!q); if (q) over(q) }} onDrop={lands} onStill={() => onSay(t.drag)} onTap={() => { if (!ridesNow.current) visit() }}><Rocket /></Carry>}
        {first && !picked && (hint ? <Hand from={liesAt(first)} to={placeOf(first)} /> : idle && <Hand from={liesAt(first)} />)}
        {kind === 'who' && next && hint && <Hand from={placeOf(next)} />}
        {kind === 'flight' && next && (hint || idle) && <Hand from={rocket} to={placeOf(next)} />}
      </>}
    </div>
  )
}
export const planets: Game<Sky> = { id: 'planets', make, names: true, task: (r, w, turn) => r.kind === 'who' ? w.planets.who[r.asks[turn] ?? r.asks[0]!] : w.planets.ask[r.kind], end: w => w.planets.done, back: ['#1c2a5e', '#22336f'], Play }
