/** An animal that sits down to be cared for, and what it gets. */
import type { ComponentChildren } from 'preact'
import { burrAt, soreAt, standOf, tuftAt, type Item, type Patch, type Pet } from './caring'
import { drawing } from './Thing'

const INK = '#141a33', W = '#fff', L = (d: string, stroke: string, w = 5) => <path d={d} fill="none" stroke={stroke} stroke-width={w} stroke-linecap="round" stroke-linejoin="round" />
/** Its fur, what is darker, and what is lighter. */
const FUR: Record<Pet, [string, string, string]> = { dog: ['#d09a5e', '#96642f', '#f3dcb8'], cat: ['#ff9d42', '#d9722a', '#ffe0bd'], rabbit: ['#e3dcf2', '#bfb2da', '#ffffff'], mouse: ['#a9b6d1', '#8292b5', '#e4eaf6'] }
const PINK = '#f7a8c0', both = (x: ComponentChildren) => <>{x}<g transform="translate(100 0) scale(-1 1)">{x}</g></>
const EARS: Record<Pet, ComponentChildren> = {
  dog: null, cat: both(<><path d="M27 28 26 2q1-3 4-1l19 13z" fill={FUR.cat[0]} /><path d="M31 20 30 8l10 7z" fill={PINK} /></>), mouse: both(<><circle cx="26" cy="16" r="14" fill={FUR.mouse[0]} /><circle cx="26" cy="16" r="8.500" fill={PINK} /></>),
  rabbit: both(<><ellipse cx="38" cy="4" rx="8" ry="20" transform="rotate(-9 38 4)" fill={FUR.rabbit[0]} /><ellipse cx="38" cy="5" rx="4" ry="14" transform="rotate(-9 38 5)" fill={PINK} /></>),
}
const TAIL: Record<Pet, ComponentChildren> = { dog: L('M72 82q17-2 16-19', FUR.dog[0], 8), cat: L('M72 86q24 0 18-22-3-9 4-13', FUR.cat[0], 7), rabbit: <circle cx="77" cy="82" r="8" fill={FUR.rabbit[2]} stroke={FUR.rabbit[1]} stroke-width="1.500" />, mouse: L('M72 88q22 6 22-12 0-8-6-8', PINK, 4) }
export type Eyes = 'open' | 'glad' | 'sleepy' | 'shut' | 'sad'
export function Animal({ pet, eyes, many, i }: { pet: Pet; eyes: Eyes; many: number; i: number }) {
  const [fur, dark, light] = FUR[pet], { x, y, s } = standOf(many, i)
  return <g class={eyes === 'sad' ? 'pet-sad' : undefined} data-voice={eyes === 'shut' ? undefined : pet} transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx="50" cy="96" rx="34" ry="5" fill="#0e2350" opacity=".12" /><g class={eyes === 'glad' ? 'pet-wags' : undefined}>{TAIL[pet]}</g>{EARS[pet]}
    <ellipse cx="50" cy="73" rx="26" ry="24" fill={fur} /><ellipse cx="50" cy="78" rx="15" ry="17" fill={light} />{both(<ellipse cx="37" cy="93" rx="10" ry="6" fill={fur} stroke={dark} stroke-width="1.500" />)}
    <circle cx="50" cy="35" r="25" fill={fur} />{pet === 'cat' && L('M50 12v8M42 14l1 6M58 14l-1 6', dark, 3)}{pet === 'dog' && both(<path d="M31 15C17 14 12 28 15 42q2 9 9 6 6-4 6-15z" fill={dark} />)}
    <ellipse cx="50" cy="45" rx="13" ry="10" fill={light} />{[40, 60].map(cx => eyes === 'open' || eyes === 'sad' ? <g key={cx}>{eyes === 'sad' && L(cx < 50 ? 'M33 26l10-4' : 'M67 26l-10-4', dark, 2.200)}<circle cx={cx} cy="33" r="5.500" fill={INK} /><circle cx={cx + 1.800} cy="31" r="1.900" fill={W} /></g> : eyes === 'sleepy' ? <g key={cx}><circle cx={cx} cy="33" r="5.500" fill={INK} /><path d={`M${cx - 7} 33.500a7 7 0 0 1 14 0z`} fill={dark} /></g> : <g key={cx}>{L(eyes === 'glad' ? `M${cx - 5} 35q5-7 10 0` : `M${cx - 5} 33q5 5 10 0`, INK, 2.800)}</g>)}
    <path d="M45.500 40h9q-1 4-4.500 5-3.500-1-4.500-5z" fill={pet === 'dog' ? INK : '#e8688f'} />{eyes === 'glad' ? <path d="M43 47h14a7 7 0 0 1-14 0z" fill={INK} /> : L(eyes === 'sad' ? 'M45 50.500q5-4.500 10 0' : 'M44 47q3 3.500 6 0 3 3.500 6 0', INK, 1.800)}
    {pet !== 'dog' && both(L('M34 43l-13-2M34 46l-13 2', dark, 1.300))}
  </g>
}
export const Tuft = ({ pet, many, i, k, wild }: { pet: Pet; many: number; i: number; k: number; wild: number }) => { const { x, y } = tuftAt(many, i, k), [fur, dark, light] = FUR[pet]; return wild <= 0 ? null : <g class="pet-tuft" transform={`translate(${x} ${y}) scale(${standOf(many, i).s})`} opacity={.35 + .65 * wild}><g transform={`scale(${.6 + .4 * wild})`}><path d="M-10 5Q-13-1-7-7-7-2-4-1-4-7 3-11 1-5 4-2 7-6 13-6 9-1 10 5 0 8-10 5z" fill={fur} stroke={dark} stroke-width="1.500" stroke-linejoin="round" />{L('M-6 3Q-7 0-5-2M1 3Q0-1 1-4M6 3Q6 0 8-2', light, 1.300)}</g></g> }
export const Burr = ({ k, out }: { k: number; /** So far it is pulled. */ out: number }) => { const { x, y } = burrAt(k); return <g class="pet-burr" data-out={out >= 1 ? '' : undefined} transform={`translate(${x} ${y - out * 5}) rotate(${out * 50})`}><g>{L('M0-7V7M-7 0H7M-5-5 5 5M5-5-5 5', '#5c7a2b', 2)}<circle r="4.500" fill="#86a840" /><circle r="1.800" cx="-1.200" cy="-1.200" fill="#b9d670" /></g></g> }
const FORM: Record<Patch, string> = { long: 'M-9-3.500h18a3.500 3.500 0 0 1 0 7h-18a3.500 3.500 0 0 1 0-7z', round: 'M0-7a7 7 0 1 1 0 14 7 7 0 0 1 0-14z', cross: 'M-3-8.500h6V-3h5.500v6H3v5.500h-6V3h-5.500v-6H-3z' }
const plaster = (patch: Patch, line = 1) => <><path d={FORM[patch]} fill="#ffd9b0" stroke="#d99a62" stroke-width={line} stroke-linejoin="round" /><rect x="-3" y="-2.500" width="6" height="5" rx="1" fill="#fff3e2" /><g fill="#d99a62"><circle cx="-1.200" r=".6" /><circle cx="1.200" r=".6" /></g></>
export const Sore = ({ k, patch, on, clean }: { k: number; patch: Patch; on: boolean; /** So far the sand is out of it; then one sees which plaster fits. */ clean: number }) => { const { x, y } = soreAt(k); return on ? <g class="pet-plaster" transform={`translate(${x} ${y})`}><g>{plaster(patch, .8)}</g></g> : <g class="pet-sore" transform={`translate(${x} ${y})`}>{clean >= 1 ? <path d={FORM[patch]} fill="#fff" fill-opacity=".55" stroke="#d5304f" stroke-width="1.200" stroke-dasharray="2.200 1.600" /> : <g fill="#6b4423" opacity={1 - .8 * clean}>{[[-5, -3, 2.200], [-1, -5, 1.700], [4, -3, 2.300], [6, 2, 1.600], [2, 4, 2.400], [-4, 3, 2]].map(([a, b, r]) => <circle key={a} cx={a} cy={b} r={r} />)}</g>}{L('M-3-1.500 3 1.500M-2 2 1-2', '#d5304f', 1.500)}</g> }

const MEAL = {
  /** Two knobs at each end. */
  bone: <g transform="translate(50 50) rotate(-32) scale(.8) translate(-50 -50)">{[['#b07a3c', 5], ['#fff1d0', 0]].map(([c, more]) => <g key={c} fill={c as string}><rect x={22 - Number(more)} y={39 - Number(more)} width={56 + 2 * Number(more)} height={22 + 2 * Number(more)} />{[[17, 37], [17, 63], [83, 37], [83, 63]].map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r={14 + Number(more)} />)}</g>)}{L('M32 45h32', W, 5)}</g>,
  fish: <><path d="M8 50q28-34 60-6l22-16q-6 22 0 44L68 56Q36 84 8 50z" fill="#6cb8f2" stroke="#3b86c8" stroke-width="4" stroke-linejoin="round" /><circle cx="26" cy="46" r="4" fill={INK} />{L('M42 38q8 12 0 24M54 40q7 10 0 20', '#3b86c8', 3.500)}</>,
  carrot: <><path d="M60 30c14 6 14 18 4 26L18 90q-8 2-6-6l32-48q6-8 16-6z" fill="#ff8a2b" stroke="#d9661a" stroke-width="4" stroke-linejoin="round" />{L('M38 52l8 6M28 66l7 5', '#d9661a', 3.500)}{L('M62 34q0-16 8-24M64 34q10-10 22-14M66 36q12-2 22 4', '#3fae5c', 7)}</>,
  cheese: <><path d="M8 56 70 22q22 6 22 34v22H8z" fill="#ffd24d" stroke="#d99a00" stroke-width="4" stroke-linejoin="round" /><path d="M8 56h84" stroke="#d99a00" stroke-width="3.500" /><g fill="#f0b429"><circle cx="30" cy="68" r="6" /><circle cx="62" cy="66" r="7" /><circle cx="68" cy="42" r="5" /></g></>,
}
const ITEM: Record<Item, ComponentChildren> = { ...MEAL, water: <><ellipse cx="50" cy="42" rx="40" ry="13" fill="#7fd0ff" stroke="#c0432f" stroke-width="5" /><path d="M10 44h80l-9 32q-2 8-10 8H29q-8 0-10-8z" fill="#f2694f" />{L('M34 41q8-4 14 0', W, 4)}</>, ball: drawing('ball'), blanket: <><path d="M12 24h76v54q-9 8-19 0-10 8-19 0-10 8-19 0-10 8-19 0z" fill="#8a5cf6" stroke="#6a3fd6" stroke-width="4" stroke-linejoin="round" /><path d="M12 24h76v13H12z" fill="#cdb8ff" /><g fill="#ffcb2e"><circle cx="30" cy="54" r="5" /><circle cx="52" cy="62" r="5" /><circle cx="72" cy="52" r="5" /></g></> }
const svg = (x: ComponentChildren, box = '0 0 100 100') => <svg viewBox={box} aria-hidden="true">{x}</svg>
export const ItemTool = ({ of }: { of: Item }) => svg(ITEM[of])
export const PatchTool = ({ of }: { of: Patch }) => svg(plaster(of), '-14 -14 28 28')
/** What it got, where it stands: food in a bowl. */
export function Has({ of, many, i }: { of: Item; many: number; i: number }) {
  const x = many === 1 ? of === 'ball' ? 92 : of === 'water' ? 99 : 75 : (i ? 77 : 23) + (of === 'ball' || of === 'water' ? 17 : -8), y = many === 1 ? of === 'ball' ? 83 : 98 : 102, wide = many === 1 ? 24 : 17, box = (w: number, dy: number) => `translate(${x - w / 2} ${y + dy - w / 2}) scale(${w / 100})`
  return <g class="pet-has" data-what={of}><g>{of === 'ball' ? <g transform={box(wide * .9, 0)}>{ITEM.ball}</g> : of === 'water' ? <g transform={box(wide * .95, -wide * .12)}>{ITEM.water}</g> : <><g transform={box(wide * .8, -wide * .36)}>{ITEM[of]}</g><path d={`M${x - wide / 2} ${y - wide * .1}h${wide}l${-wide * .12} ${wide * .36}q-1 1.500-3 1.500h${-(wide * .76 - 6)}q-2 0-3-1.500z`} fill="#5b9dff" stroke="#2f6fe0" stroke-width="1" stroke-linejoin="round" /></>}</g></g>
}
/** What it is thinking of. */
export const Thinks = ({ of, many, i }: { of: Item; many: number; i: number }) => <Cloud many={many} i={i}>{ITEM[of]}</Cloud>
/** A cloud beside somebody, with a drawing of 100 in it. */
export function Cloud({ many, i, children }: { many: number; i: number; children: ComponentChildren }) {
  const one = many === 1, x = one ? 88 : i ? 86 : 14, y = one ? 9 : 7, r = one ? 18 : 17, trail: [number, number, number][] = one ? [[70, 26, 3], [65, 32, 1.900]] : [[i ? 79 : 21, 28, 2.400], [i ? 77 : 23, 33, 1.600]]
  return <g class="pet-thinks"><g fill={W} stroke="#9dafd0" stroke-width="1">{trail.map(([a, b, c]) => <circle key={a} cx={a} cy={b} r={c} />)}<path d={Array.from({ length: 9 }, (_, k) => { const p = (n: number) => { const a = n / 9 * Math.PI * 2; return `${(x + Math.cos(a) * r * .9).toFixed(1)} ${(y + Math.sin(a) * r * .9).toFixed(1)}` }; return `${k ? '' : `M${p(0)}`}A${r * .36} ${r * .36} 0 0 1 ${p(k + 1)}` }).join('') + 'z'} /></g><g transform={`translate(${x - r * .62} ${y - r * .62}) scale(${r * 1.24 / 100})`}>{children}</g></g>
}
/** Its basket: behind it, and before it with the blanket. */
export const Bed = ({ part }: { part: 'back' | 'front' }) => part === 'back' ? <path class="pet-bed" d="M-2 74q0-14 14-14h56q14 0 14 14v30H-2z" fill="#a8693a" /> : <g class="pet-bed"><path d="M14 74q26-10 52 0l5 32H9z" fill="#8a5cf6" /><path d="M14 74q26-10 52 0l1 6q-27-9-54 0z" fill="#cdb8ff" /><g fill="#ffcb2e"><circle cx="28" cy="86" r="2.200" /><circle cx="42" cy="84" r="2.200" /><circle cx="55" cy="87" r="2.200" /></g><path d="M-6 88q46 12 92 0l-4 20q-1 3-4 3H2q-3 0-4-3z" fill="#c98448" />{L('M-3 95q43 11 86 0M-1 102q41 9 82 0', '#a8693a', 1.600)}</g>
