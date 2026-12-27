/** Answers of the server that are neither settings nor videos: queue, backups, figures. */
import { signal, useSignalEffect } from '@preact/signals'
import { useEffect, useMemo, useRef } from 'preact/hooks'
import { api } from '../lib/api'
import { topics } from './library'
import type { Topic } from './types'

const RETRY = 5000, REMEMBERED = 30
/** The last answers, shown at once when a page is opened again. */
const kept = new Map<string, unknown>()
export const forgetGets = () => kept.clear()
const visible = () => document.visibilityState !== 'hidden'

/** So many ms after each answer, or what follows from it: 0 is not again. */
type Every<T> = number | ((now: T) => number)

export class Got<T> {
  data = signal<T | undefined>(undefined)
  state = signal<'loading' | 'ready' | 'failed'>('loading')
  #turn = 0
  #stop: AbortController | undefined
  #timer: ReturnType<typeof setTimeout> | undefined
  #open = false
  #polls: boolean
  #often: (now: unknown) => number
  constructor(readonly path: string | null, every: Every<T>) {
    this.#polls = every !== 0
    this.#often = typeof every === 'number' ? () => every : now => now === undefined ? 0 : every(now as T)
    if (path !== null && kept.has(path)) { this.data.value = kept.get(path) as T; this.state.value = 'ready' }
  }

  #later(wait = this.#often(this.data.peek())) { if (wait && this.#open && visible()) this.#timer = setTimeout(this.reload, wait) }
  #keep(got: T) {
    kept.delete(this.path!); kept.set(this.path!, got)
    if (kept.size > REMEMBERED) kept.delete(kept.keys().next().value!)
    if (JSON.stringify(got) !== JSON.stringify(this.data.peek())) this.data.value = got
    this.state.value = 'ready'
  }

  /** An answer that came with something else, such as a change. */
  take(got: T): void {
    if (this.path === null) return
    clearTimeout(this.#timer); this.#stop?.abort(); this.#stop = undefined; this.#turn++
    this.#keep(got); this.#later()
  }

  /** Asks again now; an answer still on its way no longer counts. */
  reload = async (): Promise<void> => {
    if (this.path === null || !this.#open) return
    clearTimeout(this.#timer)
    this.#stop?.abort()
    const turn = ++this.#turn, stop = this.#stop = new AbortController()
    let retry = 0
    try {
      const got = await api<T>(this.path, { signal: stop.signal })
      if (turn !== this.#turn) return
      this.#keep(got)
    } catch {
      if (turn !== this.#turn) return
      if (this.state.peek() !== 'ready') { this.state.value = 'failed'; retry = RETRY }
    }
    this.#stop = undefined
    this.#later(this.#often(this.data.peek()) || retry)
  }
  follow() {
    this.#open = true
    const seen = () => { clearTimeout(this.#timer); if (visible() && !this.#stop && (this.#polls || this.state.peek() !== 'ready')) void this.reload() }
    document.addEventListener('visibilitychange', seen)
    void this.reload()
    return () => { this.#open = false; this.#turn++; clearTimeout(this.#timer); this.#stop?.abort(); this.#stop = undefined; document.removeEventListener('visibilitychange', seen) }
  }
}

/** Loads an answer while a component is shown, and again every so many ms. `null` asks for nothing. */
export function useGet<T>(path: string | null, { every = 0 }: { every?: Every<T> } = {}): Got<T> {
  const got = useMemo(() => new Got<T>(path, every), [path, every])
  useEffect(() => got.follow(), [got])
  return got
}

/** Asks again when somebody else changed something of this subject. */
export function useNews(got: Got<unknown>, topic: Topic) {
  const was = useRef(topics.peek()[topic])
  useSignalEffect(() => { const now = topics.value[topic]; if (now === was.current) return; was.current = now; void got.reload() })
}
