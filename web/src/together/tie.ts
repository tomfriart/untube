/** Ties the player of one page to those of the others. The player of the host is the clock: the others follow it, and it is only moved by what one of them does. */
import { signal } from '@preact/signals'
import type { Did, State, Word } from './talk'

/** What it needs of a player. */
export interface Screen {
  video: string | undefined; /** It can be played and moved. */ ready: boolean; at: number; resting: boolean; ended: boolean; duration: number
  /** It has to load first. */ stalls: boolean; broken: boolean; /** What it will do once it is ready, and where. */ wants: boolean; goal: number
  /** Goes up with every source. */ turn: number; /** The height it is converted to. */ size: number; rate: number
  play: () => Promise<void>; pause: () => void; jump: (t: number) => void; speed: (rate: number) => void
}

/** In seconds: when it is worth a jump at rest, at the start of a source, on the way, and on the way for the host; when one catches up, and until when; what somebody did on purpose. */
const REST = .3, START = .5, FAR = 2, HOST = 1, SLIP = .15, CLOSE = .05, MEANT = 1.2
/** Loading after a jump takes a while; and a phone that puts UnTube away also pauses. */
const AGAIN = 4000, SURE = 150

export class Tie {
  /** The browser plays nothing with sound before somebody taps. */
  readonly blocked = signal(false)
  #screen: Screen | null
  readonly #host: boolean
  readonly #tell: (did: Did) => void
  readonly #now: () => number
  /** How it is as far as this page knows, and when `at` was true. */
  #known: Pick<State, 'n' | 'at' | 'paused' | 'waits' | 'rate' | 'looking' | 'may'> & { video: string; since: number } | null = null
  /** The source that was in step once. Before that whatever a player does comes from loading. */
  #settled = 0
  #slips = false
  #jumped = -AGAIN
  #pending: ReturnType<typeof setTimeout> | undefined

  constructor(screen: Screen, host: boolean, tell: (did: Did) => void, now = () => performance.now()) { this.#screen = screen; this.#host = host; this.#tell = tell; this.#now = now }
  untie() { clearTimeout(this.#pending); this.#screen = null }

  /** Where it should be now. */
  #where() { const k = this.#known!; return k.paused || k.waits || k.looking ? k.at : k.at + (this.#now() - k.since) / 1000 * k.rate }

  /** The player has another source: it goes where the others are, without waiting for the next word. */
  again() { if (this.#known && !this.#host) this.#follow() }

  /** What UnTube says. `since`: when `at` was true, on the clock of this page. */
  heard({ n, video, at, paused, waits, rate, looking, may }: State, since = this.#now()) {
    const before = this.#known, there = before && this.#where()
    this.#known = { n, video: video.id, at, paused, waits, rate, looking, may, since }
    if (there !== null && Math.abs(this.#where() - there) > FAR) this.#jumped = -AGAIN // somebody jumped: this is not about loading
    if (!this.#host) this.#follow()
    else if (before && before.n !== n) this.#obey()
  }

  /** The host: how it is here. */
  word(): Word {
    const s = this.#screen
    if (!s?.video) return { video: null }
    const loads = !s.ready && !s.broken
    return { n: this.#known?.n ?? 1, video: s.video, at: s.ready ? s.at : s.goal, paused: s.broken || (loads ? !s.wants : s.resting), waits: !s.broken && (loads ? s.wants : s.stalls && !s.resting), rate: s.rate, size: s.size }
  }

  /** The host does what one of the others did. It hears of a pause up to a second later, and has gone on: everybody sees the picture at which somebody paused. */
  #obey() {
    const s = this.#screen, k = this.#known!
    if (!s?.ready || s.video !== k.video || k.looking) return
    if (k.paused && !s.resting) s.pause()
    if (Math.abs(this.#where() - s.at) > (k.paused ? REST : HOST)) s.jump(this.#where())
    if (!k.paused && s.resting && !s.ended) this.#play(s)
  }

  #follow() {
    const s = this.#screen, k = this.#known!
    if (!s?.ready || s.video !== k.video || this.#pending) return
    const to = this.#where(), off = to - s.at
    if (k.paused || k.waits || k.looking) {
      if (!s.resting) s.pause()
      if (Math.abs(off) > REST) s.jump(to)
      s.speed(k.rate); this.#slips = false; this.#settled = s.turn
      return
    }
    if (s.ended && to > s.duration - FAR) return // it was there a moment before the host
    if (Math.abs(off) > (this.#settled === s.turn ? FAR : START) && this.#now() - this.#jumped >= AGAIN) { this.#jumped = this.#now(); s.jump(to) }
    if (s.resting && !this.blocked.peek()) this.#play(s)
    const left = to - s.at, slip = Math.abs(left)
    this.#slips = slip > (this.#slips ? CLOSE : SLIP)
    s.speed(this.#slips ? Math.round(k.rate * (1 + Math.sign(left) * Math.min(.1, Math.max(.03, Math.round(slip * 20) / 100))) * 1000) / 1000 : k.rate)
    if (slip < MEANT) this.#settled = s.turn
  }
  #play(s: Screen) { s.play().catch(() => { this.blocked.value = true }) }

  // ── What the player does ──

  /** Whether it can be somebody who does it, and not the player that loads. */
  #meant() { const s = this.#screen, k = this.#known; return !!s?.ready && !s.ended && !!k && s.video === k.video && !k.looking && (this.#host || (k.may && this.#settled === s.turn)) }
  #did(what: 'play' | 'pause' | 'jump') {
    const s = this.#screen!, k = this.#known!
    this.#known = { ...k, at: s.at, since: this.#now(), waits: false, ...(what !== 'jump' && { paused: what === 'pause' }) }
    if (what === 'jump') this.#jumped = this.#now()
    this.#tell({ what, at: s.at, video: k.video })
  }
  paused() {
    if (!this.#meant() || this.#known!.paused) return
    if (this.#host) { this.#did('pause'); return }
    if (this.#known!.waits || this.#pending) return
    this.#pending = setTimeout(() => { this.#pending = undefined; if (this.#screen?.resting && document.visibilityState !== 'hidden' && this.#meant()) this.#did('pause') }, SURE)
  }
  played() {
    if (this.blocked.peek()) { // a tap that lets the browser play: it goes along from here on
      this.blocked.value = false; this.#jumped = -AGAIN; this.#settled = 0
      if (this.#known) this.#follow()
      return
    }
    if (this.#meant() && this.#known!.paused) this.#did('play')
  }
  jumped() { if (this.#meant() && Math.abs(this.#screen!.at - this.#where()) > MEANT) this.#did('jump') }
}
