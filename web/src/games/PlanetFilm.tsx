/** The short film after a level with the planets. What one sees of them are real photos; what they are likened to is drawn. */
import type { ComponentChildren, JSX } from 'preact'
import { Figure } from '../kids/Figure'
import type { Look } from '../kids/looks'
import { boxed, Film, place } from './Film'
import type { Box } from './lay'
import deimos from './pictures/sky/deimos.webp'
import earth from './pictures/sky/earth.webp'
import faint from './pictures/sky/faint.webp'
import jupiter from './pictures/sky/jupiter.webp'
import mars from './pictures/sky/mars.webp'
import mercury from './pictures/sky/mercury.webp'
import moon from './pictures/sky/moon.webp'
import moons from './pictures/sky/moons.webp'
import neptune from './pictures/sky/neptune.webp'
import phobos from './pictures/sky/phobos.webp'
import probe from './pictures/sky/probe.webp'
import rover from './pictures/sky/rover.webp'
import saturn from './pictures/sky/saturn.webp'
import station from './pictures/sky/station.webp'
import storm from './pictures/sky/storm.webp'
import uranus from './pictures/sky/uranus.webp'
import venus from './pictures/sky/venus.webp'
import volcano from './pictures/sky/volcano.webp'
import { PLANETS, type Planet } from './planets'
import { SunBall } from './Planets'
import { beside, FACTS, SIZES, type Fact } from './skyfilm'
import { drawing } from './Thing'
import type { ThingName } from './things'
import type { Words } from './words'
import './planetfilm.css'

/** So long its first line is there at least, and all of them going round the sun at the end. */
const COMES = 3200, ROUNDS = 3600
const PHOTO = { mercury, venus, earth, mars, jupiter, saturn, uranus, neptune, moon, phobos, deimos, moons, probe }
type Photo = keyof typeof PHOTO

interface Seen { of: Planet; field: Box; look: Look; name: string }
/** What is seen: in a frame, as a photo has one, or free among the stars. */
const Stage = ({ field, kind, wide = 1.6, frame, children }: { field: Box; kind: string; wide?: number; frame?: boolean; children: ComponentChildren }) => <div class={frame ? 'film-near sky-frame' : 'sky-shot'} data-kind={kind} style={boxed(place(field, wide, 1))}>{children}</div>
/** One of them: where its middle is and how wide it is, in hundredths of the stage. */
const Ball = ({ of, x = 50, y = 50, w, kind, name = '' }: { of: Photo; x?: number; y?: number; w: number; kind?: string; name?: string }) => <img class="sky-ball" data-of={of} data-kind={kind} src={PHOTO[of]} alt={name} draggable={false} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%` }} />
const Near = ({ src, wide, field, kind, name, at = [50, 50], children }: { src: string; wide: number; field: Box; kind: string; name: string; at?: [number, number]; children?: ComponentChildren }) => <Stage field={field} kind={kind} wide={wide} frame><img class="sky-near" src={src} alt={name} draggable={false} style={{ transformOrigin: `${at[0]}% ${at[1]}%` }} />{children}</Stage>
const Thing = ({ of, x, y, w, i = 0 }: { of: ThingName; x: number; y: number; w: number; i?: number }) => <svg class="sky-thing" viewBox="0 0 100 100" aria-hidden="true" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, animationDelay: `${.4 + i * .3}s` }}>{drawing(of)}</svg>
const Drawn = ({ view, x, y, w, kind, children }: { view: string; x: number; y: number; w: number; kind: string; children: ComponentChildren }) => <svg class="sky-drawn" data-kind={kind} viewBox={view} aria-hidden="true" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%` }}>{children}</svg>

/** All at their true sizes. */
function Beside({ of, field, name, fact }: Seen & { fact: Fact }) {
  const { wide, high, pieces } = beside(SIZES[fact]!), of100 = (n: number, all: number) => `${n / all * 100}%`
  return <div class="sky-shot" data-kind={fact} style={boxed(place(field, wide, high))}>{pieces.map((p, i) => <span key={i} class="sky-size" data-of={p.of} data-its={p.of === of ? '' : undefined} style={{ left: of100(p.x, wide), top: of100(p.y, high), width: of100(p.w, wide), height: of100(p.h, high), '--i': i }}><img src={PHOTO[p.of]} alt={p.of === of ? name : ''} draggable={false} /></span>)}</div>
}
/** Round the sun, each in its own time. */
const LAPS: Partial<Record<Planet, number>> = { mercury: 1.1, venus: 2.8, earth: 4.4, mars: 8 }
const Orbits = ({ field, of, all, laps, kind }: Seen & { all: readonly Planet[]; laps: (p: Planet) => number; kind: string }) => <Stage field={field} kind={kind} wide={1}>
  <span class="sky-mid"><SunBall /></span>
  {all.map((p, i) => { const across = 34 + (i + 1) * 60 / all.length; return <span key={p} class="sky-lap" data-its={p === of ? '' : undefined} style={{ width: `${across}%`, animationDuration: `${laps(p)}s`, '--from': `${-60 + i * 70}deg` }}><img src={PHOTO[p]} alt="" draggable={false} style={{ width: `${(p === of ? 15 : 10) / across * 100}%` }} /></span> })}
</Stage>

const FLAKE = <path d="M10 1v18M2.200 5.500l15.600 9M17.800 5.500l-15.600 9M7.500 2.500 10 5l2.500-2.500M7.500 17.500 10 15l2.500 2.500" fill="none" stroke="#dff4ff" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" />
const Flakes = ({ at }: { at: readonly (readonly [number, number, number])[] }) => <>{at.map(([x, y, w], i) => <svg key={i} class="sky-flake" viewBox="0 0 20 20" aria-hidden="true" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, animationDelay: `${i * -.7}s` }}>{FLAKE}</svg>)}</>
/** Pieces of ice and of stone. */
const PIECES = [[10, 24, 15, 1], [30, 62, 11, 0], [44, 26, 19, 0], [63, 70, 16, 1], [78, 32, 13, 1], [88, 74, 11, 0], [18, 82, 13, 0], [56, 48, 8, 1], [92, 50, 8, 0], [34, 40, 7, 1], [70, 14, 9, 0]] as const
const LITTLE = Array.from({ length: 16 }, (_, i) => ({ a: i * 22.5 + i % 3 * 6, r: 42 + i * 7 % 9, s: 2.4 + i * 5 % 4 * .6 }))

/** What one sees while something is told. */
export const SHOTS: Record<Fact, (s: Seen) => JSX.Element> = {
  craters: s => <Stage field={s.field} kind="craters" frame><Ball of="mercury" x={42} y={62} w={104} kind="nears" name={s.name} /><Ball of="moon" x={84} y={74} w={25} kind="pops" /></Stage>,
  moonlike: s => <Beside {...s} fact="moonlike" />, twin: s => <Beside {...s} fact="twin" />, half: s => <Beside {...s} fact="half" />, eleven: s => <Beside {...s} fact="eleven" />, nine: s => <Beside {...s} fact="nine" />, four: s => <Beside {...s} fact="four" />,
  quick: s => <Orbits {...s} kind="quick" all={['mercury', 'venus', 'earth', 'mars']} laps={p => LAPS[p]!} />, years: s => <Orbits {...s} kind="years" all={['earth', 'jupiter', 'neptune']} laps={p => p === 'earth' ? 1.4 : p === 'jupiter' ? 16 : 230} />,
  hotcold: s => <Stage field={s.field} kind="hotcold"><span class="sky-heat" /><span class="sky-aside"><SunBall /></span><Ball of="mercury" x={48} w={46} name={s.name} /><i class="sky-warm" /><i class="sky-cold" /><Flakes at={[[14, 22, 9], [6, 50, 7], [16, 76, 8]]} /></Stage>,
  oven: s => <Stage field={s.field} kind="oven"><Ball of="venus" x={27} w={46} name={s.name} /><Drawn view="0 0 100 110" x={76} y={52} w={40} kind="oven"><rect x="6" y="14" width="88" height="90" rx="9" fill="#e8ecf5" /><rect x="6" y="14" width="88" height="22" rx="9" fill="#c3cad9" /><circle cx="22" cy="25" r="5" fill="#5b6478" /><circle cx="40" cy="25" r="5" fill="#5b6478" /><circle cx="78" cy="25" r="5" fill="#ff8a4a" /><rect x="16" y="44" width="68" height="50" rx="7" fill="#5a1f12" /><rect class="sky-glow" x="20" y="48" width="60" height="42" rx="5" fill="#ff8a3a" /><path d="M22 78h56" stroke="#8b93a6" stroke-width="3" /><path d="M34 77q0-14 16-14t16 14z" fill="#c98a4b" /><path d="M42 68l3-3M50 67l3-3M57 69l3-3" stroke="#f3d3a8" stroke-width="2" stroke-linecap="round" /><path class="sky-steam" d="M34 10q-5-5 0-9M50 10q-5-5 0-9M66 10q-5-5 0-9" fill="none" stroke="#ffd9b8" stroke-width="3" stroke-linecap="round" /></Drawn></Stage>,
  clouds: s => <Stage field={s.field} kind="clouds" frame><Ball of="venus" x={44} y={58} w={112} kind="nears" name={s.name} /><i class="sky-cloud" /><i class="sky-cloud" /><i class="sky-cloud" /></Stage>,
  evening: s => <Stage field={s.field} kind="evening" frame><svg class="sky-near" viewBox="0 0 160 100" preserveAspectRatio="none" role="img" aria-label={s.name}><defs><linearGradient id="sky-dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2a66" /><stop offset=".62" stop-color="#8a5aa8" /><stop offset="1" stop-color="#ffab7a" /></linearGradient></defs><path d="M0 0h160v100H0z" fill="url(#sky-dusk)" /><path d="M0 78Q40 60 84 74T160 70V100H0z" fill="#24324f" /><path d="M0 90Q50 78 100 88T160 84V100H0z" fill="#17223a" /><path d="M112 72V58l12-9 12 9v14z" fill="#17223a" /><path d="M120 62h7v6h-7z" fill="#ffd66b" /></svg><i class="sky-star" style={{ left: '66%', top: '26%' }} /><span class="sky-child"><Figure look={s.look} glad /></span></Stage>,
  sea: s => <Stage field={s.field} kind="sea" frame><Ball of="earth" x={48} y={66} w={108} kind="nears" name={s.name} /></Stage>,
  moon: s => <Stage field={s.field} kind="moon"><Ball of="earth" w={34} name={s.name} /><span class="sky-lap sky-wide" style={{ animationDuration: '6s', '--from': '-30deg' }}><img src={moon} alt="" draggable={false} style={{ width: '12%' }} /></span></Stage>,
  life: s => <Stage field={s.field} kind="life"><Ball of="earth" w={42} name={s.name} />{(['cat', 'owl', 'whale', 'zebra', 'frog', 'fish'] as const).map((a, i) => <Thing key={a} of={a} x={[14, 50, 86, 86, 50, 14][i]!} y={[30, 11, 30, 74, 89, 74][i]!} w={17} i={i} />)}</Stage>,
  station: s => <Near field={s.field} kind="station" src={station} wide={800 / 510} name={s.name} at={[50, 45]} />, rover: s => <Near field={s.field} kind="rover" src={rover} wide={760 / 684} name={s.name} at={[50, 40]} />, volcano: s => <Near field={s.field} kind="volcano" src={volcano} wide={700 / 652} name={s.name} at={[54, 54]} />, faint: s => <Near field={s.field} kind="faint" src={faint} wide={620 / 440} name={s.name} at={[60, 40]} />,
  potatoes: s => <Stage field={s.field} kind="potatoes"><Ball of="phobos" x={27} y={32} w={33} kind="pops" name={s.name} /><Ball of="deimos" x={29} y={79} w={22} kind="pops" />{[[73, 32, 36, 0], [73, 79, 25, 24]].map(([x, y, w, turn], i) => <Drawn key={i} view="0 0 100 80" x={x!} y={y!} w={w!} kind="potato"><g transform={`rotate(${turn} 50 40)`}><path d="M8 44Q4 18 30 10 58 0 82 16 100 32 92 56 80 80 48 74 14 72 8 44z" fill="#d9a55c" /><path d="M20 56Q40 70 70 62" fill="none" stroke="#c08a45" stroke-width="4" stroke-linecap="round" /><g fill="#a8743a"><ellipse cx="32" cy="28" rx="4" ry="2.500" /><ellipse cx="60" cy="22" rx="3.500" ry="2.200" /><ellipse cx="74" cy="42" rx="4" ry="2.500" /><ellipse cx="44" cy="46" rx="3.500" ry="2.200" /></g></g></Drawn>)}</Stage>,
  storm: s => <Near field={s.field} kind="storm" src={storm} wide={760 / 496} name={s.name} at={[54, 30]}><Ball of="earth" x={86} y={26} w={16} kind="pops" /></Near>,
  gas: s => <Stage field={s.field} kind="gas" frame><Ball of="jupiter" x={50} y={82} w={118} kind="nears" name={s.name} /><i class="sky-cloud" /><i class="sky-cloud" /><span class="sky-floats"><Figure look={s.look} glad /></span></Stage>,
  moons: s => <Stage field={s.field} kind="moons"><Ball of="jupiter" x={26} w={50} name={s.name} /><Ball of="moons" x={77} w={46} kind="slides" /></Stage>,
  pieces: s => <Stage field={s.field} kind="pieces" frame><i class="sky-bands" />{PIECES.map(([x, y, w, ice], i) => <svg key={i} class="sky-piece" viewBox="0 0 100 80" role={i ? undefined : 'img'} aria-label={i ? undefined : s.name} aria-hidden={i ? 'true' : undefined} style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, animationDelay: `${i * -.6}s` }}>{ice ? <><path d="M14 30 44 6l40 16 10 34-32 20-42-8z" fill="#d8f1ff" /><path d="M44 6 50 40 20 68M50 40 94 56" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" /></> : <><path d="M10 44 28 12 66 6l28 26-8 34-40 10z" fill="#9c8f86" /><path d="M28 12 48 34 94 32M48 34 46 76" fill="none" stroke="#c2b6ac" stroke-width="4" stroke-linejoin="round" /></>}</svg>)}</Stage>,
  bath: s => <Stage field={s.field} kind="bath"><Ball of="saturn" x={50} y={38} w={72} kind="bobs" name={s.name} /><Drawn view="0 0 160 70" x={50} y={72} w={96} kind="bath"><path d="M8 14h144q-2 42-34 46H42Q10 56 8 14z" fill="#fff" /><path d="M8 14h144l-1 10H9z" fill="#dfe6f5" /><path d="M40 58h12l-4 10h-8zM108 58h12v10h-8z" fill="#ffb800" /><path d="M2 8h156q4 0 4 4t-4 4H2q-4 0-4-4t4-4z" fill="#fff" stroke="#c3cad9" stroke-width="1.500" /><g fill="#bfe6ff"><circle cx="24" cy="6" r="8" /><circle cx="38" cy="4" r="6" /><circle cx="122" cy="5" r="7" /><circle cx="136" cy="6" r="8" /></g><g fill="#eaf7ff"><circle cx="21" cy="4" r="3" /><circle cx="133" cy="4" r="3" /></g></Drawn></Stage>,
  most: s => <Stage field={s.field} kind="most" wide={1.02}><span class="sky-swarm">{LITTLE.map((m, i) => <i key={i} style={{ left: `${50 + m.r * Math.cos(m.a / 57.3)}%`, top: `${50 + m.r * Math.sin(m.a / 57.3)}%`, width: `${m.s}%` }} />)}</span><Ball of="saturn" w={66} name={s.name} /></Stage>,
  eggs: s => <Stage field={s.field} kind="eggs"><Ball of="uranus" x={36} w={50} name={s.name} />{[[76, 40, 20], [87, 76, 18]].map(([x, y, w], i) => <Drawn key={i} view="0 0 80 100" x={x!} y={y!} w={w!} kind="egg"><path class="sky-steam" d="M22 24q-7-6 0-12t0-11M40 20q-7-6 0-12T40-2M58 24q-7-6 0-12t0-11" fill="none" stroke="#a8d84a" stroke-width="4" stroke-linecap="round" /><path d="M10 58l12-8 10 9 10-9 10 9 10-9 8 8q2 40-30 40T10 58z" fill="#fff6e0" stroke="#d9c7a0" stroke-width="2" stroke-linejoin="round" /><ellipse cx="40" cy="60" rx="21" ry="7" fill="#a8c23a" /><path d="M10 58l12-8 10 9 10-9 10 9 10-9 8 8-1 12-9-7-9 8-10-8-10 8-10-8-10 7z" fill="#fff6e0" stroke="#d9c7a0" stroke-width="2" stroke-linejoin="round" /></Drawn>)}</Stage>,
  freezer: s => <Stage field={s.field} kind="freezer"><Ball of="uranus" x={29} w={50} name={s.name} /><Drawn view="0 0 80 120" x={78} y={50} w={34} kind="freezer"><rect x="6" y="4" width="68" height="108" rx="9" fill="#eef4ff" /><path d="M14 112h10v6H14zM56 112h10v6H56z" fill="#8b93a6" /><rect x="13" y="11" width="54" height="94" rx="5" fill="#9fd0f5" /><path d="M13 42h54M13 74h54" stroke="#eef4ff" stroke-width="4" /><path d="M26 18h14v16q0 3-3 3h-8q-3 0-3-3z" fill="#ff7aa8" /><path d="M31 37h4v5h-4z" fill="#d9a55c" /><path d="M48 24h10v16H48z" fill="#ffd23f" /><path d="M22 58h20v14H22z" fill="#4cc06b" /><circle cx="54" cy="65" r="7" fill="#fff" /><path d="M20 88h40v14H20z" fill="#ff8a6b" /></Drawn><Flakes at={[[57, 14, 7], [54, 84, 8], [6, 12, 7], [98, 24, 6]]} /></Stage>,
  wind: s => <Stage field={s.field} kind="wind"><Ball of="neptune" w={54} name={s.name} />{[14, 30, 47, 62, 78, 90].map((y, i) => <i key={y} class="sky-gust" style={{ top: `${y}%`, width: `${20 + i * 7 % 4 * 6}%`, animationDelay: `${i * -.31}s` }} />)}<span class="sky-blown"><svg viewBox="0 0 100 100" aria-hidden="true">{drawing('hat')}</svg></span><span class="sky-blown"><svg viewBox="0 0 100 100" aria-hidden="true">{drawing('umbrella')}</svg></span></Stage>,
  probe: s => <Stage field={s.field} kind="probe"><Ball of="neptune" x={62} y={56} w={54} name={s.name} /><Ball of="probe" x={34} y={34} w={36} kind="flies" /></Stage>,
  smallsun: s => <Stage field={s.field} kind="smallsun" frame><Ball of="neptune" x={24} y={96} w={74} name={s.name} /><i class="sky-star" style={{ left: '74%', top: '28%' }} /></Stage>,
}

export function PlanetFilm({ of, who, box: field, look, w, onSay, onDone, end }: { of: Planet; who: number; box: Box; look: Look; w: Words; onSay: (text: string) => void; onDone: () => void; /** All of them, round the sun. */ end: () => ComponentChildren }) {
  const t = w.planets, s: Seen = { of, field, look, name: t.name[of] }
  return <Film<Fact> of={of} who={who} what="planets" facts={FACTS[of]} first={{ text: t.about[of], ms: COMES }} line={f => t.film[f]} last={{ text: t.round, ms: ROUNDS }} w={w} onSay={onSay} onDone={onDone}
    shot={shot => shot === 'calls' ? end() : shot === 'comes' ? <Stage field={field} kind="comes" wide={of === 'saturn' ? 1.9 : 1.15}><Ball of={of} w={of === 'saturn' ? 98 : 80} kind="comes" name={s.name} /></Stage> : SHOTS[shot](s)} />
}
/** Among those of the level, the last one first. */
export const ofLevel = (had: readonly Planet[]): Planet[] => [...new Set([...had].reverse())].filter(p => PLANETS.includes(p))
