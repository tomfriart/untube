import type { RefObject } from 'preact'
import { useLayoutEffect, useState } from 'preact/hooks'
import { IconButton } from '../ui/Button'
import { msg } from '../lib/words'
import './continue.css'

/** Two arrows for a row that is wider than its place: a plain mouse cannot scroll sideways. `n`: how many are in it. */
export function Sideways({ row, n }: { row: RefObject<HTMLElement | null>; n: number }) {
  const [more, setMore] = useState({ left: false, right: false })
  useLayoutEffect(() => {
    const e = row.current
    if (!e) return undefined
    const look = () => {
      const left = e.scrollLeft > 1, right = e.scrollLeft < e.scrollWidth - e.clientWidth - 1
      setMore(m => m.left === left && m.right === right ? m : { left, right })
    }
    e.addEventListener('scroll', look, { passive: true }); addEventListener('resize', look)
    // Calls at once and when the menu beside the page opens or closes, each time after the browser has laid out the page:
    // measuring here would make it do that twice while the page opens.
    const sizes = 'ResizeObserver' in window ? new ResizeObserver(look) : null
    if (sizes) sizes.observe(e); else look()
    return () => { e.removeEventListener('scroll', look); removeEventListener('resize', look); sizes?.disconnect() }
  }, [n])
  if (!more.left && !more.right) return null
  const go = (way: 1 | -1) => {
    const e = row.current!, [a, b] = [...e.children] as HTMLElement[], step = a && b ? b.offsetLeft - a.offsetLeft : 0
    // What can be seen: in Glass the row goes on behind the side menu.
    const wide = e.clientWidth - (parseFloat(getComputedStyle(e).paddingLeft) || 0)
    // Always to the start of a card, also when it is still moving.
    const left = step > 0 ? (Math.round(e.scrollLeft / step) + way * Math.max(1, Math.floor((wide + step - a!.offsetWidth) / step))) * step : e.scrollLeft + way * wide * .85
    e.scrollTo({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  // Not `disabled`: the arrow one just used would lose the focus at the end of the row.
  return (
    <span class="sideways">
      <IconButton icon="arrow_back" label={msg`Scroll left`} aria-disabled={!more.left} onClick={() => more.left && go(-1)} />
      <IconButton icon="arrow_back" label={msg`Scroll right`} aria-disabled={!more.right} onClick={() => more.right && go(1)} />
    </span>
  )
}
