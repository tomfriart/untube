/** Somebody with a lot of hair, and what a hairdresser works with. */
import type { ComponentChildren } from 'preact'
import { COLOURS } from '../kids/looks'
import { lockAt, LOCKS, type Decor, type Hair } from './hairdresser'

const INK = '#141a33', W = '#fff', OWN = ['#7a4a26', '#33334a', '#f2c75a', '#d9662b'], L = (d: string, stroke: string, w = 5) => <path d={d} fill="none" stroke={stroke} stroke-width={w} stroke-linecap="round" stroke-linejoin="round" />
/** One lock; `wild`: how tangled, from 0 to 1. */
function road(i: number, long: number, wild: number) {
  const { root, tip } = lockAt(i, long), n = 5, dx = tip.x - root.x, dy = tip.y - root.y, far = Math.hypot(dx, dy), at = (k: number) => { const p = k / n, off = k && wild * (k % 2 ? 1 : -1) * (i % 2 ? 1 : -1) * 4.200; return `${(root.x + dx * p - dy / far * off).toFixed(2)} ${(root.y + dy * p + dx / far * off).toFixed(2)}` }
  return `M${Array.from({ length: n + 1 }, (_, k) => at(k)).join('L')}`
}
export interface Look { long: (i: number) => number; wild: (i: number) => number; /** How far it has its new colour. */ dyed: (i: number) => number; glad: boolean; decor: Decor | null; fresh?: boolean; blows?: boolean; /** What still has to be coloured, and with what. */ spots?: { x: number; y: number; tool?: string }[] }
export function Client({ round: { face, own, colours }, look }: { round: Hair; look: Look }) {
  const hair = OWN[own]!, [skin, ink] = COLOURS[face]!, order = [...Array(LOCKS).keys()].sort((a, b) => Math.abs(b - 5) - Math.abs(a - 5))
  return <>
    <path d="M12 112c0-18 14-26 38-26s38 8 38 26z" fill="#8fd3f4" /><path d="M34 88q16 10 32 0" fill="none" stroke="#5bb1dd" stroke-width="3" stroke-linecap="round" />
    <g class="hair-all" data-voice="client" data-blows={look.blows ? '' : undefined}>{order.map(i => { const wild = look.wild(i), long = look.long(i), d = road(i, long, wild), dyed = look.dyed(i), c = colours[i]; return (
      <g key={i} class="hair-lock" data-long={long} data-tangled={wild > .5 ? '' : undefined} data-dyed={dyed >= 1 ? '' : undefined}>{L(d, `color-mix(in srgb, ${hair} 76%, #000)`, 14.500)}{L(d, hair, 12.500)}{dyed > 0 && c !== undefined && <g opacity={dyed}>{L(d, `color-mix(in srgb, ${COLOURS[c]![0]} 78%, #0e2350)`, 14.500)}{L(d, COLOURS[c]![0], 12.500)}</g>}{L(d, 'rgb(255 255 255 / .28)', 2)}{wild > .15 && <g opacity={wild}>{((p) => L(`M${p.x - 4} ${p.y - 2}q4-5 7 0t-6 4q-3-4 3-6`, `color-mix(in srgb, ${hair} 55%, #000)`, 1.300))(lockAt(i, long).mid)}</g>}</g>
    ) })}</g>
    <circle cx="50" cy="60" r="28" fill={skin} />{[39, 61].map(x => look.glad ? <g key={x}>{L(`M${x - 6} 58q6-8 12 0`, ink, 3.200)}</g> : <g key={x}><circle cx={x} cy="57" r="7" fill={W} /><circle cx={x} cy="58" r="3.800" fill={INK} /><circle cx={x + 1.400} cy="56.400" r="1.300" fill={W} /></g>)}
    {look.glad ? <path d="M39 68h22a11 11 0 0 1-22 0z" fill={ink} /> : L('M42 71q8 7 16 0', ink, 3)}
    {look.decor && <g class={look.fresh ? 'hair-new' : undefined} transform="translate(34 14) scale(.32)">{DRAWN[look.decor]}</g>}
    {look.spots?.map((s, i) => <i key={i} data-spot={`${s.x} ${s.y} ${s.tool}`} />)}
  </>
}
/** So far it may be. */
export const Line = ({ long }: { long: number }) => <path class="hair-line" d={`M${Array.from({ length: LOCKS }, (_, i) => { const { tip, root } = lockAt(i, long), far = Math.hypot(tip.x - root.x, tip.y - root.y); return `${(tip.x + (tip.x - root.x) / far * 5).toFixed(1)} ${(tip.y + (tip.y - root.y) / far * 5).toFixed(1)}` }).join('L')}`} fill="none" stroke={W} stroke-width="2.200" stroke-dasharray="4 3.500" stroke-linejoin="round" stroke-linecap="round" />
/** What was cut off falls down. */
export const Falls = ({ round, i, from }: { round: Hair; i: number; from: number }) => { const a = lockAt(i, from - 1).tip, b = lockAt(i, from).tip; return <g class="hair-falls">{L(`M${a.x} ${a.y}L${b.x} ${b.y}`, OWN[round.own]!, 11)}</g> }

const DRAWN: Record<Decor, ComponentChildren> = {
  bow: <><path d="M50 50C34 20 8 22 8 50s26 30 42 0zM50 50c16-30 42-28 42 0s-26 30-42 0z" fill="#f2543d" /><path d="M42 44 18 40M42 56l-24 4M58 44l24-4M58 56l24 4" stroke="#b8321f" stroke-width="4" stroke-linecap="round" /><circle cx="50" cy="50" r="12" fill="#b8321f" /></>,
  flower: <><g fill="#fff" stroke="#c9d3f2" stroke-width="2">{[0, 60, 120, 180, 240, 300].map(a => <ellipse key={a} cx="50" cy="24" rx="15" ry="20" transform={`rotate(${a} 50 50)`} />)}</g><circle cx="50" cy="50" r="15" fill="#ffcb2e" /></>,
  crown: <><path d="M8 78 4 28l24 20L50 14l22 34 24-20-4 50z" fill="#ffcb2e" stroke="#d99a00" stroke-width="4" stroke-linejoin="round" /><circle cx="50" cy="58" r="7" fill="#f2543d" /><circle cx="26" cy="62" r="5" fill="#5b9dff" /><circle cx="74" cy="62" r="5" fill="#5b9dff" /></>,
  star: <path d="M50 6l13 28 31 4-23 21 6 31-27-15-27 15 6-31L6 38l31-4z" fill="#35d6c7" stroke="#17a99b" stroke-width="5" stroke-linejoin="round" />,
}
const svg = (x: ComponentChildren) => <svg viewBox="0 0 100 100" aria-hidden="true">{x}</svg>
export const DecorTool = ({ of }: { of: Decor }) => svg(DRAWN[of])
export const Can = ({ colour }: { colour: number }) => svg(<><g fill={COLOURS[colour]![0]} opacity=".75"><circle cx="10" cy="14" r="5" /><circle cx="22" cy="8" r="4" /><circle cx="20" cy="24" r="5" /><circle cx="6" cy="30" r="3.500" /></g><rect x="38" y="8" width="24" height="16" rx="4" fill="#66708c" /><path d="M34 24h32l6 14H28z" fill="#c3cad9" /><rect x="26" y="36" width="48" height="58" rx="8" fill={COLOURS[colour]![0]} stroke={INK} stroke-width="4" /><path d="M36 48v34" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6" /></>)
export const TOOLS = {
  comb: svg(<><rect x="6" y="16" width="88" height="22" rx="9" fill="#ff6fae" /><path d="M13 36v44M24 36v44M35 36v44M46 36v44M57 36v44M68 36v44M79 36v44M89 36v36" stroke="#d9458a" stroke-width="6" stroke-linecap="round" /></>),
  scissors: svg(<><path d="M14 6 62 66M66 6 34 66" stroke="#aeb8cc" stroke-width="11" stroke-linecap="round" /><path d="M14 6 62 66" stroke="#d5dbe8" stroke-width="5" stroke-linecap="round" /><circle cx="40" cy="38" r="4" fill="#66708c" /><circle cx="24" cy="80" r="13" fill="none" stroke="#f2543d" stroke-width="8" /><circle cx="70" cy="80" r="13" fill="none" stroke="#f2543d" stroke-width="8" /></>),
  shampoo: svg(<><rect x="38" y="6" width="24" height="16" rx="5" fill="#8a5cf6" /><path d="M30 22h40l8 18v46a8 8 0 0 1-8 8H30a8 8 0 0 1-8-8V40z" fill="#c9b6ff" stroke="#8a5cf6" stroke-width="4" stroke-linejoin="round" /><g fill="#fff"><circle cx="42" cy="60" r="10" /><circle cx="58" cy="54" r="8" /><circle cx="56" cy="70" r="9" /></g></>),
  dryer: svg(<><path d="M6 22h12v32H6z" fill="#66708c" /><path d="M18 18h36a22 22 0 0 1 0 44H18z" fill="#ff8a6b" /><circle cx="56" cy="40" r="11" fill="#d95f3f" /><path d="M46 60h20l6 30a5 5 0 0 1-5 5H55a5 5 0 0 1-5-4z" fill="#d95f3f" /></>),
}
