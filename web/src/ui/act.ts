import { useRef, useState } from 'preact/hooks'
import { toast } from './Toast'

/** Runs what a button asks for, once at a time per name, and says how it went. */
export function useAct(after?: () => unknown) {
  const [busy, setBusy] = useState<readonly string[]>([]), running = useRef(new Set<string>())
  const show = () => setBusy([...running.current])
  /** `done` may be worded from the answer. */
  async function act<T>(name: string, failed: string, job: () => Promise<T>, done?: string | ((got: T) => string)): Promise<T | undefined> {
    if (running.current.has(name)) return undefined
    running.current.add(name); show()
    try {
      const got = await job()
      if (done) toast(typeof done === 'string' ? done : done(got))
      return got
    } catch (e) {
      toast(`${failed}: ${(e as Error).message}`, { kind: 'error' })
      return undefined
    } finally { running.current.delete(name); show(); void after?.() }
  }
  return { act, busy: (name: string) => busy.includes(name) }
}
