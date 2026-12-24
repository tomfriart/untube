import { useComputed, type ReadonlySignal } from '@preact/signals'
import { useId } from 'preact/hooks'
import { useGlide } from '../lib/glide'
import { skin } from '../theme/skin'

const clean = (v: number) => Math.min(100, Math.max(0, Number.isFinite(v) ? v : 0))
const aria = (value: number, label?: string) => label
  ? { role: 'progressbar' as const, 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(value) }
  : { 'aria-hidden': true as const }

/** Watched progress, or a download when `running`: a wavy line, in Glass a straight one, in Dot a row of dots. */
export const Wave = ({ value, running, label }: { value: number; running?: boolean; label?: string }) => running ? <Running value={clean(value)} label={label} /> : <Line v={clean(value)} label={label} />

function Running({ value, label }: { value: number; label: string | undefined }) {
  const at = useGlide(value), width = useComputed(() => `${at.value}%`), rest = useComputed(() => `${Math.min(99, at.value + 2)}%`), style = useComputed(() => `--at:${at.value}%`)
  return <Line v={value} label={label} width={width} rest={rest} style={style} running />
}

function Line({ v, running, label, width = `${v}%`, rest = `${v + 2}%`, style = `--at:${v}%` }: { v: number; running?: boolean; label: string | undefined; width?: string | ReadonlySignal<string>; rest?: string | ReadonlySignal<string>; style?: string | ReadonlySignal<string> }) {
  const id = useId()
  // How it is drawn is up to the style file of the theme.
  if (skin.value !== 'expressive') return <div class={`wave ${running ? 'going-on' : ''}`} style={style} {...aria(v, label)}><i /></div>
  return (
    <div class="wave" {...aria(v, label)}>
      <svg width="100%" height="10">
        <defs><pattern id={id} width="28" height="10" patternUnits="userSpaceOnUse"><path d="M-7 5Q0 0 7 5T21 5T35 5" fill="none" stroke="currentColor" stroke-width="3.6" /></pattern></defs>
        {/* Longer than any bar: in percent it would end too early in a short part. */}
        <svg width={width} height="10"><rect class={running ? 'run' : ''} x="-28" width="4000" height="10" fill={`url(#${id})`} /></svg>
        {(running || v < 97) && <line x1={rest} x2="99%" y1="5" y2="5" />}
      </svg>
    </div>
  )
}

const ringPath = (size: number, wavy: boolean) => {
  const r = size / 2 - 4
  return 'M' + Array.from({ length: 121 }, (_, i) => {
    const a = i / 120 * 2 * Math.PI, w = wavy ? r + 1.5 * Math.cos(10 * a) : r
    return `${(size / 2 + w * Math.sin(a)).toFixed(1)} ${(size / 2 - w * Math.cos(a)).toFixed(1)}`
  }).join('L')
}
const paths = new Map<string, string>()
const pathOf = (size: number, wavy: boolean) => { const key = `${size}${wavy}`; if (!paths.has(key)) paths.set(key, ringPath(size, wavy)); return paths.get(key)! }
/** `n` of the dots that go round once in `of` steps: dashes without length, with round ends. */
const dotted = (n: number, of: number) => `0 ${100 / of} `.repeat(Math.max(0, n - 1)) + '0 200'

/** For downloads. `busy` while there is nothing to count: a part of the ring
    goes round at the start, the whole wavy ring turns at the end. */
export function Ring({ value, at, busy, size = 40, label }: { value: number; at?: ReadonlySignal<number>; busy?: 'asks' | 'ends' | false; size?: number; label?: string }) {
  const v = clean(value), own = useGlide(v), now = at ?? own
  const look = skin.value, dots = size < 40 ? 12 : size < 60 ? 16 : 24, inDots = look === 'dot'
  // An empty part would still show as a dot.
  const part = useComputed(() => skin.value === 'dot' ? dotted(Math.round(now.value / 100 * dots), dots) : `${now.value} 100`), some = useComputed(() => now.value > 0 ? 1 : 0)
  return (
    <span class={`ring ${busy || ''}`} {...aria(v, label)}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} fill="none">
        <circle cx={size / 2} cy={size / 2} r={size / 2 - 4} {...(inDots && { pathLength: 100, 'stroke-dasharray': `0 ${100 / dots}` })} />
        <path d={pathOf(size, look === 'expressive')} pathLength={100} stroke-dasharray={busy === 'asks' ? inDots ? dotted(4, dots) : '22 100' : part} opacity={busy ? 1 : some} />
      </svg>
    </span>
  )
}
