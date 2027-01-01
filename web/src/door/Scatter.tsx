import type { VNode } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { BRIGHT, type Coat } from './coat'
import type { Lying } from './curtain'
import { outline, picture } from './drawn'
import { scatter, soft, type Box, type Kind, type Thing } from './scatter'
import './scatter.css'

const at = (t: Thing, size: number, alive?: VNode) => `translate(${t.x - size / 2}px, ${t.y - size / 2}px) rotate(${alive ? t.turn % 40 - 20 : t.turn}deg)`
function Drawn({ kind, hue }: { kind: Kind; hue: string }) {
  const { d, fill, line } = outline(kind)
  return <svg viewBox="0 0 100 100"><path d={d} fill={fill ? hue : 'none'} {...(line && { stroke: hue, 'stroke-width': line, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })} /></svg>
}
interface PieceProps { t: Thing; i: number; hue: string; still?: boolean; alive?: VNode | undefined }
const Piece = ({ t, i, hue, alive }: PieceProps) => <i style={{ width: `${t.size}px`, height: `${t.size}px`, transform: at(t, t.size, alive), '--i': i }}>{alive ?? <Drawn kind={t.kind} hue={hue} />}</i>

/** The same for a browser that is slow in drawing (Firefox). It keeps the size it came with; a smaller one is the same picture, scaled, so that nothing is drawn or laid out while it moves. */
function Calm({ t, i, hue, still, alive }: PieceProps) {
  const { current: size } = useRef(t.size)
  return (
    <i class={still ? 'still' : ''} style={{ width: `${size}px`, height: `${size}px`, transform: `${at(t, size, alive)} scale(${t.size / size})`, '--i': i }}>
      {alive ?? <img src={picture(t.kind, hue)} alt="" />}
    </i>
  )
}

/** What one reads or taps on the page, in its own coordinates. */
function busy(door: HTMLElement): Box[] {
  const from = door.getBoundingClientRect()
  return [...door.querySelectorAll('h1, p, button, input, label, .lbl, .pin-dots, .halo, .big-me, .th, .blob')].map(e => e.getBoundingClientRect()).filter(b => b.width && b.height)
    .map(b => ({ x: b.x - from.x, y: b.y - from.y + door.scrollTop, w: b.width, h: b.height }))
}

/** Where everything lies on the screen, for the curtain (curtain.ts). */
let lying: () => Lying[] = () => []
export const lies = () => lying()

interface All { h: number; w: number; soft: Thing[]; bright: Thing[] }
interface Props { /** What is shown now; the things make room for it. */ page: string; coat: Coat; /** Images that only move: less lively, and light for every browser. */ calm?: boolean; /** What some of them are instead: something with a face, which never stands on its head. */ alive?: (t: Thing) => VNode | undefined }
/** The background of a coloured page, as the first thing in it: another one each time. */
export function Scatter({ page, coat, calm = false, alive }: Props) {
  const One = calm ? Calm : Piece
  const bright = BRIGHT.filter(c => !coat.not.includes(c)), layer = useRef<HTMLDivElement>(null), [things, setThings] = useState<All>()
  /** For each width of the page: a device that is turned back has everything where it was. */
  const lay = useRef(new Map<number, All>())
  useLayoutEffect(() => {
    const door = layer.current!.parentElement!, inside = [...door.children].filter((e): e is HTMLElement => e instanceof HTMLElement && e !== layer.current)
    const arrange = () => setThings(was => {
      const w = door.clientWidth, h = Math.max(door.clientHeight, ...inside.map(e => e.offsetTop + e.offsetHeight + 24))
      // The keyboard of a phone takes half of the page away for a moment.
      if (was && was.w === w && h < was.h && door.querySelector('input:focus')) return was
      const top = document.querySelector<HTMLElement>('.roof')?.offsetHeight ?? -Infinity, before = was?.w === w ? was : lay.current.get(w) ?? was
      const now = { w, h, bright: scatter(w, h, busy(door), Math.random, before?.bright, top), soft: before?.w === w && before.h === h ? before.soft : soft(w, h, Math.random, top) }
      lay.current.set(w, now); return now
    })
    arrange()
    if (!('ResizeObserver' in window)) return undefined
    const see = new ResizeObserver(arrange); see.observe(door); inside.forEach(e => see.observe(e))
    return () => see.disconnect()
  }, [page])
  lying = () => {
    const from = layer.current?.getBoundingClientRect(), of = (hues: readonly string[]) => ({ kind, size, x, y, turn, colour }: Thing): Lying => ({ kind, size, turn, hue: hues[colour % hues.length]!, x: x + (from?.x ?? 0), y: y + (from?.y ?? 0) })
    return from && things ? [...things.soft.map(t => ({ ...of(coat.soft)(t), under: true })), ...things.bright.filter(t => t.size).map(of(bright))] : []
  }
  useEffect(() => () => { lying = () => [] }, [])
  return (
    <div class={`scatter ${calm ? 'calm' : ''}`} ref={layer} aria-hidden="true" style={{ height: `${things?.h ?? 0}px` }}>
      {things?.soft.map((t, i) => <One still key={`soft ${t.id}`} t={t} i={i} hue={coat.soft[t.colour]!} />)}
      {things?.bright.map((t, i) => <One key={t.id} t={t} i={i + 3} hue={bright[t.colour % bright.length]!} alive={alive?.({ ...t, size: t.full ?? t.size })} />)}
    </div>
  )
}
