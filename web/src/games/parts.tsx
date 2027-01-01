/** Small things that several games use. */
import type { ComponentChildren } from 'preact'
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Keep } from './keep'
import type { Box, Point } from './lay'

/** How large the place of the game is. Without a screen, as in a test, that of a tablet. */
export function useBox(): [(el: HTMLElement | null) => void, Box] {
  const [box, setBox] = useState<Box>({ w: 0, h: 0 }), see = useRef<ResizeObserver | undefined>(undefined)
  const ref = useCallback((el: HTMLElement | null) => {
    see.current?.disconnect()
    if (!el) return
    const measure = () => { const w = el.clientWidth || 1180, h = el.clientHeight || 716; setBox(was => was.w === w && was.h === h ? was : { w, h }) }
    measure()
    // Nothing scrolls here. Left to itself Chrome takes the end of a quick drag for a flick, and then leaves out the next tap.
    el.addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault() }, { passive: false })
    if (typeof ResizeObserver !== 'undefined') { see.current = new ResizeObserver(measure); see.current.observe(el) }
  }, [])
  return [ref, box]
}
/** Things that happen a little later, unless the game is gone by then. Until they did, a game is not kept as it is; `aside`: for what is only to look at, and may be missing when a child comes back. */
export function useLater() {
  const keep = useContext(Keep), all = useRef(new Map<ReturnType<typeof setTimeout>, boolean>()), gone = useRef(false)
  const own = useRef({
    /** Gives back how to let it go. */
    after: (ms: number, f: () => void, aside = false) => {
      if (gone.current) return () => { /* nothing waits */ }
      const t = setTimeout(() => { all.current.delete(t); f(); if (!aside) keep?.waits(-1) }, ms); all.current.set(t, aside); if (!aside) keep?.waits(1)
      return () => { if (!all.current.delete(t)) return; clearTimeout(t); if (!aside) keep?.waits(-1) }
    },
    stop: () => { let n = 0; all.current.forEach((aside, t) => { clearTimeout(t); if (!aside) n++ }); all.current.clear(); if (n) keep?.waits(-n) },
  }).current
  useEffect(() => () => { gone.current = true; own.stop() }, [])
  return own
}
/** The middle of something that is `size` large, as a style. */
export const at = ({ x, y }: Point, w: number, h = w) => ({ left: `${x - w / 2}px`, top: `${y - h / 2}px`, width: `${w}px`, height: `${h}px` })

/** Shows what to do: from here to there, or a tap here. */
export function Hand({ from, to }: { from: Point; to?: Point | undefined }) {
  const el = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const dx = to ? to.x - from.x : 0, dy = to ? to.y - from.y : 0, a = el.current?.animate?.(to ? [{ translate: '0 0', opacity: 0 }, { translate: '0 0', opacity: 1, offset: .15 }, { translate: `${dx}px ${dy}px`, opacity: 1, offset: .75 }, { translate: `${dx}px ${dy}px`, opacity: 0 }] : [{ scale: 1 }, { scale: .8, offset: .3 }, { scale: 1, offset: .6 }, { scale: 1 }], { duration: to ? 2200 : 1300, iterations: Infinity, easing: 'ease-in-out' })
    return () => a?.cancel()
  }, [from.x, from.y, to?.x, to?.y])
  return <span ref={el} class="g-hand" aria-hidden="true" style={{ left: `${from.x}px`, top: `${from.y}px` }}><svg viewBox="0 0 60 72"><path d="M22 34V11a6 6 0 0 1 12 0v18l14 4a8 8 0 0 1 6 9l-3 16a14 14 0 0 1-14 11h-8a16 16 0 0 1-12-6L6 49c-4-6 3-11 8-7z" fill="#fff" stroke="#0e2350" stroke-width="4" stroke-linejoin="round" /></svg></span>
}
export const Hills = ({ children }: { children?: ComponentChildren }) => <svg class="g-hills" viewBox="0 0 1180 300" preserveAspectRatio="none" aria-hidden="true"><path d="M0 50Q300-20 600 46T1180 24V300H0z" fill="#33bd74" /><path d="M0 110Q380 40 740 100T1180 84V300H0z" fill="#5dd88b" />{children}</svg>
