/** Ice cream, burgers, pancakes and cookies, drawn. */
import type { ComponentChildren } from 'preact'
import { afloat, spotOn, type Food } from './cooking'
import { pieceOf } from './Food'
import type { Flavour, Icing, Layer, Shape, Strew } from './treats'

const ICE: Record<Flavour, [string, string]> = { vanilla: ['#fff3cf', '#ecd9a0'], chocolate: ['#8a5230', '#6b3b20'], strawberry: ['#ff9db5', '#ee6f8f'], mint: ['#a5ebc9', '#5b3a25'], blueberry: ['#a497f5', '#6f5fd6'], lemon: ['#ffe14a', '#e8bd18'] }
/** A ball around the middle, 25 to each side, with the rim that hangs over what is below it. */
const ballOf = (f: Flavour) => { const [colour, dark] = ICE[f]; return <><path d="M-25 4a25 25 0 0 1 50 0c5 5 3 12-3 12-4 6-10 6-13 2-4 6-12 6-15 0-4 5-12 4-14-1-7 1-10-7-5-13z" fill={colour} /><g fill={dark} opacity=".75"><circle cx="-10" cy="-6" r="2" /><circle cx="6" cy="-13" r="2" /><circle cx="13" cy="0" r="2" /><circle cx="-1" cy="5" r="2" /></g><path d="M-16-6a17 17 0 0 1 9-10" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7" /></> }
export const Ball = ({ f }: { f: Flavour }) => <svg viewBox="-30 -26 60 50" aria-hidden="true">{ballOf(f)}</svg>
/** `dug`: how large the ball is that one scoops out of it, from 0 to 1. */
export const Tub = ({ f, dug }: { f: Flavour; dug: number }) => { const [colour, dark] = ICE[f]; return <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M8 40h84l-9 50a8 8 0 0 1-8 7H25a8 8 0 0 1-8-7z" fill="#fff" /><path d="M11 56h78l-3.500 18h-71z" fill={colour} /><ellipse cx="50" cy="40" rx="45" ry="19" fill="#d7e0f2" /><ellipse cx="50" cy="40" rx="38" ry="14" fill={colour} /><path d="M20 40q14-8 28-2t30-1" fill="none" stroke={dark} stroke-width="3" stroke-linecap="round" opacity=".5" />{dug > 0 && <g transform={`translate(50 32) scale(${.35 + .85 * dug})`}>{ballOf(f)}</g>}</svg> }

const BITS: Record<Strew, (i: number) => ComponentChildren> = {
  sprinkles: i => <rect x="-1.400" y="-4" width="2.800" height="8" rx="1.400" fill={['#ff5d8f', '#2f6bff', '#ffcb2e', '#1f9a59'][i % 4]} transform={`rotate(${i * 67 % 180})`} />,
  flakes: i => <path d="M-5-1.500 4-3 5 1.500-4 3z" fill="#4a2a17" transform={`rotate(${i * 53 % 180})`} />,
  hearts: () => <path d="M0 4C-6 0-4-5 0-2 4-5 6 0 0 4z" fill="#f2333f" />,
}
/** The jar, its holes above. */
export const Jar = ({ of }: { of: Strew }) => <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M26 30h48v56a10 10 0 0 1-10 10H36a10 10 0 0 1-10-10z" fill="#eaf2ff" stroke="#9fb3d9" stroke-width="3" /><path d="M24 30a26 24 0 0 1 52 0z" fill="#f2543d" /><g fill="#7c1d10"><circle cx="42" cy="18" r="2.500" /><circle cx="50" cy="14" r="2.500" /><circle cx="58" cy="18" r="2.500" /></g>{Array.from({ length: 15 }, (_, i) => <g key={i} transform={`translate(${35 + i % 5 * 7.500} ${50 + Math.floor(i / 5) * 14 + i % 2 * 4}) scale(1.250)`}>{BITS[of](i)}</g>)}</svg>
/** So high is one with so many balls, for a width of 100. */
export const highOf = (balls: number) => 98 + 27 * balls
/** `of`: for so many balls there is room. `part`: of what is strewn over it. */
export function Cone({ scoops, of = scoops.length, strew, part = 0, stands, label }: { scoops: readonly Flavour[]; of?: number; strew: Strew; part?: number; /** In its holder. */ stands?: boolean; label?: string }) {
  const h = highOf(of), y = (i: number) => h - 92 - i * 27, bits = scoops.length * 9
  return <svg class="ck-cone" viewBox={`0 0 100 ${h}`} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' })}>
    <path d={`M24 ${h - 86}h52L55 ${h - 8}q-5 8-10 0z`} fill="#e9a75a" /><path d={`M34 ${h - 84}l24 66M50 ${h - 84}l14 40M66 ${h - 84}l-24 66M50 ${h - 84}l-14 40`} fill="none" stroke="#c47f35" stroke-width="3" stroke-linecap="round" />
    {stands && <><path d={`M27 ${h - 32}h46l6 28a4 4 0 0 1-4 4H25a4 4 0 0 1-4-4z`} fill="#ff7fa3" /><path d={`M25 ${h - 21}h50l2 9H23z`} fill="#fff" /><rect x="22" y={h - 37} width="56" height="8" rx="4" fill="#ffb3c7" /></>}
    {scoops.map((f, i) => <g key={i} data-scoop={f} transform={`translate(50 ${y(i)})`}><g class="ck-new">{ballOf(f)}</g></g>)}
    {Array.from({ length: Math.round(bits * part) }, (_, n) => { const i = n % scoops.length, k = Math.floor(n / scoops.length), a = Math.PI * (1.08 + .84 * ((k * 4 + i) % 9) / 8), r = 12 + k * 7 % 10; return <g key={n} transform={`translate(${(50 + r * Math.cos(a)).toFixed(1)} ${(y(i) + 3 + r * Math.sin(a)).toFixed(1)})`}>{BITS[strew](n)}</g> })}
  </svg>
}

/** Seen from the side, 120 wide: how high it is, and how it looks from its top. */
const LAYER: Record<Layer, [number, ComponentChildren]> = {
  patty: [17, <><rect x="8" width="104" height="17" rx="8.500" fill="#7a4326" /><path d="M20 6h16M48 11h20M82 6h14" stroke="#5a2e17" stroke-width="3" stroke-linecap="round" /></>],
  cheese: [8, <path d="M6 0h108v5L98 8 86 18 72 8H40l-12 9L18 8 6 5z" fill="#ffc62e" />],
  lettuce: [10, <path d="M4 5C4-1 14 0 20 1h80c8-2 16-1 16 4 0 7-10 9-14 4-4 7-13 7-17 1-4 6-13 6-17 0-4 6-13 6-17 0-4 6-13 6-17 0-4 6-12 6-16 0C13 14 4 12 4 5z" fill="#55c26d" />],
  tomato: [10, <><rect x="10" width="48" height="10" rx="5" fill="#e23c28" /><rect x="62" width="48" height="10" rx="5" fill="#e23c28" /><path d="M20 5h26M72 5h26" stroke="#ff9c89" stroke-width="3.500" stroke-linecap="round" /></>],
  onion: [8, <g fill="#f8ebff" stroke="#a86bd6" stroke-width="2.500"><rect x="12" y="1" width="32" height="6" rx="3" /><rect x="46" y="1" width="30" height="6" rx="3" /><rect x="78" y="1" width="30" height="6" rx="3" /></g>],
  pickle: [8, <><g fill="#7a9e2e"><rect x="12" width="28" height="8" rx="4" /><rect x="46" width="28" height="8" rx="4" /><rect x="80" width="28" height="8" rx="4" /></g><path d="M18 4h16M52 4h16M86 4h16" stroke="#d3e88a" stroke-width="3" stroke-linecap="round" /></>],
  egg: [12, <><path d="M6 9C8 3 26 5 40 5h40c14 0 32-2 34 4 0 5-16 4-24 3-14 4-40 4-56 0-10 1-28 2-28-3z" fill="#fff" stroke="#d9dfee" stroke-width="1.500" /><path d="M42 6a18 11 0 0 1 36 0z" fill="#ffb51f" /></>],
}
const FOOT = 22, LID = 40
const LidOf = () => <><path d="M6 36C4 14 30 2 60 2s56 12 54 34a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="#e59a45" /><path d="M20 22c6-8 16-12 26-13" fill="none" stroke="#ffd08c" stroke-width="5" stroke-linecap="round" /><g fill="#fff0cf"><ellipse cx="56" cy="13" rx="4" ry="2.400" /><ellipse cx="74" cy="17" rx="4" ry="2.400" /><ellipse cx="90" cy="25" rx="4" ry="2.400" /><ellipse cx="64" cy="25" rx="4" ry="2.400" /><ellipse cx="42" cy="22" rx="4" ry="2.400" /></g></>
export const Bun = () => <svg viewBox="0 -20 120 80" aria-hidden="true"><LidOf /></svg>
/** `apart`: so much air between them, so that one sees what comes after what. */
export const tallOf = (layers: readonly Layer[], apart = 0) => FOOT + LID + 8 + layers.reduce((sum, l) => sum + LAYER[l][0] + apart, 0) + 2 * apart
/** `of`: for all of these there is room. */
export function Stack({ layers, of = layers, lid, apart = 0, label }: { layers: readonly Layer[]; of?: readonly Layer[]; lid?: boolean; apart?: number; label?: string }) {
  const h = tallOf(of, apart); let y = h - 4 - FOOT
  const all = layers.map((l, i) => { y -= LAYER[l][0] + apart; return <g key={i} data-layer={l} transform={`translate(0 ${y})`}><g class="ck-new">{LAYER[l][1]}</g></g> })
  return <svg class="ck-stack" viewBox={`0 0 120 ${h}`} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' })}><path d={`M6 ${h - 4 - FOOT}h108v8a14 14 0 0 1-14 14H20A14 14 0 0 1 6 ${h - 12}z`} fill="#e59a45" /><path d={`M6 ${h - 4 - FOOT}h108v5H6z`} fill="#ffdca3" />{all}{lid && <g transform={`translate(0 ${y - LID - apart})`}><g class="ck-new"><LidOf /></g></g>}</svg>
}
/** In the pan, from above. `heat`: how done the side is that one sees. */
export const Fried = ({ of, heat }: { of: Layer; heat: number }) => { const done = `${Math.round(heat * 100)}%`; return <svg viewBox="0 0 100 100" aria-hidden="true">{of === 'egg' ? <><path d="M50 8c18-4 26 10 34 18 12 12 6 26 4 38-4 20-22 30-40 28C30 92 8 84 8 62 8 50 4 38 16 26 26 16 36 10 50 8z" style={{ fill: `color-mix(in srgb, #fff ${done}, #e9eef6)` }} stroke="#e7c27a" stroke-width={3 * heat} /><circle cx="52" cy="50" r="18" fill="#ffb51f" /><path d="M42 44a12 12 0 0 1 8-6" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" /></> : <><circle cx="50" cy="50" r="42" style={{ fill: `color-mix(in srgb, #7a4326 ${done}, #e07f72)` }} /><g stroke="#4f2712" stroke-width="5" stroke-linecap="round" opacity={heat * .8}><path d="M26 34h40M22 50h54M32 66h42" /></g></>}</svg> }
/** Its handle goes to the lower left. */
export const Pan = () => <svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true"><path d="M52 148 14 186" stroke="#0e2350" stroke-width="20" stroke-linecap="round" /><circle cx="108" cy="92" r="86" fill="#0e2350" /><circle cx="108" cy="92" r="74" fill="#3a4668" /><path d="M58 70a56 56 0 0 1 30-30" fill="none" stroke="#6b7899" stroke-width="7" stroke-linecap="round" /></svg>

/** A pancake in the pan: `part` of the batter is there, and `heat` says how done it is. */
export const Batter = ({ part = 1, heat }: { part?: number; heat: number }) => <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r={46 * Math.sqrt(part)} style={{ fill: `color-mix(in srgb, #dd9c45 ${heat * 100}%, #f8e6b5)` }} />{heat > 0 && <g fill="#c07f2e" opacity=".55"><circle cx="34" cy="38" r="7" /><circle cx="62" cy="30" r="5" /><circle cx="66" cy="60" r="8" /><circle cx="40" cy="66" r="6" /></g>}</svg>
export const Jug = () => <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M70 34h10a14 14 0 0 1 0 40H68" fill="none" stroke="#2f6bff" stroke-width="9" /><path d="M14 22 26 30v52a12 12 0 0 0 12 12h26a12 12 0 0 0 12-12V22z" fill="#5b9dff" /><path d="M14 22h62l-4 12H26z" fill="#f8e6b5" /><path d="M36 48v26" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".6" /></svg>
const THICK = 17
/** So high is a plate with so many, for a width of 160. */
export const cakesHigh = (n: number) => 84 + n * THICK
export function Cakes({ n, of = n, tops = [], label }: { n: number; of?: number; tops?: readonly Food[]; label?: string }) {
  const h = cakesHigh(of), y = (i: number) => h - 36 - i * THICK, top = y(n - 1)
  return <svg class="ck-stack" viewBox={`0 0 160 ${h}`} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' })}><ellipse cx="80" cy={h - 20} rx="78" ry="18" fill="#a9c1ea" /><ellipse cx="80" cy={h - 23} rx="66" ry="13" fill="#fff" />
    {Array.from({ length: n }, (_, i) => <g key={i} data-cake="" transform={`translate(0 ${y(i)})`}><g class="ck-new"><path d="M16 0a64 19 0 0 0 128 0v11a64 19 0 0 1-128 0z" fill="#e9c079" /><ellipse cx="80" rx="64" ry="19" fill="#dd9c45" /><ellipse cx="80" cy="-1" rx="54" ry="14" fill="#e8b05c" /></g></g>)}
    {tops.map((f, i) => { const [a, b] = spotOn(i, undefined); return { f, i, x: 80 + a * 62, y: top - 5 + b * 16 } }).sort((p, q) => p.y - q.y).map(({ f, i, x, y }) => <g key={i} data-top={f} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(.29 .25) translate(-50 -50)`}><g class="ck-new">{pieceOf(f)}</g></g>)}
  </svg>
}

const ring = (n: number, r: (i: number) => number) => `M${Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + i / n * 2 * Math.PI; return `${(50 + r(i) * Math.cos(a)).toFixed(1)} ${(52 + r(i) * Math.sin(a)).toFixed(1)}` }).join('L')}z`
const CUT: Record<Shape, string> = {
  star: ring(10, i => i % 2 ? 22 : 45), flower: ring(60, i => 34 + 10 * Math.cos(i / 60 * 2 * Math.PI * 6)), heart: 'M50 90C14 64 6 44 12 28 20 8 44 10 50 30 56 10 80 8 88 28 94 44 86 64 50 90z',
  moon: 'M66 10A42 42 0 1 0 90 66 36 36 0 0 1 66 10z', tree: 'M50 6 78 42H66L86 74H59v18H41V74H14L34 42H22z', fish: 'M8 52C22 22 56 22 72 44L94 26v52L72 60C56 82 22 82 8 52z',
}
const COAT: Record<Icing, string> = { pink: '#ff8ccb', yellow: '#ffdf4a', blue: '#69a8ff', green: '#6fd08a', brown: '#8a5230' }
export const Cookie = ({ shape, icing, baked }: { shape: Shape; icing?: Icing | undefined; baked?: boolean }) => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><path d={CUT[shape]} fill={baked ? '#dd9f52' : '#f8e4b8'} stroke={baked ? '#b97a35' : '#dcb878'} stroke-width="5" stroke-linejoin="round" />{icing && <g class="ck-new"><path d={CUT[shape]} transform="translate(50 52) scale(.74) translate(-50 -52)" fill={COAT[icing]} stroke={COAT[icing]} stroke-width="7" stroke-linejoin="round" /><g fill="#fff"><circle cx="42" cy="46" r="3" /><circle cx="57" cy="54" r="3" /><circle cx="45" cy="63" r="3" /></g></g>}</svg>
export const Cutter = ({ shape }: { shape: Shape }) => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><path d={CUT[shape]} fill="none" stroke="#6d7ca3" stroke-width="14" stroke-linejoin="round" /><path d={CUT[shape]} fill="rgb(255 255 255 / .45)" stroke="#e3eaf8" stroke-width="7" stroke-linejoin="round" /></svg>
/** A bag of icing, its point below. */
export const Bag = ({ icing }: { icing: Icing }) => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><path d="M20 22C30 14 70 14 80 22L58 80H42z" fill={COAT[icing]} /><path d="M24 26C34 6 66 6 76 26c-16-6-36-6-52 0z" fill="#fff" /><path d="M42 78h16l-5 18h-6z" fill="#8f9dbd" /><path d="M36 30l8 38" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".55" /></svg>
export const Pin = () => <svg viewBox="0 0 200 50" width="100%" height="100%" aria-hidden="true"><path d="M8 25h184" stroke="#a8702f" stroke-width="16" stroke-linecap="round" /><rect x="32" y="4" width="136" height="42" rx="15" fill="#e3b06d" /><path d="M46 15h108" stroke="#f8d9a8" stroke-width="7" stroke-linecap="round" /></svg>
export const Dough = () => <svg viewBox="0 0 200 200" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true"><path d="M26 14C60 4 140 6 172 14c18 6 22 40 22 86s-2 76-20 86c-30 10-120 10-150 0C8 176 6 146 6 100s2-78 20-86z" fill="#f1d597" /><path d="M32 22c34-8 104-6 134 0 14 6 18 38 18 76s-2 66-16 74" fill="none" stroke="#fdf0cd" stroke-width="7" stroke-linecap="round" /></svg>

/** What a smoothie of it looks like. */
export const JUICE: Partial<Record<Food, string>> = { strawberry: '#ff7f93', banana: '#ffe27a', kiwi: '#a6d95a', orange: '#ffb04a', apple: '#e6ec9a', pineapple: '#ffdc52' }
/** `full`: how much of the smoothie is in it; before that the pieces lie in it. */
export const MixJar = ({ foods, juice, full }: { foods: readonly Food[]; juice: string; full: number | null }) => <svg viewBox="0 0 120 150" aria-hidden="true"><path d="M98 40h8a12 12 0 0 1 12 12v34a12 12 0 0 1-12 12H94" fill="none" stroke="#8fa0c4" stroke-width="8" /><path d="M12 14h92l-10 122a10 10 0 0 1-10 9H32a10 10 0 0 1-10-9z" fill="#eaf4ff" stroke="#9fb3d9" stroke-width="4" /><clipPath id="ck-in"><path d="M17 18h82l-9 116a7 7 0 0 1-7 7H33a7 7 0 0 1-7-7z" /></clipPath><g clip-path="url(#ck-in)">{full === null ? foods.map((f, i) => { const [x, y] = afloat(i); return <g key={i} transform={`translate(${(58 + x * 38).toFixed(1)} ${(100 + y * 46).toFixed(1)}) rotate(${i * 47 % 360}) scale(.27) translate(-50 -50)`}><g class="ck-new">{pieceOf(f)}</g></g> }) : <><rect x="10" y={142 - 104 * full} width="100" height="110" fill={juice} /><g fill="#fff" opacity=".55"><circle cx="40" cy={152 - 104 * full} r="4" /><circle cx="70" cy={156 - 104 * full} r="5" /></g></>}</g><path d="M30 34l5 60" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".8" /><rect x="6" y="6" width="104" height="13" rx="6" fill="#2f6bff" /></svg>
export const MixFoot = () => <svg viewBox="0 0 120 60" aria-hidden="true"><path d="M26 0h66l14 48a9 9 0 0 1-9 12H22a9 9 0 0 1-9-12z" fill="#2f6bff" /><path d="M30 6h58" stroke="#8db5ff" stroke-width="6" stroke-linecap="round" /></svg>
export const Glass = ({ juice, full }: { juice: string; full: number }) => <svg viewBox="0 0 100 140" aria-hidden="true"><path d="M58 120 74 6h16" fill="none" stroke="#ff5d8f" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" /><clipPath id="ck-glass"><path d="M14 34h72l-8 94a8 8 0 0 1-8 7H30a8 8 0 0 1-8-7z" /></clipPath><path d="M14 34h72l-8 94a8 8 0 0 1-8 7H30a8 8 0 0 1-8-7z" fill="#eaf4ff" fill-opacity=".7" /><rect clip-path="url(#ck-glass)" x="8" y={136 - 92 * full} width="84" height="100" fill={juice} /><path d="M14 34h72l-8 94a8 8 0 0 1-8 7H30a8 8 0 0 1-8-7z" fill="none" stroke="#9fb3d9" stroke-width="4" /><path d="M27 48l4 54" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".85" /></svg>

/** A round slice that lies there, seen from a little above: its side is what one sees of it in the burger. */
const lying = (side: string, face: string, more: ComponentChildren, high = 13) => <><path d={`M8 38a52 24 0 0 0 104 0v${high}a52 24 0 0 1-104 0z`} fill={side} /><ellipse cx="60" cy="38" rx="52" ry="24" fill={face} />{more}</>
const LIES: Record<Layer, ComponentChildren> = {
  patty: lying('#5a2e17', '#8a4f2e', <path d="M28 32h40M50 42h44M30 48h34" stroke="#5a2e17" stroke-width="5" stroke-linecap="round" />, 17),
  cheese: <><path d="M4 38v9l56 29 56-29v-9z" fill="#e6a413" /><path d="M60 8 116 38 60 67 4 38z" fill="#ffc62e" /><g fill="#e6a413"><ellipse cx="46" cy="34" rx="9" ry="5" /><ellipse cx="76" cy="42" rx="7" ry="4" /><ellipse cx="62" cy="21" rx="5" ry="3" /></g></>,
  lettuce: <><g transform="translate(60 46) scale(1.150 .62) translate(-50 -52)"><path d={ring(80, i => 44 + 5 * Math.cos(i / 80 * 2 * Math.PI * 10))} fill="#2f9a4c" /></g><g transform="translate(60 38) scale(1.150 .62) translate(-50 -52)"><path d={ring(80, i => 44 + 5 * Math.cos(i / 80 * 2 * Math.PI * 10))} fill="#62cd7a" /></g><path d="M18 40q42-10 86-2M44 36l-8-12M62 34l6-14M80 36l12-9M50 38l-8 14M72 37l8 14" fill="none" stroke="#c9f2d2" stroke-width="4" stroke-linecap="round" /></>,
  tomato: lying('#c22c19', '#e8432e', <><ellipse cx="60" cy="38" rx="42" ry="18" fill="#ff8b75" /><g fill="#d9341f">{[0, 1, 2, 3, 4].map(i => { const a = i * 2 * Math.PI / 5 - 1.2; return <ellipse key={i} cx={60 + 25 * Math.cos(a)} cy={38 + 10.500 * Math.sin(a)} rx="10" ry="5" /> })}</g><g fill="#ffe08a">{[0, 1, 2, 3, 4].map(i => { const a = i * 2 * Math.PI / 5 - 1.2; return <ellipse key={i} cx={60 + 25 * Math.cos(a)} cy={38 + 10.500 * Math.sin(a)} rx="3" ry="1.700" /> })}</g></>),
  onion: lying('#a86bd6', '#f8ebff', <g fill="none" stroke="#b985e0" stroke-width="4"><ellipse cx="60" cy="38" rx="39" ry="17" /><ellipse cx="60" cy="38" rx="25" ry="10" /><ellipse cx="60" cy="38" rx="11" ry="4" /></g>, 9),
  pickle: <>{[[36, 26], [84, 28], [58, 50]].map(([x, y]) => <g key={x} transform={`translate(${x} ${y})`}><path d="M-26 0a26 13 0 0 0 52 0v8a26 13 0 0 1-52 0z" fill="#5c7d1c" /><ellipse rx="26" ry="13" fill="#7a9e2e" /><ellipse rx="21" ry="9.500" fill="#cfe58c" /><g fill="#8fb03c"><ellipse cx="-8" rx="2.500" ry="1.500" /><ellipse cx="8" cy="-1" rx="2.500" ry="1.500" /><ellipse cy="4" rx="2.500" ry="1.500" /></g></g>)}</>,
  egg: <><path d="M6 44c0-14 20-14 30-24 12-10 34-8 44 0 12 8 34 10 34 24 0 16-20 16-34 20-16 6-34 4-46-2C22 58 6 58 6 44z" fill="#d9dfee" transform="translate(0 5)" /><path d="M6 44c0-14 20-14 30-24 12-10 34-8 44 0 12 8 34 10 34 24 0 16-20 16-34 20-16 6-34 4-46-2C22 58 6 58 6 44z" fill="#fff" /><ellipse cx="60" cy="38" rx="24" ry="15" fill="#ffb51f" /><path d="M46 34q5-7 14-7" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" /></>,
}
/** As it lies ready for the burger. */
export const LayerOf = ({ of }: { of: Layer }) => <svg viewBox="0 0 120 80" aria-hidden="true">{LIES[of]}</svg>
