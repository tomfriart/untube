/** A party as one page has it: it asks every second how it is, and tells at once what somebody does here. */
import { signal } from '@preact/signals'
import type { Playback } from '../player/playback'
import { msg } from '../lib/words'
import { toast } from '../ui/Toast'
import { party } from './now'
import { talk, type Did, type State } from './talk'
import { Tie, type Screen } from './tie'

/** In ms. More often while it rests: whoever presses play is alone until the others hear it. */
const EVERY = 1000, RESTING = 500, UNTIL_LOST = 3
export interface Seat { code: string; seat: string; how: 'host' | 'member' | 'guest'; /** To send to others; '' without one. */ link: string; /** What they need with it. */ password?: string }
/** Why there is no more: it ended, one was taken out, others took the place, or one left. */
export type End = 'over' | 'out' | 'full' | 'left'

const screenOf = (p: Playback): Screen => ({
  get video() { return p.id.peek() }, get ready() { return p.ready && !p.broken.peek() }, get at() { return p.el!.currentTime }, get resting() { return p.el!.paused }, get ended() { return p.ended.peek() }, get duration() { return p.duration.peek() },
  get stalls() { return p.waiting.peek() }, get broken() { return p.broken.peek() }, get wants() { return p.wants }, get goal() { return p.goal }, get turn() { return p.turn }, get size() { return Number(p.quality.peek()) || 0 }, get rate() { return p.rate.peek() },
  play: () => p.el!.play(), pause: () => p.el!.pause(), jump: t => { p.el!.currentTime = t }, speed: r => { if (p.el!.playbackRate !== r) p.el!.playbackRate = r },
})

export class Session {
  readonly state = signal<State | null>(null)
  readonly end = signal<'' | End>('')
  /** UnTube does not answer. */
  readonly lost = signal(false)
  /** Goes up when somebody here tries what is up to the host. */
  readonly refused = signal(0)
  /** The address of the page that has the player, to go back to. */
  place = ''
  /** The player of this page, while there is one. */
  readonly #tie = signal<Tie | null>(null)
  #untie: (() => void) | undefined
  #timer: ReturnType<typeof setTimeout> | undefined
  /** Requests are numbered: what was asked before somebody did something is not how it is any more. */
  #asked = 0
  #from = 0
  /** What was done and not yet told. */
  #waiting = 0
  #latest = -1
  #missed = 0
  #told = Promise.resolve()

  constructor(readonly at: Seat) {
    addEventListener('pagehide', this.leave)
    addEventListener('pageshow', this.#back)
    document.addEventListener('visibilitychange', this.#seen)
    // The player of the host comes a moment later: without it this would say that they look for another video.
    if (this.host) this.#timer = setTimeout(() => { void this.#ask() }, EVERY); else void this.#ask()
  }
  get host() { return this.at.how === 'host' }
  get path() { return `/together/${this.at.code}/${this.at.seat}` }
  /** The browser wants a tap before it plays. */
  get blocked() { return !!this.#tie.value?.blocked.value }
  get tied() { return !!this.#tie.value }
  /** What somebody does with the player here. A tap that only makes it play along is always fine. */
  #may = () => { if (this.state.peek()?.may || this.#tie.peek()?.blocked.peek()) return true; this.refused.value++; return false }

  async #send(did?: Did, keepalive = false) {
    const nr = ++this.#asked, began = performance.now()
    const { status, body } = await talk<State>(`${this.path}/now`, { ...(did ? { did } : this.host && (this.#tie.peek()?.word() ?? { video: null })), ...(this.host && { away: document.visibilityState === 'hidden' }) }, keepalive)
    if (this.end.peek()) return
    if (body?.over || body?.out || body?.full) { this.#stop(body.over ? 'over' : body.out ? 'out' : 'full'); return }
    if (status !== 200 || !body) { if (++this.#missed >= UNTIL_LOST) this.lost.value = true; return }
    this.#missed = 0; this.lost.value = false
    if (this.#waiting || nr < this.#from || body.t < this.#latest) return
    this.#latest = body.t
    this.state.value = body
    this.#tie.peek()?.heard(body, (began + performance.now()) / 2)
  }
  async #ask(keepalive = false) {
    clearTimeout(this.#timer)
    const mine = this.#timer = setTimeout(() => {}, 0)
    await this.#send(undefined, keepalive)
    const st = this.state.peek()
    if (this.#timer === mine && !this.end.peek()) this.#timer = setTimeout(() => { void this.#ask() }, st?.paused || st?.waits ? RESTING : EVERY)
  }
  /** One after the other: as two at once they could arrive the wrong way round. */
  did = (did: Did) => {
    this.#waiting++
    this.#told = this.#told.then(() => { this.#waiting--; this.#from = this.#asked + 1; return this.end.peek() ? undefined : this.#send(did) })
  }

  /** From now on this player goes along with the others, or they with it. Returns how to stop. */
  tie(p: Playback): () => void {
    this.#untie?.()
    const tie = new Tie(screenOf(p), this.host, this.did), again = () => { const s = this.state.peek(); if (this.host) void this.#ask(); else if (s) tie.again() }
    p.tied = { paused: () => tie.paused(), played: () => tie.played(), jumped: () => tie.jumped(), ready: again }
    p.may = this.host ? undefined : this.#may
    this.#tie.value = tie
    const untie = this.#untie = () => {
      if (this.#untie !== untie) return
      this.#untie = undefined
      tie.untie(); p.tied = p.may = undefined; this.#tie.value = null
      if (this.host && !this.end.peek()) void this.#ask()
    }
    if (this.host) void this.#ask()
    return untie
  }

  #seen = () => { void this.#ask(document.visibilityState === 'hidden') }
  /** A browser can show a page again as it was when one left it. */
  #back = (e: PageTransitionEvent) => { if (e.persisted) location.reload() }
  leave = () => {
    if (this.end.peek()) return
    void talk(`${this.path}/out`, {}, true)
    this.#stop('left')
  }
  #stop(why: End) {
    this.end.value = why
    clearTimeout(this.#timer)
    this.#untie?.()
    removeEventListener('pagehide', this.leave)
    document.removeEventListener('visibilitychange', this.#seen)
  }
}

/** What somebody shares goes on wherever they go in UnTube, until they stop it or close the page. */
export function share(seat: Seat) {
  party.peek()?.leave()
  const s = party.value = new Session(seat)
  s.end.subscribe(why => {
    if (!why) return
    if (party.peek() === s) party.value = null
    if (why !== 'left') toast(msg`Watching together is over`)
  })
}
