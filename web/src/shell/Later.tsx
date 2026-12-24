import type { ComponentType } from 'preact'
import { useEffect, useState } from 'preact/hooks'

/** A part of the app that is fetched when it is first needed; `or` when that fails. */
export function Later({ from, or }: { from: () => Promise<ComponentType>; or: ComponentType }) {
  const [Part, setPart] = useState<ComponentType>()
  useEffect(() => { from().then(part => setPart(() => part), () => setPart(() => or)) }, [])
  return Part ? <Part /> : null
}
