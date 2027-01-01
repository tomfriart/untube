/** Putting things where they belong: with a finger, or by tapping what goes and then where, or with the keys. */
import { useEffect, useRef, useState } from 'preact/hooks'
import { useNow } from './keep'
import { near, type Point } from './lay'

/** Less is a finger that does not hold still. */
const MOVES = 7
export interface Goal { id: string; at: Point; /** So near is on it. */ reach: number }
interface Setup { goals: Goal[]; fits: (thing: string, goal: string) => boolean; /** Whether something can go there already, with these places taken. */ open?: (goal: string, taken: string[]) => boolean; /** Of all things. */ count: number; /** More than one goes in. */ many?: boolean; /** What a tap does before it picks something up; true when that was all. */ tap?: (id: string) => boolean; onGood: (thing: string, goal: string) => void; onMiss: (thing: string, goal: string) => void; onDone: () => void }

export function useBoard({ goals, fits, open, count, many, tap, onGood, onMiss, onDone }: Setup) {
  const [placed, now, setPlaced] = useNow<Readonly<Record<string, string>>>({}, 'placed'), [picked, setPicked] = useState(''), [wrong, setWrong] = useState(''), hold = useRef<{ id: string; pointer: number; x: number; y: number; at: Point; moves: boolean; el: HTMLElement } | null>(null), dragged = useRef(false)
  useEffect(() => { if (!wrong) return undefined; const t = setTimeout(() => setWrong(''), 500); return () => clearTimeout(t) }, [wrong])
  const free = (goal: string) => { const taken = Object.values(now.current); return (many || !taken.includes(goal)) && (!open || open(goal, taken)) }
  const put = (id: string, goal: string) => {
    setPicked('')
    if (now.current[id] || !free(goal)) return
    if (!fits(id, goal)) { setWrong(id); onMiss(id, goal); return }
    setPlaced({ ...now.current, [id]: goal }); onGood(id, goal)
    if (Object.keys(now.current).length === count) onDone()
  }
  /** On this place, or on one beside it that is right: a finger is not exact. */
  const drop = (id: string, at: Point) => { const there = goals.filter(g => free(g.id) && near(g.at, at) < g.reach).sort((a, b) => near(a.at, at) - near(b.at, at)), goal = there.find(g => fits(id, g.id)) ?? there[0]; if (goal) put(id, goal.id) }
  const let_go = () => { const h = hold.current; hold.current = null; if (h) { h.el.style.translate = ''; delete h.el.dataset.held } return h }
  /** For what is carried. `at` is its middle. */
  const thing = (id: string, at: Point) => ({
    'data-one': 'board', 'aria-pressed': picked === id, 'data-placed': placed[id] ? '' : undefined, 'data-wrong': wrong === id ? '' : undefined, disabled: !!placed[id],
    onPointerDown: (e: PointerEvent) => { if (e.button || now.current[id] || hold.current) return; dragged.current = false; hold.current = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, at, moves: false, el: e.currentTarget as HTMLElement } },
    onPointerMove: (e: PointerEvent) => {
      const h = hold.current, dx = e.clientX - (h?.x ?? 0), dy = e.clientY - (h?.y ?? 0)
      if (h?.pointer !== e.pointerId) return
      if (!h.moves && Math.hypot(dx, dy) > MOVES) { h.moves = dragged.current = true; h.el.dataset.held = ''; h.el.setPointerCapture?.(e.pointerId); setPicked('') }
      if (h.moves) h.el.style.translate = `${dx}px ${dy}px`
    },
    onPointerUp: (e: PointerEvent) => { if (hold.current?.pointer !== e.pointerId) return; const h = let_go()!; if (h.moves) drop(id, { x: h.at.x + e.clientX - h.x, y: h.at.y + e.clientY - h.y }) },
    onPointerCancel: (e: PointerEvent) => { if (hold.current?.pointer === e.pointerId) let_go() },
    onClick: () => { if (dragged.current) { dragged.current = false; return } if (tap?.(id)) return; setPicked(picked === id ? '' : id) },
  })
  /** For where it goes. */
  const goal = (id: string) => ({ disabled: !picked || !free(id), onClick: () => { if (picked) put(picked, id) } })
  return { placed, picked, thing, goal }
}
