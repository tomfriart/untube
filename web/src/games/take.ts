/** Taking something along of which there is enough: a copy goes with the finger, the thing itself stays where it is. A tap counts too. */
import { useRef, useState } from 'preact/hooks'
import type { Point } from './lay'

/** Less is a finger that does not hold still. */
const MOVES = 7
/** A click so soon after a finger went up belongs to it, and was counted already: browsers leave some of those clicks out. */
const SOON = 500
interface Setup<T> { onTap: (what: T) => void; /** Where it was let go, in the place of the game. */ onDrop: (what: T, at: Point) => void; onTake?: (what: T) => void; /** Instead of `onTap` for a finger that taps: then only taking it along helps. Keys still do it. */ onStill?: ((what: T) => void) | undefined }
export function useTake<T>({ onTap, onDrop, onTake, onStill = onTap }: Setup<T>) {
  const [held, setHeld] = useState<{ what: T; at: Point } | null>(null), hold = useRef<{ pointer: number; x: number; y: number; left: number; top: number; at: Point | null; to: Point } | null>(null), up = useRef<{ el: EventTarget | null; at: number }>({ el: null, at: 0 }), copy = useRef<HTMLElement | null>(null)
  const show = () => { const h = hold.current; if (copy.current && h?.at) copy.current.style.translate = `${h.to.x - h.at.x}px ${h.to.y - h.at.y}px` }
  const from = (what: T) => ({
    'data-one': 'take',
    onPointerDown: (e: PointerEvent) => { if (e.button || (hold.current && hold.current.pointer !== e.pointerId)) return; const { left, top } = ((e.currentTarget as HTMLElement).closest('.g-field') ?? document.body).getBoundingClientRect(); hold.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, left, top, at: null, to: { x: 0, y: 0 } } },
    onPointerMove: (e: PointerEvent) => {
      const h = hold.current; if (h?.pointer !== e.pointerId) return
      h.to = { x: e.clientX - h.left, y: e.clientY - h.top }
      if (!h.at && Math.hypot(e.clientX - h.x, e.clientY - h.y) > MOVES) { h.at = h.to; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); onTake?.(what); setHeld({ what, at: h.at }) }
      show()
    },
    onPointerUp: (e: PointerEvent) => { const h = hold.current; if (h?.pointer !== e.pointerId) return; hold.current = null; up.current = { el: e.currentTarget, at: performance.now() }; setHeld(null); if (h.at) onDrop(what, { x: e.clientX - h.left, y: e.clientY - h.top }); else onStill(what) },
    onPointerCancel: (e: PointerEvent) => { const h = hold.current; if (h?.pointer !== e.pointerId) return; hold.current = null; setHeld(null); if (h?.at) onDrop(what, { x: -1e4, y: -1e4 }) },
    onClick: (e: MouseEvent) => { if (up.current.el !== e.currentTarget || performance.now() - up.current.at > SOON) onTap(what) },
  })
  return { held, from, /** For the copy. */ copy: (el: HTMLElement | null) => { copy.current = el; show() } }
}
