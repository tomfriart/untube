/** Pulling down at the top of the page loads it again, but only when it is meant. */
import { useComputed, useSignal } from '@preact/signals'
import { useEffect, useRef } from 'preact/hooks'
import { scroller } from '../shell/scroll'
import { Icon } from '../ui/Icon'
import { Ring } from '../ui/Progress'
import { msg } from '../lib/words'

/** How far a finger goes before something shows, and before letting go loads again, in px. */
export const SHOWS = 80, ENOUGH = 340
/** How long the page must have stood still at its top, and how long a pull takes at least: anything quicker is scrolling. In ms. */
export const RESTS = 350, SLOWLY = 250

export function Pull({ load }: { load: () => Promise<unknown> }) {
  const state = useSignal<'idle' | 'pulling' | 'ready' | 'busy'>('idle'), far = useSignal(0), now = useRef(load)
  now.current = load
  useEffect(() => {
    let from: { x: number; y: number; at: number } | null = null, down = false, moved = -RESTS
    const quit = () => { from = null; if (state.peek() !== 'busy') { state.value = 'idle'; far.value = 0 } }
    const scrolled = () => { moved = performance.now() }
    const start = (e: TouchEvent) => {
      quit(); down = false
      const at = performance.now(), t = e.touches[0]!
      if (e.touches.length === 1 && state.peek() !== 'busy' && scroller().scrollTop <= 0 && at - moved >= RESTS && !(e.target as Element).closest('dialog, .menu, .bar, input')) from = { x: t.clientX, y: t.clientY, at }
    }
    const move = (e: TouchEvent) => {
      if (!from) return
      const t = e.touches[0]!, x = Math.abs(t.clientX - from.x), y = t.clientY - from.y
      if (!down) {
        if (Math.max(x, Math.abs(y)) < 10) return
        // The first movement decides: sideways belongs to a row of channels or videos.
        if (y < 2 * x) { quit(); return }
        down = true
      }
      if (e.touches.length > 1 || scroller().scrollTop > 0) { quit(); return }
      far.value = Math.min(1, Math.max(0, (y - SHOWS) / (ENOUGH - SHOWS)))
      const next = far.peek() === 1 ? 'ready' : far.peek() > 0 ? 'pulling' : 'idle'
      // Felt on Android; iPhones let only a real switch do this.
      if (next === 'ready' && state.peek() !== 'ready') navigator.vibrate?.(12)
      state.value = next
    }
    const end = () => {
      if (!from) return
      if (state.peek() !== 'ready' || performance.now() - from.at < SLOWLY) { quit(); return }
      from = null; state.value = 'busy'
      void Promise.all([now.current(), new Promise(r => setTimeout(r, 700))]).catch(() => {}).then(() => { state.value = 'idle'; far.value = 0 })
    }
    addEventListener('scroll', scrolled, { capture: true, passive: true }); addEventListener('touchstart', start, { passive: true }); addEventListener('touchmove', move, { passive: true }); addEventListener('touchend', end); addEventListener('touchcancel', quit)
    return () => { removeEventListener('scroll', scrolled, true); removeEventListener('touchstart', start); removeEventListener('touchmove', move); removeEventListener('touchend', end); removeEventListener('touchcancel', quit) }
  }, [])
  const s = state.value, busy = s === 'busy', share = useComputed(() => far.value * 100)
  return (
    <div class={`pull ${s}`} style={{ '--far': far.value }}>
      <span class="pull-in"><Ring value={0} at={share} busy={busy && 'asks'} size={44} />{!busy && <Icon name="refresh" size={20} />}</span>
      <span class="sr" role="status">{busy && msg`Loading again`}</span>
    </div>
  )
}
