/** The wooden board: what lies on it is cut into pieces by the child itself, and stays there until it is taken to the dish. */
import type { ComponentChildren } from 'preact'
import { useRef, useState } from 'preact/hooks'
import { cutAt, groups, LIES, partsFor, type Cooking, type Food, type Kitchen } from './cooking'
import { Knife, Whole } from './Food'
import type { Point } from './lay'
import { at, type useLater } from './parts'
import { sound } from './sounds'
import type { Words } from './words'

/** `pieces`: which of them still lie there, once it is all cut. */
export interface Lying { food: Food; parts: number; cuts: number[]; pieces: number[] | null }
/** So long one sees it fall apart. */
const APART = 380
/** A knife that goes over this part of its height cuts, and sideways counts for less. */
const THROUGH = .5, SIDEWAYS = .35
/** A click so soon after a finger went up belongs to it. */
const SOON = 500, MOVES = 7

/** What lies on the board. `nudge` goes up when something has to be done with it first. */
export function useBoard(round: Cooking, later: ReturnType<typeof useLater>) {
  const [on, setOn] = useState<Lying | null>(null), [nudge, setNudge] = useState(0), now = useRef<Lying | null>(null), show = (next: Lying | null) => { now.current = next; setOn(next) }
  return {
    on, nudge, clear: () => show(null), wait: () => setNudge(n => n + 1),
    lay: (food: Food, missing: number) => show({ food, parts: partsFor(round, missing), cuts: [], pieces: null }),
    /** `x`: where the knife went, from the beginning (0) to the end (1). */
    cut: (x: number) => {
      const was = now.current, line = was && cutAt(was.parts, was.cuts, x); if (!was || !line) return
      const next = { ...was, cuts: [...was.cuts, line] }; show(next); sound('chop')
      if (next.cuts.length === was.parts - 1) later.after(APART, () => { if (now.current === next) show({ ...next, pieces: Array.from({ length: next.parts }, (_, i) => i) }) })
    },
    /** One piece went to the dish. */
    take: (piece: number) => { const was = now.current, left = was?.pieces?.filter(p => p !== piece); if (was && left) show(left.length ? { ...was, pieces: left } : null) },
  }
}
export type OnBoard = ReturnType<typeof useBoard>

/** From where to where the lines go, and the middle of the board. */
export const linesOn = ({ board, whole }: Kitchen, { food, parts }: Lying) => {
  const { from, to } = LIES[food] ?? { from: 0, to: 100 }, x = board.x + board.w / 2 - whole / 2, y = board.y + board.h / 2
  return { mid: { x: board.x + board.w / 2, y }, xs: Array.from({ length: parts - 1 }, (_, i) => x + (from + (to - from) * (i + 1) / parts) / 100 * whole) }
}
/** Where the hand shows to cut. */
export const nextCut = (k: Kitchen, on: Lying): [Point, Point] => { const { xs, mid } = linesOn(k, on), x = xs[cutAt(on.parts, on.cuts, 0) - 1] ?? mid.x; return [{ x, y: mid.y - k.whole * .42 }, { x, y: mid.y + k.whole * .42 }] }

function Cutting({ k, on, w, cut, onStill }: { k: Kitchen; on: Lying; w: Words; cut: OnBoard['cut']; onStill: (() => void) | undefined }) {
  const { board, whole } = k, { from, to, turn } = LIES[on.food] ?? { from: 0, to: 100, turn: 0 }, [held, setHeld] = useState(false), [chop, setChop] = useState({ x: 0, n: 0 }), knife = useRef<HTMLSpanElement>(null)
  const hold = useRef<{ id: number; x: number; y: number; far: number; /** Which way it went when it cut: only the way back cuts again. */ way: number; moved: boolean; /** This stroke did cut. */ did: boolean; to: Point } | null>(null), up = useRef(-SOON), left = board.w / 2 - whole / 2, top = board.h / 2 - whole / 2, { xs } = linesOn(k, on), gap = whole * .09
  const place = (e: MouseEvent) => { const b = (e.currentTarget as HTMLElement).closest('.g-field')?.getBoundingClientRect(); return { x: e.clientX - (b?.left ?? 0) - board.x, y: e.clientY - (b?.top ?? 0) - board.y } }
  const along = (x: number) => ((x - left) / whole * 100 - from) / (to - from), follow = () => { const h = hold.current; if (knife.current && h) knife.current.style.translate = `${h.to.x}px ${h.to.y}px` }
  const tap = (x: number) => { const line = cutAt(on.parts, on.cuts, x); if (line) setChop({ x: xs[line - 1]! - board.x, n: chop.n + 1 }); cut(x) }
  const strips = groups(on.parts, on.cuts)
  return <>
    {strips.map(([a, b], i) => <span key={a} class="g-strip" aria-hidden="true" style={{ left: `${board.x + left}px`, top: `${board.y + top}px`, width: `${whole}px`, height: `${whole}px`, clipPath: `inset(-5% ${b === on.parts ? -5 : 100 - (from + (to - from) * b / on.parts)}% -5% ${a ? from + (to - from) * a / on.parts : -5}%)`, translate: `${(i - (strips.length - 1) / 2) * gap}px 0` }}><i style={{ rotate: `${turn}deg` }}><Whole name={on.food} /></i></span>)}
    {xs.map((x, i) => !on.cuts.includes(i + 1) && <i key={i} class="g-line" aria-hidden="true" style={{ left: `${x + (strips.findIndex(([a, b]) => a <= i && b > i + 1) - (strips.length - 1) / 2) * gap}px`, top: `${board.y + top - whole * .02}px`, height: `${whole * 1.04}px` }} />)}
    <button type="button" class="g-cut" aria-label={`${w.cooking.cut}: ${w.food[on.food]}`} style={{ left: `${board.x}px`, top: `${board.y}px`, width: `${board.w}px`, height: `${board.h}px` }}
      onPointerDown={e => { if (e.button || hold.current) return; const p = place(e); hold.current = { id: e.pointerId, ...p, far: 0, way: 0, moved: false, did: false, to: p }; e.currentTarget.setPointerCapture?.(e.pointerId); setHeld(true) }}
      onPointerMove={e => {
        const h = hold.current; if (h?.id !== e.pointerId) return
        const p = place(e), dx = p.x - h.x, dy = p.y - h.y; if (Math.hypot(p.x - h.to.x, p.y - h.to.y) + h.far > MOVES) h.moved = true
        h.x = p.x; h.y = p.y; h.to = p; follow()
        if (h.way) { if (Math.sign(dy) !== -h.way) return; h.way = 0 }
        if (p.x < left - whole * .12 || p.x > left + whole * 1.12 || p.y < top - whole * .2 || p.y > top + whole * 1.2) return
        h.far += Math.hypot(dx * SIDEWAYS, dy); if (h.far > whole * THROUGH) { h.far = 0; h.way = Math.sign(dy) || 1; h.did = true; cut(along(p.x)) }
      }}
      onPointerUp={e => { const h = hold.current; if (h?.id !== e.pointerId) return; hold.current = null; setHeld(false); up.current = performance.now(); if (!h.moved && onStill) onStill(); else if (!h.moved || !h.did && h.far) tap(along(h.to.x)) }}
      onPointerCancel={() => { hold.current = null; setHeld(false) }}
      onClick={e => { if (performance.now() - up.current > SOON) tap(e.detail ? along(place(e).x) : 0) }} />
    {held ? <span ref={el => { knife.current = el; follow() }} class="g-knife" data-held aria-hidden="true" style={{ left: `${board.x}px`, top: `${board.y}px`, height: `${whole * .95}px` }}><Knife /></span>
      : <span class="g-knife" aria-hidden="true" style={{ left: `${board.x + board.w - Math.min(left * .55, whole * .22)}px`, top: `${board.y + board.h / 2}px`, height: `${whole * .95}px` }}><Knife /></span>}
    {chop.n > 0 && <span key={chop.n} class="g-knife g-chop" aria-hidden="true" style={{ left: `${board.x + chop.x}px`, top: `${board.y + board.h / 2}px`, height: `${whole * .95}px` }}><Knife /></span>}
  </>
}

/** `children`: the pieces, once it is all cut. `onStill`: a tap does not cut, only the knife that goes through it. */
export function Board({ k, b: { on, nudge, cut }, w, onStill, children }: { k: Kitchen; b: OnBoard; w: Words; onStill?: () => void; children: ComponentChildren }) {
  const { x, y, w: wide, h: high } = k.board
  return <>
    <span class="g-board" aria-hidden="true" style={{ left: `${x}px`, top: `${y}px`, width: `${wide}px`, height: `${high}px`, borderRadius: `${high * .14}px` }}><i /></span>
    {on && <div key={nudge} class="g-lying" data-nudge={nudge || undefined}>{on.pieces ? children : <Cutting key={on.food} k={k} on={on} w={w} cut={cut} onStill={onStill} />}</div>}
  </>
}
/** Where this piece lies. */
export const pieceAt = (k: Kitchen, on: Lying, i: number) => { const lies = k.bits(on.parts), size = Math.min(lies.size * .92, k.whole * .62); return { ...at(lies.at(i), size), size, mid: lies.at(i) } }
