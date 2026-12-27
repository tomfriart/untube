/** What one writes with, where that lies, and how a word looks when it is written. */
import type { SVGAttributes } from 'preact'
import { read, write } from '../lib/storage'
import type { Area, Box, Point } from './lay'
import type { Item } from './letters'
import type { Words } from './words'

export const INK = '#0e2350', EDGE = 14
const HUES = ['#f2543d', '#8a5cf6', '#2f6bff', '#1f9a59', '#e0721c']
interface Kind { /** What it is written on, '' for the usual. */ back: string; /** The lines, the letter one writes in, and the edge of that. */ ink: string; road: string; edge: string; /** Behind the letter it is about. */ low: string; hues: string[]; /** How wide it writes. */ wide: number }
const PAPER = { back: '', ink: INK, road: '#fff', edge: INK, low: '#fff', wide: 1 }
export const PENS = {
  pencil: { ...PAPER, hues: HUES },
  chalk: { back: '#2f6152', ink: '#e4f4ec', road: '#4b8371', edge: '#e4f4ec', low: '#27503f', hues: ['#fff', '#ffe27a', '#ffb8d4', '#a8e0ff', '#c6f2b4'], wide: 1.15 },
  sand: { back: '#f3dba4', ink: '#8a6a35', road: '#fff1cf', edge: '#cda768', low: '#ecce8c', hues: ['#b98a45'], wide: 1.3 },
  rainbow: { ...PAPER, hues: ['url(#rainbow)'] },
} satisfies Record<string, Kind>
export type Pen = keyof typeof PENS
const KINDS = Object.keys(PENS) as Pen[], KEY = 'kids_pen'
/** The one of the last time, on this device. */
export const lastPen = () => read<Pen>(KEY, 'pencil', (v): v is Pen => typeof v === 'string' && v in PENS)

/** Beside the letters, or below them on a screen that stands. */
export function pensAt({ w, h }: Box) {
  const beside = w > h * 1.1, gap = 8, size = Math.max(44, Math.min(beside ? 76 : 70, ((beside ? h : w) - 2 * EDGE - 3 * gap) / 4)), step = size + Math.min(18, Math.max(gap, ((beside ? h : w) - 2 * EDGE - 4 * size) / 3))
  return { beside, size, at: (i: number): Point => beside ? { x: EDGE + size / 2, y: h / 2 + (i - 1.5) * step } : { x: w / 2 + (i - 1.5) * step, y: h - EDGE - size / 2 } }
}
/** Where one writes. */
export function areaOf(box: Box): Area {
  const top = Math.min(92, Math.max(56, box.h * .15)), { beside, size } = pensAt(box), x = beside ? EDGE * 2 + size : EDGE
  return { x, y: top, w: box.w - x - EDGE, h: box.h - top - EDGE - (beside ? 0 : size + EDGE) }
}

const PICS: Record<Pen, preact.JSX.Element> = {
  pencil: <><path d="M8 92 16 66 34 84z" fill="#ffe0b8" /><path d="M8 92l3-11 8 8z" fill={INK} /><path d="M16 66 66 16l18 18-50 50z" fill="#f2543d" /><path d="M66 16l5-5a8 8 0 0 1 11 0l7 7a8 8 0 0 1 0 11l-5 5z" fill="#ff8ccb" /></>,
  chalk: <><rect x="6" y="10" width="88" height="80" rx="12" fill="#c97a35" /><rect x="15" y="19" width="70" height="62" rx="5" fill="#2f6152" /><path d="M26 62q12-34 24-10t24-14" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-dasharray="9 5" /></>,
  sand: <><path d="M4 78q46-22 92 0v14H4z" fill="#e3b866" /><path d="M42 74V30a9 9 0 0 1 18 0v22l16 6a9 9 0 0 1 6 11l-5 17H46z" fill="#ffd9b0" stroke="#8a5a34" stroke-width="5" stroke-linejoin="round" /></>,
  rainbow: <g fill="none" stroke-width="10"><path d="M10 82a40 40 0 0 1 80 0" stroke="#f2543d" /><path d="M20 82a30 30 0 0 1 60 0" stroke="#ffcb2e" /><path d="M30 82a20 20 0 0 1 40 0" stroke="#33bd74" /><path d="M40 82a10 10 0 0 1 20 0" stroke="#5b9dff" /></g>,
}
export function Pens({ box, pen, w, onPick }: { box: Box; pen: Pen; w: Words; onPick: (p: Pen) => void }) {
  const { size, at } = pensAt(box)
  return <div role="radiogroup" aria-label={w.with.what}>{KINDS.map((k, i) => { const p = at(i); return <button type="button" role="radio" key={k} class="act-pen" aria-checked={k === pen} aria-label={w.with[k]} style={{ left: `${p.x - size / 2}px`, top: `${p.y - size / 2}px`, width: `${size}px`, height: `${size}px` }} onClick={() => { write(KEY, k); onPick(k) }}><svg viewBox="0 0 100 100" aria-hidden="true">{PICS[k]}</svg></button> })}</div>
}
/** Seven colours, one after the other, over so many pixels. */
export const Rainbow = ({ over }: { over: number }) => <linearGradient id="rainbow" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={over} y2={over * .8} spreadMethod="repeat">{['#f2543d', '#ff9d42', '#f2b705', '#33bd74', '#2f8bff', '#8a5cf6', '#f2543d'].map((c, i) => <stop key={i} offset={i / 6} stop-color={c} />)}</linearGradient>
/** A line of that pen: chalk has grains, and a finger pushes the sand aside. */
export function Lines({ pen, paths, colour, width, mask, kind }: { pen: Pen; paths: string[]; colour: string; width: number; mask?: string | undefined; kind?: string }) {
  const wide = width * PENS[pen].wide, all = (more: SVGAttributes<SVGPathElement>) => paths.map((d, k) => <path key={k} d={d} {...more} />)
  return <g mask={mask}>{pen === 'sand' && <g stroke="#fff7e2" stroke-width={wide * 1.5}>{all({})}</g>}<g class={kind} stroke={colour} stroke-width={wide}>{all({})}</g>{pen === 'chalk' && <g stroke={PENS.chalk.low} stroke-width={wide * .16} stroke-dasharray={`.1 ${wide * .55}`} opacity=".55">{all({ transform: `translate(${wide * .2} ${wide * -.18})` })}{all({ transform: `translate(${wide * -.22} ${wide * .2})`, 'stroke-dashoffset': wide * .3 })}</g>}</g>
}

export const line = (points: Point[], digits = 1) => `M${points.map(p => `${p.x.toFixed(digits)} ${p.y.toFixed(digits)}`).join('L')}`
/** The word as it should look, small: for the lines above, and for the cards of the other game. */
export function Written({ items, on, colour = INK, thick = .15, low = 1, room = 0 }: { items: Item[]; /** So far below the line there is room, also when no letter needs it, and it is so wide. */ low?: number; room?: number; /** Which letters have another colour. */ on?: (i: Item) => string | undefined; colour?: string | undefined; thick?: number }) {
  const all = items.flatMap(i => i.glyph.strokes.flat().map(([x, y]) => [x + i.x, y] as const)), xs = all.map(p => p[0]), ys = all.map(p => p[1]), own = Math.max(...xs) - Math.min(...xs), w = Math.max(own, room) + thick, x = Math.min(...xs) - (w - own) / 2, y = Math.min(0, ...ys) - thick / 2, h = Math.max(low, ...ys) + thick / 2 - y
  return <svg class="g-written" viewBox={`${x} ${y} ${w} ${h}`} style={{ '--wide': w / h }} aria-hidden="true"><g fill="none" stroke-width={thick} stroke-linecap="round" stroke-linejoin="round">{items.map(i => <g key={i.from} stroke={on?.(i) ?? colour}>{i.glyph.strokes.map((s, k) => <path key={k} d={line(s.map(([a, b]) => ({ x: a + i.x, y: b })), 3)} />)}</g>)}</g></svg>
}
