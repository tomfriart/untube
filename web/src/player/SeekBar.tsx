import { useSignal, type Signal } from '@preact/signals'
import { useRef } from 'preact/hooks'
import { memo } from '../lib/memo'
import { chapterAt, clock, spoken, SPONSORS } from './logic'
import type { Playback, Storyboard } from './playback'
import { msg } from '../lib/words'

/** How often dragging moves the picture along. Converted video only follows on
    release: there every jump starts a new conversion on the server. Nor while others watch along: they would jump with every bit of it. */
const LIVE_EVERY = 250
const share = (t: number, from: number, to: number) => to > from ? Math.min(1, Math.max(0, (t - from) / (to - from))) : 0

/** One chapter of the line. Only the one being played is drawn again. */
const Part = memo(function Part({ left, width, played, loaded }: { left: number; width: number; played: number; loaded: number }) {
  return <i class="part" style={{ left: `${left}%`, width: `calc(${width}% - 3px)` }}><i class="loaded" style={{ width: `${loaded}%` }} /><i class="played" style={{ width: `${played}%` }} /></i>
})

function Tip({ p, t, pct }: { p: Playback; t: number; pct: number }) {
  const board = p.storyboard.value, chapter = p.chapters.value[chapterAt(p.chapters.value, t)]
  return <div class="tip" style={{ left: `clamp(${board ? 86 : 30}px, ${pct}%, calc(100% - ${board ? 86 : 30}px))` }}>{board && <Frame board={board} t={t} />}<b>{clock(t)}</b>{chapter && <span class="t1">{chapter.label}</span>}</div>
}
function Frame({ board: b, t }: { board: Storyboard; t: number }) {
  const n = Math.max(0, Math.min(b.count - 1, Math.floor(t / b.interval)))
  return <i class="frame" style={{ width: `${b.tile_w}px`, height: `${b.tile_h}px`, backgroundImage: `url(${b.url})`, backgroundSize: b.rows && `${b.cols * b.tile_w}px ${b.rows * b.tile_h}px`, backgroundPosition: `-${n % b.cols * b.tile_w}px -${Math.floor(n / b.cols) * b.tile_h}px` }} />
}

export function SeekBar({ p, scrub, onUse }: { p: Playback; /** Where the viewer is dragging to, or null. */ scrub: Signal<number | null>; onUse: () => void }) {
  const bar = useRef<HTMLDivElement>(null), hover = useSignal<number | null>(null), lastLive = useRef(0)
  const end = p.duration.value, t = scrub.value ?? p.time.value, loaded = p.buffered.value, chapters = p.chapters.value, pct = share(t, 0, end) * 100
  const starts = chapters.length ? [...new Set([0, ...chapters.map(c => c.time)])] : [0], now = chapters[chapterAt(chapters, t)]
  const tip = scrub.value ?? hover.value

  const timeAt = (x: number) => { const r = bar.current!.getBoundingClientRect(); return r.width ? share(x, r.left, r.right) * end : 0 }
  const down = (e: PointerEvent) => {
    if (e.button || !end) return
    e.preventDefault()
    bar.current!.focus({ preventScroll: true })
    try { bar.current!.setPointerCapture(e.pointerId) } catch { /* follows as long as the pointer is on it */ }
    lastLive.current = 0
    scrub.value = timeAt(e.clientX)
    onUse()
  }
  const move = (e: PointerEvent) => {
    if (scrub.peek() === null) { if (e.pointerType === 'mouse' && end) hover.value = timeAt(e.clientX); return }
    scrub.value = timeAt(e.clientX)
    if (!p.tied && p.quality.peek() === 'original' && performance.now() - lastLive.current >= LIVE_EVERY) { lastLive.current = performance.now(); if (p.el) p.el.currentTime = scrub.peek()! }
  }
  const up = (e: PointerEvent) => { const to = scrub.peek(); if (to === null) return; scrub.value = null; if (e.type !== 'pointercancel') p.seek(to); hover.value = null; onUse() }
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowLeft: t - 5, ArrowDown: t - 5, ArrowRight: t + 5, ArrowUp: t + 5, PageDown: t - end / 10, PageUp: t + end / 10, Home: 0, End: end }[e.key]
    if (to === undefined || e.shiftKey || !end) return
    e.preventDefault()
    p.seek(to)
    onUse()
  }
  return (
    <div class={`seek ${scrub.value === null ? '' : 'held'}`} ref={bar} role="slider" tabIndex={0} aria-label={msg`Position`} aria-valuemin={0} aria-valuemax={Math.round(end)} aria-valuenow={Math.round(t)}
      aria-valuetext={msg`${spoken(t)} of ${spoken(end)}${now ? `, ${now.label}` : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { hover.value = null }} onKeyDown={keys}>
      {starts.map((s, i) => { const to = starts[i + 1] ?? end; return <Part key={s} left={share(s, 0, end) * 100} width={end ? (to - s) / end * 100 : 100} played={share(t, s, to) * 100} loaded={share(loaded, s, to) * 100} /> })}
      {p.sponsor.on.value && end > 0 && p.sponsor.segments.value.map(({ category, segment: [from, to] }) => (
        <i key={`${category}${from}`} class={`mark-ad ${p.sponsor.kinds.value.includes(category) ? '' : 'kept'}`} style={{ left: `${share(from, 0, end) * 100}%`, width: `${Math.max(0.5, share(to, 0, end) * 100 - share(from, 0, end) * 100)}%`, background: SPONSORS[category]?.[1] ?? '#fff' }} />
      ))}
      <i class="head-at" style={{ left: `${pct}%` }} />
      {tip !== null && end > 0 && <Tip p={p} t={tip} pct={share(tip, 0, end) * 100} />}
    </div>
  )
}
