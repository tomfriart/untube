/** Settings, or what is decided about a person, as the server has them, with the changes on their way to it laid on top. */
import { signal, type Signal } from '@preact/signals'
import { api } from '../lib/api'
import { toast } from '../ui/Toast'
import type { Settings } from './types'
import { msg } from '../lib/words'

/** Replaces a value only when it differs, so nothing is drawn again for nothing. */
export function put<T>(target: Signal<T>, value: T) {
  if (JSON.stringify(target.peek()) !== JSON.stringify(value)) target.value = value
}

export function book<T extends object = Settings>(path: string, values: Signal<Partial<T>> = signal<Partial<T>>({}), shown = () => {}) {
  type Some = Partial<T>
  let confirmed = values.peek(), pending: Some[] = [], saves = 0, queue: Promise<unknown> = Promise.resolve()
  const show = () => { put(values, Object.assign({}, confirmed, ...pending)); shown() }
  /** An answer of the server; false when a save made it out of date. */
  const take = (got: Some, asked = saves) => {
    if (asked !== saves || pending.length) return false
    confirmed = got
    show()
    return true
  }
  return {
    values, take,
    async load(stop: AbortSignal, current: () => boolean): Promise<boolean> {
      const before = saves, got = await api<Some>(path, { signal: stop })
      return current() && take(got, before)
    },
    /** Shows the change at once and takes it back when the server refuses it.
        `quiet`: something that also works unsaved, so no questions or messages.
        `send`: gets what is known now, for a way of saving that does not answer with all of it. */
    save(patch: Some, quiet = false, send: (now: Some) => Promise<Some> = () => api<Some>(path, { method: 'PUT', json: patch, quiet })): Promise<boolean> {
      saves++
      pending.push(patch)
      show()
      // One at a time: the server reads, changes and writes all settings as one.
      const run = queue.then(async () => {
        let error = ''
        try { confirmed = await send(confirmed) } catch (e) { error = (e as Error).message }
        pending = pending.filter(p => p !== patch)
        show()
        if (error && !quiet) toast(msg`Not saved: ${error}`, { kind: 'error' })
        return !error
      })
      queue = run
      return run
    },
  }
}
