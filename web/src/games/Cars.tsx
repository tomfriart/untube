/** The little open cars, from the side for a road that goes to the right and from above for one that goes up. */
import { Figure } from '../kids/Figure'
import type { Look } from '../kids/looks'

export const PAINTS = [['#f2543d', '#b5301c'], ['#5b9dff', '#2f6fe0'], ['#33bd74', '#1d7a46'], ['#ffcb2e', '#d99a00']] as const
/** How one goes round: small ones, big ones, flowers and stars. */
export const WHEELS = 4
const star = (x: number, y: number, r: number) => `M${Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, q = i % 2 ? r * .5 : r; return `${(x + q * Math.sin(a)).toFixed(1)} ${(y - q * Math.cos(a)).toFixed(1)}` }).join('L')}z`
const Wheel = ({ x, y, r, kind }: { x: number; y: number; r: number; kind: number }) => <g class="act-wheel">{kind === 1 ? <><circle cx={x} cy={y - 6} r={r * 1.4} fill="#141a33" /><circle cx={x} cy={y - 6} r={r * .72} fill="#ff9d42" /><path d={`M${x - r * .72} ${y - 6}h${r * 1.44}M${x} ${y - 6 - r * .72}v${r * 1.44}`} stroke="#fff" stroke-width={r * .22} /></>
  : kind === 2 ? <>{[0, 1, 2, 3, 4, 5].map(i => <circle key={i} cx={x + r * .62 * Math.sin(i * 1.0472)} cy={y - r * .62 * Math.cos(i * 1.0472)} r={r * .5} fill="#ff8ccb" />)}<circle cx={x} cy={y} r={r * .42} fill="#ffcb2e" /></>
  : kind === 3 ? <><circle cx={x} cy={y} r={r * 1.08} fill="#141a33" /><path d={star(x, y, r * .98)} fill="#ffcb2e" /></> : <Tyre x={x} y={y} r={r} />}</g>
const Tyre = ({ x, y, r }: { x: number; y: number; r: number }) => <><circle cx={x} cy={y} r={r} fill="#141a33" /><circle cx={x} cy={y} r={r * .5} fill="#fff" /><path d={`M${x - r * .5} ${y}h${r}M${x} ${y - r * .5}v${r}`} stroke="#8a96b8" stroke-width={r * .16} /></>
/** How high it is for its length. */
export const HIGH = .62
export function Car({ paint, look, up, wide, wheels = 0 }: { paint: number; wheels?: number; look: Look; up?: boolean | undefined; /** In pixels: how long it is. */ wide: number }) {
  const [a, b] = PAINTS[paint]!
  return up
    ? <span class="g-car" data-wheels={wheels} style={{ width: `${wide * HIGH}px`, height: `${wide}px`, '--figure': `${wide * .46}px` }}>
        <svg viewBox="0 0 124 200" aria-hidden="true"><g fill={['#141a33', '#141a33', '#ff8ccb', '#ffcb2e'][wheels]} stroke="#141a33" stroke-width={wheels > 1 ? 4 : 0} transform={wheels === 1 ? 'translate(-15.5 0) scale(1.25 1)' : undefined}><rect x="2" y="30" width="22" height="44" rx="9" /><rect x="100" y="30" width="22" height="44" rx="9" /><rect x="0" y="128" width="26" height="50" rx="10" /><rect x="98" y="128" width="26" height="50" rx="10" /></g><path d="M62 4c24 0 34 16 36 40l8 96c2 32-10 54-44 54s-46-22-44-54l8-96C28 20 38 4 62 4z" fill={a} /><path d="M50 8h24l5 48H45zM22 158c4 24 16 36 40 36s36-12 40-36q-40 16-80 0z" fill={b} /><circle cx="40" cy="22" r="7" fill="#ffe07a" /><circle cx="84" cy="22" r="7" fill="#ffe07a" /><circle cx="62" cy="112" r="42" fill={b} /></svg>
        <i style={{ left: '13%', top: '33%' }}><Figure look={look} glad /></i>
      </span>
    : <span class="g-car" data-wheels={wheels} style={{ width: `${wide}px`, height: `${wide * HIGH}px`, '--figure': `${wide * .37}px` }}>
        <i style={{ left: '27%', top: '0' }}><Figure look={look} glad /></i>
        <svg viewBox="0 0 200 124" aria-hidden="true"><path d="M10 62q40-8 58 4h52q34 0 62 16 14 8 12 26H8q-8-30 2-46z" fill={a} /><path d="M8 92h187q0 8-2 16H9q-2-8-1-16zM4 44h24v24H10z" fill={b} /><circle cx="183" cy="84" r="7" fill="#ffe07a" /><path d="M122 66l14-22" stroke={b} stroke-width="7" stroke-linecap="round" /><Wheel x={46} y={104} r={20} kind={wheels} /><Wheel x={156} y={104} r={20} kind={wheels} /></svg>
      </span>
}
export const Star = () => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 6 63 36l33 3-25 22 8 33-29-18-29 18 8-33L4 39l33-3z" fill="#ffcb2e" stroke="#fff" stroke-width="6" stroke-linejoin="round" /></svg>
/** A wheel to choose. */
export const OneWheel = ({ kind }: { kind: number }) => <svg viewBox="0 0 100 100" aria-hidden="true"><Wheel x={50} y={kind === 1 ? 56 : 50} r={kind === 1 ? 32 : kind ? 40 : 34} kind={kind} /></svg>
export const Bump = () => <svg class="g-thing" viewBox="0 0 130 86" aria-hidden="true"><path d="M6 70Q30 12 65 12t59 58z" fill="#ff9d42" /><path d="M38 28 28 70M65 12v58M92 28l10 42" stroke="#fff" stroke-width="9" /></svg>
export const Horn = () => <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="24" cy="58" r="20" fill="#f2543d" /><path d="M40 52h14l30-24v60L54 64H40z" fill="#ffcb2e" stroke="#d99a00" stroke-width="4" stroke-linejoin="round" /></svg>
export const Puddle = () => <svg class="g-thing" viewBox="0 0 130 86" aria-hidden="true"><path d="M10 58c-4-20 24-22 34-26 14-8 40-8 52 4 16 0 34 10 28 26-8 18-34 14-48 18-20 6-60 2-66-22z" fill="#8edcff" /><path d="M34 52c8-8 22-8 30-6" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" /></svg>
export const Flag = () => <svg viewBox="0 0 38 40" aria-hidden="true"><path d="M6 4v34" stroke="#0e2350" stroke-width="5" stroke-linecap="round" /><path d="M8 5h26v18H8z" fill="#0e2350" /><path d="M8 5h8.700v6H8zM25.300 5H34v6h-8.700zM16.700 11h8.600v6h-8.600zM8 17h8.700v6H8zM25.300 17H34v6h-8.700z" fill="#fff" /></svg>
