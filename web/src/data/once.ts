import { useEffect, useState } from 'preact/hooks'
import { api } from '../lib/api'

/** Asks something that costs YouTube a question, so only when it is wanted: never again by itself. `null` asks for nothing. */
export function useOnce<T>(path: string | null): { got?: T; error?: string; again: () => void } {
  const [said, setSaid] = useState<{ got?: T; error?: string }>({}), [turn, setTurn] = useState(0)
  useEffect(() => {
    setSaid({}); if (path === null) return undefined
    const stop = new AbortController()
    api<T>(path, { signal: stop.signal }).then(got => { if (!stop.signal.aborted) setSaid({ got }) }, (e: Error) => { if (!stop.signal.aborted) setSaid({ error: e.message }) })
    return () => stop.abort()
  }, [path, turn])
  return { ...said, again: () => setTurn(t => t + 1) }
}
