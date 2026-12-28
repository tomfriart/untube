/** Who sits in the chair of the dentist with an open mouth, its teeth, and the tools. */
import type { ComponentChildren } from 'preact'
import { COLOURS } from '../kids/looks'
import { bitAt, HIGH, toothAt, WIDE, type Form, type Patient } from './dentist'

const INK = '#141a33', W = '#fff', L = (d: string, stroke: string, w = 5) => <path d={d} fill="none" stroke={stroke} stroke-width={w} stroke-linecap="round" stroke-linejoin="round" />
const LOOK: Record<Patient, [string, string, string]> = { hippo: ['#a99bd0', '#8878b8', '#c9bfe6'], croc: ['#5dbd6a', '#3f9a50', '#8bd894'], lion: ['#ffc25c', '#d9822f', '#ffe0a6'], bear: ['#c98f55', '#a06c38', '#f0d3ac'] }
const both = (x: ComponentChildren) => <>{x}<g transform="translate(100 0) scale(-1 1)">{x}</g></>
const EARS: Record<Patient, ComponentChildren> = {
  hippo: both(<><ellipse cx="14" cy="2" rx="8" ry="9" fill="#a99bd0" /><ellipse cx="14" cy="3" rx="4" ry="5" fill="#f4a8c4" /></>), croc: both(<circle cx="30" cy="4" r="13" fill="#5dbd6a" />), bear: both(<><circle cx="13" cy="4" r="12" fill="#c98f55" /><circle cx="13" cy="4" r="6" fill="#f0d3ac" /></>),
  lion: <g fill="#d9822f">{Array.from({ length: 18 }, (_, i) => { const a = i / 18 * Math.PI * 2; return <circle key={i} cx={50 + 48 * Math.cos(a)} cy={50 + 48 * Math.sin(a)} r="12" /> })}</g>,
}
/** The head with its mouth open; the teeth come on top of it. */
export const Head = ({ who, glad }: { who: Patient; glad: boolean }) => { const [c, dark, light] = LOOK[who]; return <>
  {EARS[who]}<rect data-voice={who} x="1" y={who === 'croc' ? 4 : 1} width="98" height={who === 'croc' ? 105 : 108} rx="32" fill={c} /><rect x="5" y="25" width="90" height="82" rx="26" fill={light} />
  {[31, 69].map(x => glad ? <g key={x}>{L(`M${x - 6} 14q6-8 12 0`, INK, 3.5)}</g> : <g key={x}><circle cx={x} cy="12" r="7" fill={W} /><circle cx={x} cy="13" r="3.800" fill={INK} /><circle cx={x + 1.400} cy="11.400" r="1.300" fill={W} /></g>)}
  {who === 'hippo' || who === 'croc' ? <g fill={dark}><ellipse cx="42" cy="26" rx="3" ry="2" /><ellipse cx="58" cy="26" rx="3" ry="2" /></g> : <path d="M43 22h14q-1 6-7 7-6-1-7-7z" fill={INK} />}
  <rect x="10" y="31" width="80" height="65" rx="17" fill="#7a1f35" /><path d="M26 88c0-20 48-20 48 0 0 5-8 7-24 7s-24-2-24-7z" fill="#ff7f96" />{L('M50 78v10', '#e0607a', 2.5)}<path d="M12 40a9 9 0 0 1 9-9h58a9 9 0 0 1 9 9v-2H12zM12 87a9 9 0 0 0 9 9h58a9 9 0 0 0 9-9v3H12z" fill="#ff9db0" />
</> }
const SHAPE: Record<Form, string> = { flat: 'M1 0h9a1 1 0 0 1 1 1v13q0 3-3 3H3q-3 0-3-3V1a1 1 0 0 1 1-1z', sharp: 'M0 0h11L7 15.500q-1.500 3-3 0z', twin: 'M0 0h11v12q0 5-3 5-2 0-2.500-4-.500 4-2.500 4-3 0-3-5z', round: 'M0 0h11v11a5.500 6 0 0 1-11 0z' }
/** One tooth in its place; those below stand on their heads. */
const place = (i: number) => { const { x, y } = toothAt(i); return i < 6 ? `translate(${x - WIDE / 2} ${y - HIGH / 2})` : `translate(${x - WIDE / 2} ${y + HIGH / 2}) scale(1 -1)` }
export const Tooth = ({ i, form = 'flat', fresh }: { i: number; form?: Form; fresh?: boolean }) => <g transform={place(i)}><path class={fresh ? 'tooth-new' : undefined} d={SHAPE[form]} fill="#fffdf6" stroke="#cfd6ea" stroke-width=".6" /></g>
export const Gap = ({ i, form }: { i: number; form: Form }) => <g class="tooth-gap" data-form={form} data-spot={`${toothAt(i).x} ${toothAt(i).y} ${form}`} transform={place(i)}><path d={SHAPE[form]} fill="#4d1222" stroke={W} stroke-width=".9" stroke-dasharray="1.800 1.500" /></g>
export const Hole = ({ i, clean, filled, now }: { i: number; /** It is its turn. */ now: boolean; /** From 0 to 1. */ clean: number; filled: number }) => { const { x, y } = toothAt(i); return <g class="tooth-hole" data-at={`${x} ${y}`} data-hold={now && filled < 1 ? `${x} ${y}` : undefined} data-clean={clean >= 1 ? '' : undefined} data-filled={filled >= 1 ? '' : undefined}>
  {filled < 1 && <><circle cx={x} cy={y} r="4" fill="#c9d3e6" />{clean < 1 && <path d={`M${x - 3.600} ${y - .6}c.4-3.400 5-4 6.600-1.600 2 2.600.6 6-2.600 6.200-3 .2-4.400-2-4-4.600z`} fill="#4a2a18" transform={`translate(${x} ${y}) scale(${1 - .75 * clean}) translate(${-x} ${-y})`} />}</>}
  {filled > 0 && <circle cx={x} cy={y} r={4 * filled} fill={filled >= 1 ? '#fffdf6' : '#eaf7ff'} stroke="#a9d8f5" stroke-width=".7" />}{filled >= 1 && <path d="M0-3l.9 2 2.200.2-1.700 1.500.5 2.200L0 1.800l-1.900 1.100.5-2.200L-3.100-.8l2.200-.2z" transform={`translate(${x} ${y})`} fill="#ffcb2e" />}
</g> }
const BIT = [<path key="0" d="M-1-6c5 1 5 8 1 12-4-4-5-11-1-12z" fill="#3fae5c" stroke="#2c8a47" stroke-width=".8" />, <path key="1" d="M-2.500-5h5l-.6 9q-1.900 2.500-3.800 0z" fill="#ff8a2b" stroke="#d9661a" stroke-width=".8" />, <g key="2"><circle r="4" cy="-1.500" fill="#ffcb2e" /><circle r="3.200" cy="3" fill="#ffb31a" /></g>]
export const Stuck = ({ after, what, out }: { after: number; what: number; /** So far it is pulled. */ out: number }) => { const { x, y } = bitAt(after), down = after < 6 ? 1 : -1; return <g class="tooth-bit" data-out={out >= 1 ? '' : undefined} transform={`translate(${x} ${y + down * out * 6}) rotate(${out * 25})`}><g>{BIT[what]}</g></g> }
export const Block = ({ i, colour, wants }: { i: number; colour: number; /** What it has to become. */ wants?: number }) => { const { x, y } = toothAt(i); return <g class="tooth-block" data-empty={colour < 0 ? "" : undefined} data-spot={wants === undefined ? undefined : `${x} ${y} c${wants}`}><rect x={x - 3.400} y={y - 3.400} width="6.800" height="6.800" rx="1.800" fill={colour < 0 ? '#eef2fa' : COLOURS[colour]![0]} stroke={colour < 0 ? '#8d97ad' : INK} stroke-width=".9" {...(colour < 0 && { 'stroke-dasharray': '1.600 1.200' })} /></g> }
export const Wire = () => <path d="M14 42q36 2.500 72 0" fill="none" stroke="#8d97ad" stroke-width="1.300" />

const svg = (x: ComponentChildren) => <svg viewBox="0 0 100 100" aria-hidden="true">{x}</svg>
export const TOOLS = {
  tweezers: svg(<><path d="M12 10C34 26 62 50 88 92M12 10c12 24 34 52 76 82" fill="none" stroke="#66708c" stroke-width="8" stroke-linecap="round" /><path d="M14 12C36 28 62 52 86 90" fill="none" stroke="#c3cad9" stroke-width="3" stroke-linecap="round" /><circle cx="88" cy="91" r="7" fill="#66708c" /></>),
  drill: svg(<><path d="M8 8l18 16" stroke="#8d97ad" stroke-width="5" stroke-linecap="round" /><path d="M20 26l12-12 12 8-14 14z" fill="#c3cad9" /><path d="M30 34 42 20l44 46a10 10 0 0 1-14 14z" fill="#35d6c7" /><path d="M42 44l12-13" stroke="#17a99b" stroke-width="5" /><path d="M80 74q14 6 12 22" fill="none" stroke="#66708c" stroke-width="7" stroke-linecap="round" /></>),
  fill: svg(<><path d="M6 6l22 20" stroke="#8d97ad" stroke-width="7" stroke-linecap="round" /><path d="M22 34 36 18l40 40-16 16z" fill="#fff" stroke="#9dbbe6" stroke-width="4" stroke-linejoin="round" /><path d="M42 54 56 38l20 20-16 16z" fill="#5b9dff" /><path d="M68 66l14 14M74 88l16-16" stroke="#2f6fe0" stroke-width="8" stroke-linecap="round" /></>),
  brush: svg(<><path d="M36 38 88 90" stroke="#ff6fae" stroke-width="13" stroke-linecap="round" /><path d="M12 22 24 10l22 22-12 12z" fill="#ff6fae" stroke="#ff6fae" stroke-width="6" stroke-linejoin="round" /><path d="M4 30 14 20l20 20-10 10z" fill="#fff" stroke="#9dbbe6" stroke-width="3" stroke-linejoin="round" /><path d="M12 26l18 18M9 31l14 14" stroke="#9dbbe6" stroke-width="2.500" /></>),
  /** A glass that pours. */
  water: svg(<><path d="M20 40 42 8 94 51 76 76z" fill="#fff" /><path d="M20 40h61l13 11-18 25z" fill="#4fb3ff" /><path d="M20 40q-9 5-9 19v16" fill="none" stroke="#4fb3ff" stroke-width="11" stroke-linecap="round" /><path d="M20 40 42 8 94 51 76 76z" fill="none" stroke="#2f6fe0" stroke-width="6" stroke-linejoin="round" /><path d="M60 34l15 13" stroke="#fff" stroke-width="6" stroke-linecap="round" /><g fill="#4fb3ff"><path d="M11 82q7 9 0 14-7-5 0-14z" /><path d="M27 66q6 8 0 12-6-4 0-12z" /></g></>),
}
export const ToothTool = ({ form }: { form: Form }) => svg(<path transform="translate(23 8) scale(4.900)" d={SHAPE[form]} fill="#fffdf6" stroke="#9dafd0" stroke-width=".8" />)
export const BlockTool = ({ colour }: { colour: number }) => svg(<><rect x="16" y="16" width="68" height="68" rx="18" fill={COLOURS[colour]![0]} stroke={INK} stroke-width="6" /><path d="M16 50h68" stroke={INK} stroke-width="5" opacity=".35" /></>)
