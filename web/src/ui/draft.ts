import { useLayoutEffect, useRef, useState } from 'preact/hooks'

/** Text being typed. It is handed on when one leaves the field, presses Enter, leaves
    the page or puts the app away: never halfway through a number. */
export function useDraft(save: (text: string) => void) {
  const [draft, show] = useState<string | null>(null), now = useRef<string | null>(null), how = useRef(save)
  how.current = save
  const set = (text: string | null) => { now.current = text; show(text) }
  const commit = () => { const text = now.current; if (text !== null) { set(null); how.current(text) } }
  useLayoutEffect(() => {
    const hidden = () => { if (document.visibilityState === 'hidden') commit() }
    document.addEventListener('visibilitychange', hidden)
    return () => { document.removeEventListener('visibilitychange', hidden); commit() }
  }, [])
  return { draft, set, commit }
}
