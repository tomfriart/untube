/** Heaps of sand over something: it goes away where a finger brushes over it, wherever on the field that finger came down. */
import { useEffect, useMemo, useRef } from 'preact/hooks'
import { Brush } from './Dinos'
import { near, type Point } from './lay'
import { useNow } from './scene'
import { works } from './sounds'

/** The last bit blows away by itself: nobody has to look for one grain. */
const REST = .14
export interface Heap { id: string; at: Point; wide: number; high: number }
/** From one point to the next, on the field; `fresh` when the finger just came down. */
type Rub = (q: Point, from: Point, fresh: boolean) => void
interface Sandy { /** So often one goes over it. */ times: number; label: string; onGone: (id: string) => void }

export function Sands({ heaps, ...how }: Sandy & { heaps: readonly Heap[] }) {
  const rubs = useRef(new Map<string, Rub>()), brush = useRef<HTMLSpanElement>(null), fingered = useRef(false)
  useEffect(() => {
    const tool = brush.current!, field = tool.parentElement!; let was: Point | null = null, finger = -1
    const where = (e: PointerEvent): Point => { const r = field.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    const go = (q: Point, from: Point, fresh: boolean) => { tool.style.transform = `translate(${q.x}px, ${q.y}px)`; for (const rub of [...rubs.current.values()]) rub(q, from, fresh) }
    const down = (e: PointerEvent) => { fingered.current = true; if (e.button || was || (e.target as Element).closest('.g-carry')) return; was = where(e); finger = e.pointerId; tool.dataset.on = ''; go(was, was, true) }
    const move = (e: PointerEvent) => { if (!was || e.pointerId !== finger) return; const q = where(e); go(q, was, false); was = q }
    const up = (e: PointerEvent) => { if (e.pointerId !== finger) return; was = null; delete tool.dataset.on }
    field.dataset.one = ''; field.addEventListener('pointerdown', down); field.addEventListener('pointermove', move); field.addEventListener('pointerup', up); field.addEventListener('pointercancel', up)
    return () => { delete field.dataset.one; field.removeEventListener('pointerdown', down); field.removeEventListener('pointermove', move); field.removeEventListener('pointerup', up); field.removeEventListener('pointercancel', up) }
  }, [])
  return <>{heaps.map(h => <Patch key={h.id} {...h} {...how} rubs={rubs.current} fingered={fingered} />)}<span class="dino-brush" ref={brush}><Brush /></span></>
}

function Patch({ id, at, wide, high, times, label, onGone, rubs, fingered }: Heap & Sandy & { rubs: Map<string, Rub>; fingered: { current: boolean } }) {
  const { cols, lump, grains } = useMemo(() => {
    const cols = Math.max(4, Math.min(8, Math.round(wide / 34))), rows = Math.max(3, Math.min(7, Math.round(high / 32))), w = wide / (cols + .7), h = high / (rows + .5)
    return { cols, lump: Math.max(w, h) * 1.55, grains: Array.from({ length: cols * rows }, (_, i) => {
      // A heap: its corners are round, and no two rows lie straight above each other.
      const a = i % cols, b = Math.floor(i / cols), u = (a + .5) / cols * 2 - 1, v = (b + .5) / rows * 2 - 1, round = 1 - .16 * u * u * v * v
      return { x: wide / 2 + (u * round * cols / 2 + ((i * 7) % 5 - 2) * .07 + (b % 2 ? .16 : -.16)) * w, y: high / 2 + (v * round * rows / 2 + ((i * 11) % 5 - 2) * .06) * h }
    }) }
  }, [])
  const [left, leftNow, setLeft] = useNow<readonly number[]>(() => grains.map(() => times), `sand.${id}`, was => was.length === grains.length), under = useRef(new Set<number>()), gone = useRef(false)
  /** What it comes over gets one time less: only by going over it again it goes further. All that lies between two points counts: a quick finger jumps. */
  const rub = (q: Point, from: Point, wideness: number) => {
    if (gone.current) return
    const steps = Math.max(1, Math.ceil(near(from, q) / (lump * .4))), over = new Set<number>(), now = new Set<number>()
    for (let s = 1; s <= steps; s++) grains.forEach((g, i) => { if (near(g, { x: from.x + (q.x - from.x) * s / steps, y: from.y + (q.y - from.y) * s / steps }) < lump * wideness) { over.add(i); if (s === steps) now.add(i) } })
    const fresh = [...over].filter(i => !under.current.has(i) && leftNow.current[i]! > 0); under.current = now
    if (!fresh.length) return
    works('towel'); const next = leftNow.current.map((n, i) => fresh.includes(i) ? n - 1 : n), rest = next.reduce((a, b) => a + b, 0)
    if (rest <= grains.length * times * REST) { gone.current = true; setLeft(next.map(() => 0)); onGone(id); return }
    setLeft(next)
  }
  const latest = useRef(rub); latest.current = rub
  useEffect(() => {
    const own = (p: Point): Point => ({ x: p.x - at.x + wide / 2, y: p.y - at.y + high / 2 })
    rubs.set(id, (q, from, fresh) => { if (fresh) under.current.clear(); latest.current(own(q), own(from), .66) }); return () => { rubs.delete(id) }
  }, [at.x, at.y])
  /** From the keys: a good part of it at once. */
  const click = () => { if (fingered.current) { fingered.current = false; return } const i = leftNow.current.findIndex(n => n > 0); under.current.clear(); if (i >= 0) rub(grains[i]!, grains[i]!, 1.35) }
  return (
    <button type="button" class="dino-sand" aria-label={label} style={{ left: `${at.x - wide / 2}px`, top: `${at.y - high / 2}px`, width: `${wide}px`, height: `${high}px` }} onClick={click}>
      {grains.map((g, i) => left[i]! > 0 && <i key={i} class="dino-grain" data-thin={left[i]! < times ? '' : undefined} data-tone={(i * 5 + Math.floor(i / cols)) % 3} style={{ left: `${g.x - lump / 2}px`, top: `${g.y - lump * .42}px`, width: `${lump}px`, height: `${lump * .84}px` }} />)}
    </button>
  )
}
