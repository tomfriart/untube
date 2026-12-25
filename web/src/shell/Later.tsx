import type { ComponentType } from 'preact'
import { useEffect, useState } from 'preact/hooks'

/** A part of the app that is fetched when it is first needed; `or` when that fails. */
export function Later<P extends object>({ from, or, ...more }: { from: () => Promise<ComponentType<P>>; or: ComponentType<P> } & P) {
  const [Part, setPart] = useState<ComponentType<P>>()
  useEffect(() => { from().then(part => setPart(() => part), () => setPart(() => or)) }, [])
  return Part ? <Part {...more as unknown as P} /> : null
}
