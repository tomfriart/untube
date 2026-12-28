/** Animals to dress, all that they can wear in the same measures, and the weather outside. */
import type { ComponentChildren } from 'preact'
import { COLOURS } from '../kids/looks'
import { SLOT, type Beast, type Garment, type Weather, type Worn } from './dressing'

const INK = '#141a33', W = '#fff', dark = (c: string) => `color-mix(in srgb, ${c} 74%, #0e2350)`, light = (c: string) => `color-mix(in srgb, ${c} 55%, #fff)`
const L = (d: string, stroke: string, w = 5, cap: 'round' | 'butt' = 'round') => <path d={d} fill="none" stroke={stroke} stroke-width={w} stroke-linecap={cap} stroke-linejoin="round" />
/** The same on the right as on the left. */
const Both = ({ children, on = 200 }: { children: ComponentChildren; /** Where the other one is; nearer or further on the shelf. */ on?: number }) => <>{children}<g transform={`translate(${on} 0) scale(-1 1)`}>{children}</g></>
const TORSO = 'M65 130c0-14 13-21 35-21s35 7 35 21l5 66q-40 9-80 0z', LONG = 'M62 130c0-15 14-23 38-23s38 8 38 23l10 96q-48 10-96 0z', SLEEVE = 'M72 133Q50 156 43 182'
/** Each in the measures of the animal; what of that is shown on the shelf; and for a pair, where the other one is there. */
const DRAWN: Record<Garment, [string, [number, number, number, number], (c: string, on?: number) => ComponentChildren, number?]> = {
  cap: ['#f2543d', [40, 0, 136, 70], c => <><path d="M55 50c0-28 18-42 45-42s45 14 45 42z" fill={c} /><path d="M98 42h64q12 1 8 11-34 8-72 5z" fill={dark(c)} /><circle cx="100" cy="9" r="5" fill={dark(c)} />{L('M100 12v30', dark(c), 3)}</>],
  sunhat: ['#ffd97a', [26, -4, 148, 72], c => <><path d="M60 46c0-30 14-42 40-42s40 12 40 42z" fill={c} /><path d="M58 36h84v12H58z" fill="#ff6fae" /><ellipse cx="100" cy="50" rx="70" ry="13" fill={c} />{L('M44 50q56 14 112 0', dark(c), 3)}</>],
  rainhat: ['#ffcb2e', [30, 0, 140, 74], c => <><path d="M58 46c0-28 16-38 42-38s42 10 42 38z" fill={c} /><path d="M40 60q8-22 60-22t60 22q-6 8-16 2-44-14-88 0-10 6-16-2z" fill={dark(c)} /></>],
  woolhat: ['#5b9dff', [42, -16, 116, 82], c => <><circle cx="100" cy="0" r="13" fill={W} /><path d="M55 50c0-30 18-42 45-42s45 12 45 42z" fill={c} />{L('M76 16v26M100 10v32M124 16v26', light(c), 5)}<rect x="48" y="42" width="104" height="19" rx="9.500" fill={W} /></>],
  nightcap: ['#8a5cf6', [44, -6, 146, 88], c => <><path d="M55 52C56 10 92-4 128 6c28 8 46 30 48 56-16-10-26-14-36-12z" fill={c} /><g fill={W} opacity=".8"><circle cx="86" cy="26" r="4" /><circle cx="110" cy="20" r="4" /><circle cx="136" cy="30" r="4" /></g><rect x="48" y="44" width="104" height="16" rx="8" fill={W} /><circle cx="176" cy="66" r="11" fill={W} /></>],
  sunglasses: ['#0e2350', [54, 48, 92, 46], c => <><rect x="62" y="57" width="34" height="26" rx="11" fill={c} /><rect x="104" y="57" width="34" height="26" rx="11" fill={c} />{L('M94 64h12M62 64l-8-4M138 64l8-4', c, 5)}{L('M69 74l8-10M111 74l8-10', W, 4)}</>],
  scarf: ['#f2543d', [54, 104, 92, 84], c => <><path d="M112 118l22 58-20 6-14-58z" fill={dark(c)} />{L('M115 175l3 9M124 172l3 9', dark(c), 4)}<rect x="60" y="108" width="80" height="22" rx="11" fill={c} />{L('M76 110v18M94 110v18M112 110v18', light(c), 6, 'butt')}</>],
  tshirt: ['#35d6c7', [36, 100, 128, 108], c => <><Both>{L('M74 133Q60 144 53 158', c, 35, 'butt')}</Both><path d={TORSO} fill={c} /><path d="M82 110q18 16 36 0" fill="none" stroke={dark(c)} stroke-width="5" /><circle cx="100" cy="158" r="14" fill={W} /><path d="M100 148l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" fill="#ffb31a" /></>],
  jumper: ['#33bd74', [22, 98, 156, 110], c => <><Both>{L(SLEEVE, c, 33, 'butt')}{L('M45 175L42 187', dark(c), 34, 'butt')}</Both><path d={TORSO} fill={c} /><rect x="80" y="104" width="40" height="13" rx="6" fill={dark(c)} />{L('M66 150l11-9 11 9 12-9 12 9 11-9 11 9', W, 5)}{L('M63 192q37 8 74 0', dark(c), 8, 'butt')}</>],
  pyjamas: ['#b394ff', [22, 98, 156, 110], c => <><Both>{L(SLEEVE, c, 33, 'butt')}{L('M45 176L42 187', W, 34, 'butt')}</Both><path d={TORSO} fill={c} />{L('M100 112v84', W, 4)}<path d="M84 109l16 18 16-18" fill="none" stroke={W} stroke-width="6" stroke-linejoin="round" /><g fill="#ffe08a">{[[78, 146], [122, 142], [80, 176], [121, 174]].map(([x, y]) => <path key={x! + y!} d={`M${x} ${y! - 7}l2 5 5 2-5 2-2 5-2-5-5-2 5-2z`} />)}</g></>],
  raincoat: ['#ffcb2e', [20, 96, 160, 142], c => <><Both>{L(SLEEVE, dark(c), 40, 'butt')}{L(SLEEVE, c, 34, 'butt')}</Both><path d={LONG} fill={c} /><path d="M76 108q24 22 48 0l6 12q-30 24-60 0z" fill={dark(c)} />{L('M100 128v98', dark(c), 4)}<g fill={W}><circle cx="100" cy="148" r="5" /><circle cx="100" cy="174" r="5" /><circle cx="100" cy="200" r="5" /></g>{L('M68 190h18M114 190h18', dark(c), 5)}</>],
  wintercoat: ['#f2543d', [18, 92, 164, 146], c => <><Both>{L(SLEEVE, c, 41, 'butt')}{L('M57 150l-20-8M49 170l-22-6', dark(c), 4)}{L('M44 178L41 190', W, 43, 'butt')}</Both><path d={LONG} fill={c} />{L('M59 152q41 9 82 0M57 178q43 9 86 0M54 204q46 9 92 0', dark(c), 4)}{L('M100 124v104', W, 5)}<rect x="68" y="102" width="64" height="21" rx="10.500" fill={W} /></>],
  jacket: ['#5b9dff', [20, 96, 160, 120], c => <><Both>{L(SLEEVE, c, 36, 'butt')}{L('M62 142Q50 158 45 172', W, 5)}</Both><path d="M63 130c0-15 14-22 37-22s37 7 37 22l7 78q-44 9-88 0z" fill={c} /><path d="M78 109l22 20 22-20 7 9-29 24-29-24z" fill={dark(c)} />{L('M100 134v74', W, 4)}{L('M58 202q42 9 84 0', dark(c), 9, 'butt')}</>],
  shorts: ['#ff9d42', [48, 176, 104, 66], c => <><path d="M61 182q39 9 78 0l6 52h-39l-6-20-6 20H55z" fill={c} />{L('M62 188q38 9 76 0', dark(c), 7, 'butt')}{L('M70 206v14M130 206v14', dark(c), 4)}</>],
  trousers: ['#3f6fd8', [46, 176, 108, 94], c => <><path d="M61 182q39 9 78 0l5 82h-38l-6-48-6 48H56z" fill={c} />{L('M62 188q38 9 76 0', dark(c), 7, 'butt')}{L('M72 200v16M128 200v16', dark(c), 4)}{L('M56 260h38M106 260h38', dark(c), 6, 'butt')}</>],
  trunks: ['#35d6c7', [50, 176, 100, 58], c => <><path d="M61 182q39 9 78 0l4 42h-37l-6-14-6 14H57z" fill={c} /><g fill={W}><circle cx="72" cy="204" r="5" /><circle cx="90" cy="198" r="5" /><circle cx="112" cy="200" r="5" /><circle cx="130" cy="208" r="5" /><circle cx="70" cy="218" r="4" /><circle cx="122" cy="217" r="4" /></g>{L('M62 187q38 9 76 0', dark(c), 6, 'butt')}</>],
  pyjamapants: ['#b394ff', [46, 176, 108, 94], c => <><path d="M61 182q39 9 78 0l5 82h-38l-6-48-6 48H56z" fill={c} />{L('M70 192l-3 66M83 194l-2 64M130 192l3 66M117 194l2 64', W, 4)}{L('M56 260h38M106 260h38', W, 7, 'butt')}</>],
  socks: ['#ff6fae', [48, 236, 118, 60], (c, on) => <Both on={on}>{L('M83 242V272', c, 33, 'butt')}<ellipse cx="77" cy="279" rx="25" ry="14" fill={c} />{L('M67 246h32M67 258h32', W, 5, 'butt')}</Both>, 214],
  sandals: ['#a8703c', [46, 252, 122, 46], (c, on) => <Both on={on}><rect x="50" y="286" width="52" height="9" rx="4.500" fill={dark(c)} />{L('M57 288q20-28 40 0', c, 8)}{L('M70 260h27M80 262v14M96 262v24', c, 6)}<circle cx="80" cy="274" r="5" fill="#ffcb2e" /></Both>, 214],
  wellies: ['#f2543d', [46, 228, 122, 70], (c, on) => <Both on={on}><path d="M64 230h38v64H52q-6-24 14-27z" fill={c} /><path d="M50 288h52v8H50z" fill={dark(c)} />{L('M64 236h38', W, 8, 'butt')}{L('M74 250v14', light(c), 6)}</Both>, 214],
  snowboots: ['#a8703c', [46, 228, 124, 70], (c, on) => <Both on={on}><path d="M64 240h38v52H52q-6-22 14-26z" fill={c} /><path d="M50 286h52v10H50z" fill={INK} /><rect x="60" y="230" width="46" height="17" rx="8.500" fill={W} />{L('M72 258h22M70 270h24', '#ffe08a', 4)}</Both>, 216],
  sneakers: ['#5b9dff', [46, 250, 122, 47], (c, on) => <Both on={on}><path d="M66 254h36v36H52q-4-16 14-20z" fill={c} /><path d="M50 284h52v11H54q-4-4-4-11z" fill={W} stroke="#c9d3f2" stroke-width="2" />{L('M72 266l12 4M70 274l12 3', W, 4)}</Both>, 214],
  slippers: ['#ff8ccb', [44, 248, 130, 50], (c, on) => <Both on={on}><path d="M48 290c-4-16 10-25 20-28h34v28z" fill={c} /><ellipse cx="85" cy="262" rx="17" ry="6" fill={dark(c)} /><rect x="46" y="286" width="57" height="9" rx="4.500" fill={dark(c)} /><circle cx="61" cy="272" r="8" fill={W} /></Both>, 218],
  mittens: ['#5b9dff', [22, 170, 102, 46], (c, on) => <Both on={on}><path d="M27 190c-4 20 6 24 16 23 12 0 16-10 14-24z" fill={c} /><circle cx="59" cy="195" r="7" fill={c} /><path d="M29 177l30 5-3 11-29-4z" fill={W} /></Both>, 146],
  armbands: ['#ff9d42', [32, 134, 102, 42], (c, on) => <Both on={on}><g transform="rotate(32 57 154)"><rect x="38" y="142" width="38" height="24" rx="11" fill={c} />{L('M48 146v16M58 146v16', W, 4)}</g></Both>, 166],
  umbrella: ['#ff6fae', [124, 10, 114, 200], c => <>{L('M164 206q-10 4-10-6L190 60', '#6b4a2a', 6)}<g transform="rotate(12 190 60)"><path d="M136 66a54 48 0 0 1 108 0q-13.500-9-27 0-13.500-9-27 0-13.500-9-27 0-13.500-9-27 0z" fill={c} /><path d="M163 66q4-34 27-48 23 14 27 48-13.500-9-27 0-13.500-9-27 0z" fill={light(c)} /></g></>],
  kite: ['#8a5cf6', [148, -8, 84, 212], c => <>{L('M160 196Q200 150 196 78', '#5a6a90', 3)}<path d="M200-6l26 36-28 50-26-38z" fill={c} /><path d="M200-6l-2 86M172 42l54-12" fill="none" stroke={W} stroke-width="4" /><path d="M190 100l14 6-14 8zM196 126l14 4-12 10z" fill="#ffcb2e" /></>],
  teddy: ['#c98f55', [2, 164, 62, 76], c => <><circle cx="17" cy="176" r="8" fill={c} /><circle cx="47" cy="176" r="8" fill={c} /><ellipse cx="32" cy="218" rx="18" ry="19" fill={c} /><circle cx="32" cy="188" r="19" fill={c} /><ellipse cx="32" cy="194" rx="9" ry="7" fill="#f0d3ac" /><circle cx="25" cy="185" r="2.500" fill={INK} /><circle cx="39" cy="185" r="2.500" fill={INK} /><circle cx="32" cy="191" r="3" fill={INK} /><ellipse cx="32" cy="220" rx="10" ry="11" fill="#f0d3ac" /></>],
  bucket: ['#f2543d', [8, 188, 64, 72], c => <>{L('M18 220q20-46 44 0', '#8d97ad', 4)}<path d="M14 218h50l-6 38H20z" fill={c} /><rect x="11" y="214" width="56" height="9" rx="4.500" fill={dark(c)} />{L('M34 216l-10-26', '#3f8cff', 6)}</>],
}
/** From the skin outwards. What is in the hands comes last. */
const LAYERS = ['socks', 'legs', 'feet', 'top', 'coat', 'arms', 'hands', 'neck', 'face', 'head', 'eyes', 'left', 'right'] as const
const hue = (name: Garment, colour: number) => colour < 0 ? DRAWN[name][0] : COLOURS[colour]![0]
/** As it lies on the shelf. */
export const Piece = ({ name, colour }: Worn) => <svg viewBox={DRAWN[name][1].join(' ')} preserveAspectRatio="xMidYMax meet" aria-hidden="true">{DRAWN[name][2](hue(name, colour), DRAWN[name][3])}</svg>

const FUR: Record<Beast, [string, string]> = { bear: ['#c98f55', '#f0d3ac'], cat: ['#ff9d42', '#fff1dc'], mouse: ['#aab4cc', '#eef2fa'], dog: ['#f0dcbc', '#fff8ec'] }
const EARS: Record<Beast, ComponentChildren> = {
  bear: <><circle cx="60" cy="36" r="19" fill="#c98f55" /><circle cx="60" cy="36" r="10" fill="#f0d3ac" /></>, cat: <><path d="M52 62 50 14l36 18z" fill="#ff9d42" stroke="#ff9d42" stroke-width="6" stroke-linejoin="round" /><path d="M58 42l-1-18 14 9z" fill="#ff8ccb" /></>,
  mouse: <><circle cx="50" cy="40" r="28" fill="#aab4cc" /><circle cx="50" cy="40" r="17" fill="#ffc4de" /></>, dog: <path d="M62 40c-22-6-30 14-29 38 0 18 6 30 16 28 12-2 14-30 18-50z" fill="#a8703c" />,
}
export type Mood = 'calm' | 'glad' | 'hot' | 'cold' | 'no' | 'sleepy' | 'asleep'
function Face({ who, mood }: { who: Beast; mood: Mood }) {
  const shut = mood === 'asleep' || mood === 'glad' || mood === 'cold'
  return <>
    {who === 'dog' && <ellipse cx="118" cy="68" rx="20" ry="22" fill="#a8703c" />}<ellipse cx="100" cy="93" rx="27" ry="20" fill={FUR[who][1]} />
    {[80, 120].map(x => shut ? <g key={x}>{L(mood === 'glad' ? `M${x - 8} 72q8-10 16 0` : mood === 'cold' ? `M${x - 7} 66l14 5-14 5` : `M${x - 8} 70q8 8 16 0`, INK, 5)}</g> : <g key={x}><circle cx={x} cy="70" r="8.500" fill={INK} /><circle cx={x + 3} cy="67" r="3" fill={W} />{mood === 'sleepy' && <path d={`M${x - 10} 70a10 10 0 0 1 20 0z`} fill={FUR[who][0]} />}</g>)}
    <ellipse cx="100" cy="85" rx="8" ry="6" fill={who === 'cat' || who === 'mouse' ? '#ff6fae' : INK} />{who === 'cat' || who === 'mouse' ? L('M66 90l-22-4M66 97l-22 4M134 90l22-4M134 97l22 4', '#8a93a8', 3) : null}
    {mood === 'glad' ? <path d="M86 96h28q-2 15-14 15T86 96z" fill="#8f2438" /> : mood === 'cold' ? L('M84 102l5-4 6 4 5-4 6 4 5-4 5 4', INK, 4) : mood === 'no' ? L('M88 103q12-8 24 0', INK, 4) : mood === 'hot' ? <ellipse cx="100" cy="102" rx="8" ry="6" fill="#8f2438" /> : mood === 'asleep' ? <circle cx="100" cy="102" r="4" fill={INK} /> : L('M88 98q12 11 24 0', INK, 4)}
    {mood === 'hot' && <g fill="#5bb8f0" class="dress-drips"><path d="M46 60q-8 12 0 16 8-4 0-16zM156 52q-8 12 0 16 8-4 0-16zM150 88q-6 10 0 13 6-3 0-13z" /></g>}<g fill="#ff9d9d" opacity={mood === 'cold' ? 0 : .55}><circle cx="64" cy="88" r="7" /><circle cx="136" cy="88" r="7" /></g>
  </>
}
/** Somebody with what it wears; `fresh`: that was put on just now. */
export function Doll({ who, mood = 'calm', worn, fresh }: { who: Beast; mood?: Mood; worn: readonly Worn[]; fresh?: Garment | undefined }) {
  const [fur, belly] = FUR[who], wears = (slot: string) => worn.filter(x => SLOT[x.name] === slot).map(({ name, colour }) => <g key={name} data-on={name} class={fresh === name ? 'dress-on' : undefined}>{DRAWN[name][2](hue(name, colour))}</g>)
  return (
    <svg class="dress-body" viewBox="-42 -14 284 314" aria-hidden="true">
      {(who === 'cat' || who === 'mouse') && L('M128 212c36 16 66-6 58-36-4-14 4-24 16-22', who === 'mouse' ? '#ffc4de' : fur, who === 'mouse' ? 7 : 14)}
      <Both>{L('M83 200V270', fur, 29, 'butt')}<ellipse cx="78" cy="280" rx="23" ry="13" fill={fur} />{L('M72 133Q48 156 41 190', fur, 25)}</Both><path d="M66 130c0-14 12-20 34-20s34 6 34 20l6 62c2 20-12 28-40 28s-42-8-40-28z" fill={fur} /><ellipse cx="100" cy="172" rx="25" ry="32" fill={belly} />
      {LAYERS.map(l => l === 'face' ? <g key={l}><Both>{EARS[who]}</Both><circle cx="100" cy="72" r="50" fill={fur} /><Face who={who} mood={mood} /></g> : wears(l))}
    </svg>
  )
}

const FLAKES = [[8, 10], [22, 30], [36, 6], [50, 24], [64, 10], [78, 32], [90, 12], [14, 46], [44, 44], [84, 50]], SKY: Record<Weather, [string, string]> = { sun: ['#8fd8ff', '#8fe0a4'], rain: ['#9fb0c8', '#7cbf90'], snow: ['#bcd3f0', '#ffffff'], wind: ['#b9e2f5', '#c9dc7a'], night: ['#1d2a5c', '#2f4a7a'], beach: ['#8fd8ff', '#ffe0a0'] }
const cloud = (x: number, y: number, k: number, fill: string) => <path d="M4 14a7 7 0 0 1 3-13 9 9 0 0 1 16-2 8 8 0 0 1 5 15z" transform={`translate(${x} ${y}) scale(${k})`} fill={fill} />
/** The weather, small behind a window or as large as the screen: its ground is at 62 of 80. */
export function Sky({ of }: { of: Weather }) {
  const [sky, ground] = SKY[of]
  return <>
    <path d="M-60-60h220v200H-60z" fill={sky} />
    {(of === 'sun' || of === 'beach') && <g><circle cx="24" cy="20" r="11" fill="#ffcb2e" />{Array.from({ length: 8 }, (_, i) => <path key={i} d="M24 5V1" stroke="#ffb31a" stroke-width="3" stroke-linecap="round" transform={`rotate(${i * 45} 24 20)`} />)}{cloud(60, 12, .9, W)}</g>}
    {of === 'night' && <><path d="M32 8a14 14 0 1 0 8 22A12 12 0 0 1 32 8z" fill="#ffe08a" /><g fill="#ffe08a" class="dress-stars">{[[58, 10], [74, 24], [90, 10], [52, 34], [84, 42], [10, 44]].map(([x, y]) => <path key={x} d={`M${x} ${y! - 4}l1 3 3 1-3 1-1 3-1-3-3-1 3-1z`} />)}</g></>}
    {(of === 'rain' || of === 'snow') && <>{cloud(6, 6, 1.1, of === 'rain' ? '#6f7f9a' : W)}{cloud(52, 4, 1.4, of === 'rain' ? '#5f6e89' : W)}</>}
    {of === 'wind' && <>{cloud(56, 8, 1, W)}{L('M4 24h38q9 0 9-7t-8-7M2 34h58q10 0 10 8t-8 7M12 44h24', W, 3)}</>}
    {of === 'beach' && <path d="M-60 44h220v24H-60z" fill="#3fa9ea" />}<path d={of === 'beach' ? 'M-60 58q70-6 110 0t110-2v90H-60z' : 'M-60 62q70-8 110-2t110-2v90H-60z'} fill={ground} />
    {of === 'wind' && <g><path d="M80 62V44" stroke="#7a4a20" stroke-width="3" /><path d="M80 48q-2-16 16-14-2 14-16 14z" fill="#e08a2b" /><g fill="#e08a2b" class="dress-leaves"><path d="M20 52q5-5 9 0-5 5-9 0zM48 48q5-5 9 0-5 5-9 0zM66 20q5-5 9 0-5 5-9 0z" /></g></g>}
    {of === 'rain' && <g class="dress-rain" stroke="#3f8cff" stroke-width="2" stroke-linecap="round">{FLAKES.map(([x, y]) => <path key={x} d={`M${x} ${y! + 16}l-3 8`} />)}</g>}{of === 'snow' && <g class="dress-snow" fill={W}>{FLAKES.map(([x, y]) => <circle key={x} cx={x} cy={y! + 14} r="2.200" />)}</g>}
  </>
}
