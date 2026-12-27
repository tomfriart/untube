/** Skipping the intro and the ending of an episode, where the server found them: after a count, at once, or with a button. */
import { batch, signal } from '@preact/signals'

export interface Part { kind: 'intro' | 'ending'; /** In seconds. */ from: number; to: number }
/** So many seconds to say no, at once, only a button, or nothing. */
export type How = '5' | '3' | 'now' | 'button' | 'off'
/** Seconds after its beginning in which playing still comes into it, and not somebody who jumped there. */
const COMES = 3

export class Intro {
  /** What can be skipped at this moment. */
  readonly now = signal<Part | null>(null)
  /** Seconds until it is, or null when that waits for somebody. */
  readonly left = signal<number | null>(null)
  /** What was skipped by itself just now, for as long as it can be undone. */
  readonly last = signal<Part | null>(null)
  #parts: Part[] = []
  #in: Part | undefined
  #before = 0
  #jumped = false
  /** Whoever watches it wants that. */
  #kept = false
  /** Seconds that are left, to the hundredth. */
  #count: number | null = null

  constructor(readonly how: (kind: Part['kind']) => How) {}

  open(parts: Part[]) { this.#parts = parts; this.#before = 0; this.#jumped = false; this.#leave(); this.last.value = null }
  jumped() { this.#jumped = true }
  /** Where to go on when playing reached `t`, or undefined. */
  reach(t: number, rate = 1): number | undefined {
    const before = this.#before, jumped = this.#jumped, part = this.#parts.find(p => t >= p.from && t < p.to - .5), how = part && this.how(part.kind)
    this.#before = t; this.#jumped = false
    if (!part || how === 'off') { this.#leave(); return }
    if (part !== this.#in) {
      const seconds = how === 'now' ? 0 : Number(how), comes = !jumped && before <= part.from + .5 && t - part.from < COMES
      this.#in = part; this.#kept = false
      this.#count = comes && seconds >= 0 && (seconds === 0 || (part.to - t) / rate > seconds + 1) ? seconds : null
    } else if (jumped) this.#count = null
    else if (this.#count !== null) this.#count -= Math.max(0, t - before) / rate
    if (this.#count !== null && this.#count <= 0) { this.#past(part); this.last.value = part; return part.to }
    batch(() => { this.now.value = this.#kept ? null : part; this.left.value = this.#count === null ? null : Math.ceil(this.#count) })
    return
  }
  /** Where it ends, for who does not want to wait. */
  skip(): number | undefined { const part = this.now.peek(); if (part) this.#past(part); return part?.to }
  /** This time it stays. */
  keep = () => { this.#kept = true; this.#count = null; batch(() => { this.now.value = null; this.left.value = null }) }
  /** Where the part begins that was skipped just now. */
  undo(): number | undefined { const part = this.last.peek(); this.last.value = null; return part?.from }

  #past(part: Part) { this.#before = part.to; this.#leave() }
  #leave() { this.#in = undefined; this.#count = null; batch(() => { this.now.value = null; this.left.value = null }) }
}
