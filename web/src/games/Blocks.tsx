/** The blocks one builds with, drawn in boxes of 100 for each square they take. */
import type { ComponentChildren } from 'preact'
import type { Block, Kind } from './building'

/** Of the six colours, and what is darker in them. In the order of the paints. */
export const TINTS = [['#f2543d', '#c23a26'], ['#ffcb2e', '#d99a00'], ['#5b9dff', '#2f6fe0'], ['#33bd74', '#1d8a50'], ['#ff9d42', '#cf6c12'], ['#b394ff', '#7a55e6']] as const
type Draw = (w: number, h: number, a: string, b: string) => ComponentChildren
const block: Draw = (w, h, a, b) => <><rect x="3" y="3" width={w - 6} height={h - 6} rx="14" fill={a} /><path d={`M3 ${h - 22}h${w - 6}v5a14 14 0 0 1-14 14H17a14 14 0 0 1-14-14z`} fill={b} /></>
const DRAW: Record<Kind, Draw> = {
  block,
  window: (w, h, a, b) => { const s = Math.min(w, h) / 200; return <>{block(w, h, a, b)}<g transform={`translate(${w / 2} ${h / 2 - 8}) scale(${.5 + s * .9})`}><rect x="-36" y="-36" width="72" height="72" rx="14" fill="#fff" /><rect x="-27" y="-27" width="54" height="54" rx="8" fill="#8edcff" /><path d="M0-27v54M-27 0h54" stroke="#fff" stroke-width="8" /></g></> },
  door: (w, h, a, b) => { const r = Math.min(w * .32, 52), top = h * .3; return <>{block(w, h, a, b)}<path d={`M${w / 2 - r} ${h - 3}V${top + r}a${r} ${r} 0 0 1 ${2 * r} 0v${h - 3 - top - r}z`} fill="#7a4a20" /><circle cx={w / 2 + r * .5} cy={h - (h - top) * .42} r="8" fill="#ffcb2e" /></> },
  roof: (w, h, a, b) => <><path d={`M${w / 2 - 9} 8q9-8 18 0L${w - 6} ${h - 14}q6 11-6 11H12q-12 0-6-11z`} fill={a} /><path d={`M6 ${h - 16}h${w - 12}q2 13-6 13H12q-8 0-6-13z`} fill={b} /></>,
  arch: (w, h, a, b) => { const r = Math.min(w / 4, h - 34); return <><path d={`M3 17A14 14 0 0 1 17 3h${w - 34}a14 14 0 0 1 14 14v${h - 20}H${w / 2 + r}a${r} ${r} 0 0 0-${2 * r} 0H3z`} fill={a} /><path d={`M3 ${h - 22}h${w / 2 - r + 1}l-4 19H3zM${w - 3} ${h - 22}h-${w / 2 - r + 1}l4 19h${w / 2 - r - 7}z`} fill={b} /></> },
  dome: (w, h, a, b) => <><path d={`M4 ${h - 3}a${w / 2 - 4} ${h - 8} 0 0 1 ${w - 8} 0z`} fill={a} /><path d={`M4 ${h - 3}q0-9 1-16h${w - 10}q1 7 1 16z`} fill={b} /></>,
  flag: (_, h) => <><path d={`M36 ${h - 3}V10`} stroke="#0e2350" stroke-width="9" stroke-linecap="round" /><path d="M40 10l46 18-46 20z" fill="#f2543d" /></>,
}
/** `unit`: how large a square is, in pixels. */
export const Brick = ({ of: { kind, w, h, hue }, unit }: { of: Omit<Block, 'id'>; unit: number }) => { const [a, b] = TINTS[hue]!; return <svg width={w * unit} height={h * unit} viewBox={`0 0 ${w * 100} ${h * 100}`} aria-hidden="true">{DRAW[kind](w * 100, h * 100, a, b)}</svg> }
