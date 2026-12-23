import { useRef } from 'preact/hooks'

/** What a value was before it went away. A page that is being left keeps showing it. */
export function useLast<T>(value: T | undefined): T | undefined {
  const last = useRef(value)
  if (value !== undefined) last.current = value
  return last.current
}
