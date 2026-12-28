/** What the games in a scene share: a finger that carries or pulls, friends, grass, and what goes on by itself. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Figure, type Mood } from '../kids/Figure'
import { nth, type Look } from '../kids/looks'
import type { Point } from './lay'

/** Less is a finger that does not hold still. */
const MOVES = 7
/** A click so soon after a finger went up belongs to it, and was counted already. */
const SOON = 500

/** Follows a finger from where it goes down, in the place of the game. */
export function hold(e: PointerEvent, { move, up }: { move?: (at: Point, by: Point) => void; up?: (at: Point, moved: boolean) => void }) {
  if (e.button) return
  const r = ((e.currentTarget as HTMLElement).closest('.g-field') ?? document.body).getBoundingClientRect(), id = e.pointerId, x = e.clientX, y = e.clientY
  let moved = false
  const at = (q: PointerEvent) => ({ x: q.clientX - r.left, y: q.clientY - r.top })
  const on = (q: PointerEvent) => { if (q.pointerId !== id) return; if (Math.hypot(q.clientX - x, q.clientY - y) > MOVES) moved = true; if (moved) move?.(at(q), { x: q.clientX - x, y: q.clientY - y }) }
  const off = (q: PointerEvent) => { if (q.pointerId !== id) return; window.removeEventListener('pointermove', on); window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off); up?.(q.type === 'pointercancel' ? { x: -1e4, y: -1e4 } : at(q), moved || q.type === 'pointercancel') }
  window.addEventListener('pointermove', on); window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off)
}
/** A finger counts when it goes up; the click after it is the same tap, and one without a finger comes from the keys. */
export function useClicks() {
  const last = useRef<{ el: EventTarget | null; at: number }>({ el: null, at: 0 })
  return useRef({ mark: (el: EventTarget | null) => { last.current = { el, at: performance.now() } }, free: (el: EventTarget | null) => last.current.el !== el || performance.now() - last.current.at > SOON }).current
}

interface Carried { at: Point; size: number; high?: number | undefined; label: string; onDrop: (at: Point) => void; onTap: () => void; /** Instead of `onTap` for a finger that taps: then only carrying it helps. Keys still do it. */ onStill?: () => void; /** While it is carried: where it is; null when it is let go. */ onMove?: (at: Point | null) => void; off?: boolean | undefined; kind?: string; scale?: number; pressed?: boolean | undefined; /** What it is, for who has to find it. */ name?: string; /** Only here it can be seen and touched. */ clip?: string | undefined; children: ComponentChildren }
/** Something that a finger carries, and that also does something for a tap. It glides back unless it was taken. */
export function Carry({ at: p, size, high = size, label, onDrop, onTap, onStill = onTap, onMove, off, kind = '', scale = 1, pressed, name, clip, children }: Carried) {
  const el = useRef<HTMLButtonElement>(null), clicks = useClicks()
  const down = (e: PointerEvent) => {
    const b = el.current!
    if (off) return
    hold(e, { move: (q, by) => { b.dataset.held = ''; b.style.translate = `${by.x}px ${by.y}px`; onMove?.(q) }, up: (q, moved) => { delete b.dataset.held; b.style.translate = ''; onMove?.(null); clicks.mark(b); if (moved) onDrop(q); else onStill() } })
  }
  return <button ref={el} type="button" class={`act-carry ${kind}`} data-name={name} aria-label={label} aria-pressed={pressed} disabled={off} onPointerDown={down} onClick={e => { if (clicks.free(e.currentTarget)) onTap() }} style={{ left: `${p.x - size / 2}px`, top: `${p.y - high / 2}px`, width: `${size}px`, height: `${high}px`, '--scale': scale, ...(clip && { clipPath: clip }) }}>{children}</button>
}

/** Something that stays where it is under a finger. A finger that slips a little is a tap as well, one that goes elsewhere is not. */
export function Tap({ at: p, size, high = size, label, onTap, off, kind = '', children }: Pick<Carried, 'at' | 'size' | 'high' | 'label' | 'onTap' | 'off' | 'kind' | 'children'>) {
  const el = useRef<HTMLButtonElement>(null), clicks = useClicks()
  const down = (e: PointerEvent) => { if (!off) hold(e, { up: q => { clicks.mark(el.current); if (Math.abs(q.x - p.x) < size * .6 && Math.abs(q.y - p.y) < high * .7) onTap() } }) }
  return <button ref={el} type="button" class={`act-tap ${kind}`} aria-label={label} disabled={off} onPointerDown={down} onClick={e => { if (clicks.free(e.currentTarget)) onTap() }} style={{ left: `${p.x - size / 2}px`, top: `${p.y - high / 2}px`, width: `${size}px`, height: `${high}px` }}>{children}</button>
}

export const Friend = ({ n = 0, look = nth(n), size, glad, mood, children }: { n?: number; look?: Look; size: number; glad?: boolean | undefined; mood?: Mood; children?: ComponentChildren }) => <span class="act-friend" style={{ '--figure': `${size}px` }}><Figure look={look} glad={!!glad} {...(mood && { mood })} on={children} /></span>

/** Again and again, as long as it is on. */
export function useEvery(ms: number, f: () => void, on = true) { const now = useRef(f); now.current = f; useEffect(() => { if (!on) return undefined; const i = setInterval(() => now.current(), ms); return () => clearInterval(i) }, [ms, on]) }
/** Picture after picture, with the seconds since the last; a long wait counts as a short one. */
export function useFrames(f: (seconds: number) => void, on: boolean) {
  const now = useRef(f); now.current = f
  useEffect(() => { if (!on) return undefined; let id = 0, was = 0; const go = (t: number) => { now.current(was ? Math.min(.05, (t - was) / 1000) : 0); was = t; id = requestAnimationFrame(go) }; id = requestAnimationFrame(go); return () => cancelAnimationFrame(id) }, [on])
}
/** A state that what happens later can read as it is by then. */
export function useNow<S>(first: S | (() => S)): [S, { current: S }, (next: S) => void] { const [s, set] = useState(first), ref = useRef(s); return [s, ref, next => { ref.current = next; set(() => next) }] }

/** Grass from here down, so that whatever stands on it stands on something. */
export const Meadow = ({ from, colours = ['#33bd74', '#5dd88b'] }: { from: number; colours?: readonly [string, string] }) => { const y = from * 700; return <svg class="act-land" viewBox="0 0 1180 700" preserveAspectRatio="none" aria-hidden="true"><path d={`M0 ${y + 14}Q300 ${y - 46} 600 ${y + 6}T1180 ${y}V700H0z`} fill={colours[0]} /><path d={`M0 ${y + 70}Q380 ${y + 14} 740 ${y + 60}T1180 ${y + 50}V700H0z`} fill={colours[1]} /></svg> }
export const Sun = ({ size, left }: { size: number; /** On the other side, where nothing lies that a child has to find. */ left?: boolean }) => <i class="act-sun" aria-hidden="true" style={{ '--s': `${size}px`, ...(left && { '--left': '2.500%', '--right': 'auto' }) }} />
