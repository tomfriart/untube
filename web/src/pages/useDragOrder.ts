import { useRef } from 'preact/hooks'

/** Dragging rows with mouse, pen or finger. The rows make room while one is dragged. */
export function useDragOrder(count: number, move: (from: number, to: number) => void) {
  const host = useRef<HTMLOListElement>(null)
  const grip = (e: PointerEvent, from: number) => {
    if (e.button || !host.current || count < 2) return
    e.preventDefault()
    const rows = [...host.current.children] as HTMLElement[], row = rows[from]!, boxes = rows.map(r => r.getBoundingClientRect()), step = boxes[from]!.height + 3
    const handle = e.currentTarget as HTMLElement, page = host.current.closest('.page')
    const scrolled = () => page?.scrollTop ?? 0, start = scrolled()
    let to = from, y = e.clientY, frame = 0
    try { handle.setPointerCapture(e.pointerId) } catch { /* works without, just less far */ }
    row.classList.add('dragged')
    const place = () => {
      const by = y - e.clientY + scrolled() - start, middle = boxes[from]!.top + boxes[from]!.height / 2 + by
      to = boxes.reduce((n, b, i) => i !== from && (i < from ? middle < b.top + b.height / 2 : middle > b.top + b.height / 2) ? n + (i < from ? -1 : 1) : n, from)
      rows.forEach((r, i) => { r.style.transform = i === from ? `translateY(${by}px)` : i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : '' })
    }
    // Near an edge the page moves along.
    const follow = () => { const edge = y < 90 ? -10 : y > innerHeight - 130 ? 10 : 0; if (edge) { if (page) page.scrollTop += edge; place() } frame = requestAnimationFrame(follow) }
    const drag = (m: PointerEvent) => { y = m.clientY; place() }
    const stop = (done: boolean) => {
      cancelAnimationFrame(frame)
      handle.removeEventListener('pointermove', drag); handle.removeEventListener('pointerup', drop); handle.removeEventListener('pointercancel', cancel); removeEventListener('keydown', escape, true)
      row.classList.remove('dragged')
      rows.forEach(r => { r.style.transform = '' })
      if (done && to !== from) move(from, to)
    }
    const drop = () => stop(true), cancel = () => stop(false), escape = (k: KeyboardEvent) => { if (k.key === 'Escape') { k.stopPropagation(); cancel() } }
    handle.addEventListener('pointermove', drag); handle.addEventListener('pointerup', drop); handle.addEventListener('pointercancel', cancel); addEventListener('keydown', escape, true)
    frame = requestAnimationFrame(follow)
  }
  return { host, grip }
}
