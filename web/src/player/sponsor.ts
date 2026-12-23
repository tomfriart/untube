/** Skipping of sponsored and similar parts, as marked by SponsorBlock users. */
import { batch, computed, signal } from '@preact/signals'
import { settings } from '../data/library'
import { api } from '../lib/api'
import { segmentToSkip, skippedKinds, type Segment } from './logic'

export class Sponsor {
  readonly segments = signal<Segment[]>([])
  /** The skip just made, for as long as it can be undone. */
  readonly last = signal<Segment | null>(null)
  /** Starts of the segments skipped in this video. */
  readonly done = signal<ReadonlySet<number>>(new Set())
  readonly on = computed(() => !!settings.value.sponsorblock_enabled)
  readonly kinds = computed(() => skippedKinds(settings.value))
  readonly skippable = computed(() => this.segments.value.filter(s => this.kinds.value.includes(s.category) && (s.actionType ?? 'skip') === 'skip'))
  #allowed = new Set<number>()
  #before = 0
  #jumped = false
  #id = ''

  forget() { this.#id = ''; this.#allowed = new Set(); this.#before = 0; this.#jumped = false; batch(() => { this.segments.value = []; this.last.value = null; this.done.value = new Set() }) }
  async load(id: string) {
    this.#id = id
    if (!this.on.peek()) return
    const got = await api<Segment[]>(`/api/sponsorblock/${encodeURIComponent(id)}`).catch(() => [])
    if (this.#id === id && Array.isArray(got)) this.segments.value = got.filter(s => Array.isArray(s.segment) && s.segment.length === 2 && s.segment[1] > s.segment[0])
  }
  jumped() { this.#jumped = true }
  /** Where to go on when playing reached `t`, or undefined. */
  reach(t: number): number | undefined {
    const before = this.#before
    this.#before = t
    if (this.#jumped) { this.#jumped = false; return }
    const s = this.on.peek() ? segmentToSkip(this.skippable.peek(), before, t, this.#allowed) : undefined
    if (!s) return
    batch(() => { this.last.value = s; this.done.value = new Set(this.done.peek()).add(s.segment[0]) })
    return s.segment[1]
  }
  /** Allows the segment after all; returns where it starts. */
  undo(): number | undefined {
    const s = this.last.peek()
    if (!s) return
    this.#allowed.add(s.segment[0])
    const done = new Set(this.done.peek())
    done.delete(s.segment[0])
    batch(() => { this.last.value = null; this.done.value = done })
    return s.segment[0]
  }
}
