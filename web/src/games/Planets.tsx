/** What the planets look like, and what is asked about them. Each is drawn in a square of 100; what lies on it ends at its edge by reckoning, as a cut would need a name of its own for every picture. */
import type { ComponentChildren } from 'preact'
import type { Ask, Planet } from './planets'

const C = 50, two = (n: number) => Math.round(n * 100) / 100
/** From side to side over a ball, between these heights from its middle. */
const band = (r: number, from: number, to: number) => { const a = Math.sqrt(r * r - from * from), b = Math.sqrt(r * r - to * to); return `M${two(C - a)} ${C + from}H${two(C + a)}A${r} ${r} 0 0 1 ${two(C + b)} ${C + to}H${two(C - b)}A${r} ${r} 0 0 1 ${two(C - a)} ${C + from}z` }
/** The side that is turned away from the sun, at the right. */
const shade = (r: number) => `M${C} ${C - r}A${r} ${r} 0 0 1 ${C} ${C + r}A${two(r * 1.35)} ${two(r * 1.35)} 0 0 0 ${C} ${C - r}z`
const BALL: Record<Planet, number> = { mercury: 44, venus: 44, earth: 44, mars: 44, jupiter: 46, saturn: 30, uranus: 35, neptune: 44 }
const BASE: Record<Planet, string> = { mercury: '#a9a39c', venus: '#f0c46a', earth: '#3f9bf0', mars: '#e2673a', jupiter: '#e9c79c', saturn: '#ecd28b', uranus: '#9fe6e6', neptune: '#4a6df0' }

function Skin({ of: p }: { of: Planet }): ComponentChildren {
  if (p === 'mercury') return <><circle cx="32" cy="36" r="9" fill="#8b857e" /><circle cx="66" cy="28" r="6" fill="#8b857e" /><circle cx="72" cy="66" r="10" fill="#8b857e" /><circle cx="36" cy="76" r="7" fill="#8b857e" /><circle cx="18" cy="58" r="4" fill="#8b857e" /><path d="M25 34a9 9 0 0 1 9-7M65 63a10 10 0 0 1 9-7" fill="none" stroke="#c9c4bd" stroke-width="2.500" stroke-linecap="round" /></>
  if (p === 'venus') return <><path d={band(44, -30, -22)} fill="#f9dc9a" /><path d={band(44, 24, 33)} fill="#dda548" /><path d="M10 40q14-9 28 0t28 0 24-2M14 66q16 8 32 0t36 1" fill="none" stroke="#fbe6b4" stroke-width="5" stroke-linecap="round" /></>
  if (p === 'earth') return <><path d="M20 28q8-12 24-14 8 4 2 10t-2 12-10 8-6 12-8-6-3-12zM60 18q14 4 22 16l-8 4-8-2-8-8zM62 52q12-6 22 2-1 16-13 26-8-2-6-12t-7-10zM30 70q8-2 12 5t-3 13q-9-4-14-11z" fill="#4cc06b" /><path d="M36 12q14-6 28 0-6 6-14 5t-14-5zM40 91q10-4 20 0-10 3.500-20 0z" fill="#fff" /></>
  if (p === 'mars') return <><path d="M12 46q14-8 26 0t18-4 14 6-10 9-20 2-18 4-10-8z" fill="#bd4c25" /><circle cx="70" cy="72" r="7" fill="#c9552b" /><circle cx="36" cy="26" r="5" fill="#c9552b" /><path d="M37 9q13-6 26 0-5 6-13 6T37 9z" fill="#fff" opacity=".9" /></>
  if (p === 'jupiter') return <><path d={band(46, -34, -24)} fill="#c98f5e" /><path d={band(46, -14, -6)} fill="#d9a878" /><path d={band(46, 6, 18)} fill="#b9774a" /><path d={band(46, 28, 35)} fill="#d9a878" /><ellipse cx="72" cy="68" rx="12.500" ry="8" fill="#f4e0c2" /><ellipse cx="72" cy="68" rx="10" ry="6" fill="#e2412f" /></>
  if (p === 'saturn') return <><path d={band(30, -20, -13)} fill="#d9b566" /><path d={band(30, 14, 21)} fill="#d9b566" /></>
  if (p === 'uranus') return <path d="M34 20q-7 30 0 60M64 19q7 31 0 62" fill="none" stroke="#c9f4f2" stroke-width="5" stroke-linecap="round" />
  return <><path d="M12 38q18-8 34-2t38-4M16 70q20 8 40 1t26 2" fill="none" stroke="#86a0ff" stroke-width="5" stroke-linecap="round" /><ellipse cx="33" cy="30" rx="10" ry="6" fill="#2b46b8" /></>
}
/** Half of a ring lies behind it. */
const rings = (p: Planet, front: boolean, pale?: string) => p === 'saturn' ? <g transform="rotate(-16 50 50)" fill="none"><path d={front ? 'M7 50A43 13 0 0 0 93 50' : 'M7 50A43 13 0 0 1 93 50'} stroke={pale ?? '#c79a5b'} stroke-width="9" /><path d={front ? 'M7 50A43 13 0 0 0 93 50' : 'M7 50A43 13 0 0 1 93 50'} stroke={pale ?? '#f6e3b8'} stroke-width="3" /></g>
  : p === 'uranus' ? <path d={front ? 'M50 3A9 47 0 0 1 50 97' : 'M50 3A9 47 0 0 0 50 97'} fill="none" stroke={pale ?? '#e6fbfa'} stroke-width="3" transform="rotate(12 50 50)" /> : null

/** `pale`: only where it goes. `glad`: laughs. */
export const Globe = ({ of: p, pale, glad, plain }: { of: Planet; pale?: boolean; glad?: boolean; /** Without a face. */ plain?: boolean }) => {
  const r = BALL[p], k = r / 44
  return (
    <svg class="sky-globe" viewBox="0 0 100 100" aria-hidden="true" data-pale={pale ? '' : undefined}>
      {rings(p, false)}<circle cx={C} cy={C} r={r} fill={BASE[p]} /><Skin of={p} /><path d={shade(r)} fill="#0e1b4a" opacity=".2" />{rings(p, true)}
      {!pale && !plain && <g transform={`translate(50 ${p === 'saturn' ? 43 : 50}) scale(${k})`}>
        {glad ? <path d="M-17-3q5-8 10 0M7-3q5-8 10 0" fill="none" stroke="#1b2350" stroke-width="4" stroke-linecap="round" /> : <><circle cx="-12" cy="-4" r="7" fill="#fff" /><circle cx="12" cy="-4" r="7" fill="#fff" /><circle cx="-11" cy="-3" r="3.800" fill="#1b2350" /><circle cx="13" cy="-3" r="3.800" fill="#1b2350" /></>}
        <path d={glad ? 'M-9 6q9 14 18 0z' : 'M-7 8q7 7 14 0'} fill={glad ? '#7c1d3a' : 'none'} stroke="#1b2350" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round" />
      </g>}
    </svg>
  )
}
export const SunBall = ({ glad }: { glad?: boolean }) => (
  <svg class="sky-globe" viewBox="0 0 100 100" aria-hidden="true">
    <path d={Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, at = (r: number, b: number) => `${two(C + r * Math.cos(b))} ${two(C + r * Math.sin(b))}`; return `M${at(35, a - .2)}L${at(48, a)}L${at(35, a + .2)}z` }).join('')} fill="#ffb02e" /><circle cx={C} cy={C} r="36" fill="#ffd23f" /><circle cx={C} cy={C} r="28" fill="#ffe071" />
    <circle cx="39" cy="46" r="4" fill="#6b3f00" /><circle cx="61" cy="46" r="4" fill="#6b3f00" /><path d={glad ? 'M37 56q13 17 26 0z' : 'M40 58q10 8 20 0'} fill={glad ? '#a8322d' : 'none'} stroke="#6b3f00" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round" /><circle cx="31" cy="56" r="4" fill="#ff9d42" /><circle cx="69" cy="56" r="4" fill="#ff9d42" />
  </svg>
)
export const Rocket = () => <svg class="sky-globe" viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(45 50 50)"><path class="sky-fire" d="M41 78h18l-9 20z" fill="#ffb02e" /><path d="M34 52 20 72v10l16-8zM66 52l14 20v10l-16-8z" fill="#f2543d" /><path d="M50 4c14 11 18 26 18 42v32H32V46C32 30 36 15 50 4z" fill="#fff" /><path d="M50 4c7 5.500 11.500 12 14.500 20h-29C38.500 16 43 9.500 50 4z" fill="#f2543d" /><circle cx="50" cy="44" r="10" fill="#3f8cff" stroke="#c9d3ea" stroke-width="4" /><path d="M32 68h36v10H32z" fill="#c9d3ea" /></g></svg>

const PALE = '#8494cf', dot = (x: number, r: number, colour = PALE, y = 40) => <circle cx={x} cy={y} r={r} fill={colour} />, WHO = '#ffd23f'
/** The question as a picture, for who can not read: what is meant is yellow, or drawn as it is. */
export const Riddle = ({ of: a }: { of: Ask }) => (
  <svg class="sky-riddle" viewBox="0 0 200 80" aria-hidden="true">
    {a === 'rings' && <>{dot(100, 20)}<ellipse cx="100" cy="40" rx="46" ry="11" fill="none" stroke={WHO} stroke-width="8" transform="rotate(-14 100 40)" /><path d="M80.500 36a20 20 0 0 1 39-7l-2 2a60 30 0 0 0-37 5z" fill={PALE} /></>}
    {a === 'largest' && <>{dot(34, 11)}{dot(100, 36, WHO)}{dot(164, 15)}</>}
    {a === 'smallest' && <>{dot(40, 28)}{dot(100, 10, WHO)}{dot(160, 30)}</>}
    {a === 'home' && <><path d="M58 78a42 42 0 0 1 84 0z" fill="#4cc06b" /><path d="M78 24h44v30H78z" fill="#fff" /><path d="M70 28 100 4l30 24z" fill="#f2543d" /><path d="M94 36h12v18H94z" fill="#8a5a2e" /><circle cx="150" cy="34" r="12" fill="#2f8f4a" /><path d="M147 42h6v24h-6z" fill="#8a5a2e" /></>}
    {a === 'red' && <path d="M62 44q-8-20 14-22 8-18 28-10 22-8 28 12 20 6 8 24 2 20-20 18-14 14-30 2-26 6-28-24z" fill="#e2503a" />}
    {(a === 'near' || a === 'far') && <><path d="M58 40H186" stroke={PALE} stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round" />{Array.from({ length: 12 }, (_, i) => <path key={i} d="M38 14v-7" stroke="#ffb02e" stroke-width="5" stroke-linecap="round" transform={`rotate(${i * 30} 38 40)`} />)}{dot(38, 20, '#ffd23f')}{dot(88, 12, a === 'near' ? '#fff' : PALE)}{dot(136, 12)}{dot(184, 12, a === 'far' ? '#fff' : PALE)}</>}
    {a === 'spot' && <>{dot(100, 36)}<ellipse cx="108" cy="50" rx="18" ry="11" fill="#e2412f" /></>}
    {a === 'side' && <>{dot(100, 24)}<ellipse cx="100" cy="40" rx="8" ry="36" fill="none" stroke={WHO} stroke-width="5" transform="rotate(12 100 40)" /><path d="M140 22q22 18 0 38m0 0 2-14m-2 14 14-1" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" /><path d="M60 58q-22-18 0-38" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" /></>}
  </svg>
)
