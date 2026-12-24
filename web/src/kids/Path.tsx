import type { ComponentChildren } from 'preact'
import { useRef, useState } from 'preact/hooks'
import type { Reel } from './reel'
import { words } from './state'

const STEP = 10, WAVES = 3.5, POINTS = 84
/** How high the path lies at a place, -1 to 1. */
const wave = (at: number) => Math.sin(at * WAVES * 2 * Math.PI)
const LINE = Array.from({ length: POINTS + 1 }, (_, i) => `${i ? 'L' : 'M'}${(i / POINTS * 1000).toFixed(1)} ${(20 + 9 * wave(i / POINTS)).toFixed(1)}`).join('')

/** The way to the flag. Who watches walks along it with the video, and can be put somewhere else. */
export function Path({ reel, children }: { reel: Reel; children: ComponentChildren }) {
  const [held, hold] = useState<number | null>(null), el = useRef<HTMLDivElement>(null), w = words.value
  const length = reel.length.value, time = held === null ? reel.time.value : held * length, at = length > 0 ? Math.min(1, time / length) : 0
  const place = (e: PointerEvent) => { const { left, width } = el.current!.getBoundingClientRect(); return width ? Math.max(0, Math.min(1, (e.clientX - left) / width)) : 0 }
  const line = <svg viewBox="0 0 1000 40" preserveAspectRatio="none"><path d={LINE} vector-effect="non-scaling-stroke" /></svg>
  const minutes = (s: number) => Math.round(s / 60)
  return (
    <div class="path" ref={el} role="slider" tabIndex={0} aria-label={w.far} aria-valuemin={0} aria-valuemax={Math.round(length)} aria-valuenow={Math.round(time)} aria-valuetext={w.place(minutes(time), minutes(length))} style={{ '--at': at }}
      onPointerDown={e => { if (e.button !== 0 || !length) return; el.current!.setPointerCapture?.(e.pointerId); hold(place(e)) }}
      onPointerMove={e => { if (held !== null) hold(place(e)) }}
      onPointerUp={e => { if (held !== null) { reel.seek(place(e) * length); hold(null) } }}
      onPointerCancel={() => hold(null)}
      onKeyDown={e => { const by = { ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP }[e.key]; if (by) { e.preventDefault(); reel.seek(reel.time.peek() + by) } }}>
      <span class="way" aria-hidden="true">{line}</span><span class="way walked" aria-hidden="true">{line}</span>
      <svg class="flag" viewBox="0 0 52 88" aria-hidden="true"><path d="M4 4v80" stroke="#7a4a1c" stroke-width="7" stroke-linecap="round" /><path d="M4 2h48L38 17l14 15H4z" fill="#ff5fae" /></svg>
      <span class={`walker ${held !== null ? 'up' : ''}`} style={{ '--y': `${9 * wave(at)}px` }}>{children}</span>
    </div>
  )
}
