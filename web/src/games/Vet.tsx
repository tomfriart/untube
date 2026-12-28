/** What the animal doctor works with, and what one sees by it: a fever, a note, X-rays and a bandage. The tools are drawn in a box of 100 of their own, the rest in that of the animal. */
import type { ComponentChildren } from 'preact'
import { filmAt, legAt, type Drug } from './caring'
import type { Point } from './lay'

const INK = '#141a33', W = '#fff', GREY = '#66708c', L = (d: string, stroke: string, w = 5) => <path d={d} fill="none" stroke={stroke} stroke-width={w} stroke-linecap="round" stroke-linejoin="round" />
const svg = (x: ComponentChildren) => <svg viewBox="0 0 100 100" aria-hidden="true">{x}</svg>
export const VET = {
  stethoscope: svg(<>{L('M46 8q-7 30 14 34 23 2 20-32', GREY, 6)}<circle cx="46" cy="8" r="6" fill={INK} /><circle cx="80" cy="9" r="6" fill={INK} />{L('M62 43q8 40-22 39H26', '#2f6fe0', 8)}<circle cx="18" cy="80" r="16" fill="#c3cad9" stroke={GREY} stroke-width="5" /><circle cx="18" cy="80" r="7" fill={W} /></>),
  thermometer: svg(<>{L('M17 83 80 20', '#9dbbe6', 25)}{L('M17 83 80 20', W, 17)}<circle cx="16" cy="84" r="11" fill="#e8305f" />{L('M16 84 48 52', '#e8305f', 7)}{L('m54 58 6 6m2-14 6 6m2-14 6 6', GREY, 3.500)}</>),
  drops: svg(<><path d="M58 30 76 12q8-8 14 0t0 14L70 44z" fill="#f2694f" />{L('M50 26 74 50', '#c0432f', 9)}<path d="M54 36 64 46 32 78 16 86l8-18z" fill="#dff3ff" stroke="#6cb8f2" stroke-width="4" stroke-linejoin="round" /><path d="M42 50 54 56 32 78 20 82l6-14z" fill="#4fb3ff" /><path d="M12 84q9 11 0 14-10-3 0-14z" fill="#4fb3ff" /></>),
  cotton: svg(<><path d="M24 74q-16-4-12-20 2-12 15-12 1-18 20-18 14 0 19 12 18-2 21 15 1 13-9 18-2 13-18 13-9 0-14-6-6 6-14 5-7-1-8-7z" fill={W} stroke="#a9c4ee" stroke-width="4.500" stroke-linejoin="round" />{L('M36 46q8-6 14 2M56 60q9-4 13 4', '#c9daf5', 4)}</>),
  xray: svg(<><rect x="42" y="74" width="16" height="25" rx="7" fill={GREY} /><rect x="9" y="6" width="82" height="72" rx="14" fill="#24407f" stroke="#c3cad9" stroke-width="7" /><g stroke={W} stroke-width="9" stroke-linecap="round"><path d="M34 58 66 26" /></g><g fill={W}><circle cx="30" cy="54" r="7" /><circle cx="38" cy="62" r="7" /><circle cx="62" cy="22" r="7" /><circle cx="70" cy="30" r="7" /></g></>),
  bandage: svg(<><path d="M52 66h38a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6H40z" fill="#e9eefb" stroke="#a9b8d8" stroke-width="4" stroke-linejoin="round" /><circle cx="42" cy="50" r="38" fill={W} stroke="#a9b8d8" stroke-width="5" />{L('M42 50q8-9 14 1t-6 18-26-3-2-34 38-3', '#c3cfe8', 4)}<path d="M36 34h12v10h10v12H48v10H36V56H26V44h10z" fill="#e8305f" /></>),
}
const DRUG: Record<Drug, ComponentChildren> = {
  syrup: <><rect x="36" y="4" width="28" height="16" rx="4" fill={INK} /><path d="M38 20h24v10q16 6 16 22v34a9 9 0 0 1-9 9H31a9 9 0 0 1-9-9V52q0-16 16-22z" fill="#d5304f" /><rect x="22" y="52" width="56" height="28" fill={W} /><path d="M50 56q11 13 0 20-11-7 0-20z" fill="#d5304f" /></>,
  pills: <><rect x="22" y="6" width="56" height="20" rx="6" fill={W} stroke="#9dbbe6" stroke-width="4" /><path d="M20 28h60v58a9 9 0 0 1-9 9H29a9 9 0 0 1-9-9z" fill="#3f8cff" /><g fill={W}><circle cx="38" cy="50" r="10" /><circle cx="62" cy="56" r="10" /><circle cx="44" cy="76" r="10" /></g>{L('M32 50h12M56 56h12M38 76h12', '#9dbbe6', 3.500)}</>,
  pipette: <><path d="M40 4h20v18H40z" fill="#2c8a47" /><rect x="34" y="20" width="32" height="12" rx="4" fill={INK} /><path d="M36 32h28q14 8 14 22v32a9 9 0 0 1-9 9H31a9 9 0 0 1-9-9V54q0-14 14-22z" fill="#33bd74" /><path d="M50 84C30 76 32 56 50 50c18 6 20 26 0 34z" fill={W} />{L('M50 82V60', '#33bd74', 4)}</>,
  powder: <><path d="M16 20h68l-6 70a6 6 0 0 1-6 5H28a6 6 0 0 1-6-5z" fill="#ffcb2e" /><path d="M14 10h72v14H14z" fill="#e0a400" />{L('M20 17h60', W, 3)}<path d="m50 36 6 14 15 1-12 10 4 15-13-8-13 8 4-15-12-10 15-1z" fill={W} /></>,
}
export const DrugTool = ({ of }: { of: Drug }) => svg(DRUG[of])
/** The note of the doctor. */
export const Note = ({ of }: { of: Drug }) => <g class="vet-note" data-drug={of}><path d="M72-6h36v44H72z" fill={W} stroke="#9dafd0" stroke-width="1.200" stroke-linejoin="round" /><rect x="82" y="-10" width="16" height="7" rx="2.500" fill={GREY} />{L('M77 33h16', '#c3cfe8', 1.800)}<g transform="translate(77 0) scale(.27)">{DRUG[of]}</g></g>
/** How warm it is: high when it is ill, and down again after its medicine. */
export const Fever = ({ up, high }: { /** From 0 to 1. */ up: number; high: boolean }) => <g class="vet-fever" data-high={high ? '' : undefined}><path d="M93 48a6 6 0 0 1 12 0v32a10 10 0 1 1-12 0z" fill={W} stroke="#9dbbe6" stroke-width="1.800" /><g fill={high ? '#e8305f' : '#33bd74'}><circle cx="99" cy="87" r="6.500" /><rect class="vet-rises" x="96.500" y="48" width="5" height="36" rx="2.500" style={{ scale: `1 ${high ? .25 + .75 * up : .35}` }} /></g>{L('M108 56h3M108 65h3M108 74h3', GREY, 1.300)}</g>
export const Beats = ({ at: { x, y }, s }: { at: Point; s: number }) => <g transform={`translate(${x} ${y}) scale(${s})`}><g class="vet-beats"><path d="M0 11C-15 1-13-10-6.500-10-3-10-1-8 0-5 1-8 3-10 6.500-10 13-10 15 1 0 11z" fill="#f2415f" stroke={W} stroke-width="1.800" /></g></g>
const bone = (d: string) => <>{L(d, W, 2.600)}</>, knob = (x: number, y: number) => <g fill={W}><circle cx={x - 1.300} cy={y} r="1.900" /><circle cx={x + 1.300} cy={y} r="1.900" /></g>
/** One picture. `beside`: next to the leg, so that one sees the leg itself. */
export function Film({ k, up, broken, beside }: { k: number; up: number; broken: boolean; beside: boolean }) {
  const p = filmAt(k), to = beside ? [{ x: 4, y: 88 }, { x: 77, y: 88 }, { x: 88, y: 60 }][k]! : p, s = beside ? .85 : 1
  return <g class="vet-film" data-broken={broken ? '' : undefined} style={{ translate: `${to.x}px ${to.y}px`, scale: `${s}`, opacity: Math.min(1, .25 + up) }}><rect x="-12" y="-12" width="24" height="24" rx="4.500" fill="#1b2f66" stroke="#a9c4ee" stroke-width="1.400" />
    {k === 2 ? <>{bone('M0-9V9')}{[-6, -1.500, 3].map(y => <g key={y}>{L(`M0 ${y}q-7-1-7 4M0 ${y}q7-1 7 4`, W, 1.700)}</g>)}</> : <>{knob(0, -8.500)}{broken ? <>{L('M0-8 0-3', W, 2.600)}{L('M3 1 4 5', W, 2.600)}<path d="m1.500-5.500 1.600 2.600 3-.7-1.800 2.500 1.900 2.400-3-.6-1.400 2.700-.6-3-3-.6 2.700-1.600z" fill="#ff5a4d" /></> : bone('M0-8V5')}{knob(broken ? 4 : 0, 5.500)}{L('M-6 9.500h12', W, 2.200)}</>}
  </g>
}
/** Round and round the leg. */
export const Wrap = ({ k, up }: { k: number; up: number }) => { const { x, y } = legAt(k), n = Math.ceil(up * 5); return <g class="vet-wrap" data-on={up >= 1 ? '' : undefined} transform={`translate(${x} ${y})`}>{Array.from({ length: n }, (_, i) => <path key={`e${i}`} d={`M${-10 + i * 4.200}-6q2.500 6 0 13`} fill="none" stroke="#9dafd0" stroke-width="7.600" stroke-linecap="round" />)}{Array.from({ length: n }, (_, i) => <path key={i} d={`M${-10 + i * 4.200}-6q2.500 6 0 13`} fill="none" stroke={i % 2 ? '#e9eefb' : W} stroke-width="5.400" stroke-linecap="round" />)}{up >= 1 && <path d="M-1.300-3.600h2.600v2.600h2.600v2.600H1.300v2.600h-2.600V1.600h-2.600V-1h2.600z" fill="#e8305f" />}</g> }
/** It falls into the ear, and that is all. */
export const Drip = ({ at: { x, y }, up }: { at: Point; up: number }) => <g class="vet-drip" data-in={up >= 1 ? '' : undefined} transform={`translate(${x} ${y})`}>{up >= 1 ? <path d="M0-8q1.200 6.800 8 8-6.800 1.200-8 8-1.200-6.800-8-8 6.800-1.200 8-8z" fill={W} stroke="#6cb8f2" stroke-width=".8" /> : <path class="vet-falls" d="M0-4q5 6.500 0 8.500-5-2 0-8.500z" fill="#4fb3ff" stroke={W} stroke-width=".8" />}</g>
