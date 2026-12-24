/** The video a child watches: the file as it is, where it is, and how long it played. */
import { batch, signal } from '@preact/signals'
import { api, type ApiError } from '../lib/api'
import { resumeAt } from '../player/logic'
import { Sponsor } from '../player/sponsor'
import { ask, heard, home, saying, type Film, type Now } from './state'

/** Every so many seconds the server hears of it, and that is the most it takes at once. */
const TELL = 10, MOST = 60, AFTER = 1500

export class Reel {
  readonly playing = signal(false)
  readonly time = signal(0)
  readonly length = signal(0)
  readonly broken = signal(false)
  readonly #sponsor = new Sponsor()
  #ready = false
  #last = 0
  /** Seconds that were not said yet, and seconds since the last try. */
  #played = 0
  #since = 0

  constructor(readonly film: Film, readonly el: HTMLVideoElement) {}

  start(): () => void {
    const { el, film } = this, from = resumeAt(film.time, film.duration)
    const on: Partial<Record<keyof HTMLMediaElementEventMap, () => void>> = {
      loadedmetadata: () => {
        // The file knows best how long it is: at its very end there would be nothing to see.
        if (el.duration > 0) { this.length.value = el.duration; this.time.value = resumeAt(this.time.peek(), el.duration) }
        if (this.time.peek()) el.currentTime = this.time.peek()
        this.#last = el.currentTime; this.#ready = true; this.play(); this.tell()
      },
      timeupdate: this.#tick, seeking: () => this.#sponsor.jumped(),
      play: () => { this.playing.value = true }, pause: () => { this.playing.value = false; if (this.#ready && !el.ended) this.tell() },
      ended: () => { this.tell(); setTimeout(home, AFTER) },
      // Perhaps because the time is over: then the answer leads away from here.
      error: () => { if (el.getAttribute('src')) { this.broken.value = true; void ask() } },
    }
    const names = Object.entries(on), hidden = () => { if (document.visibilityState === 'hidden') this.tell() }, closing = () => this.tell()
    names.forEach(([n, f]) => el.addEventListener(n, f))
    document.addEventListener('visibilitychange', hidden)
    addEventListener('pagehide', closing)
    batch(() => { this.time.value = from; this.length.value = film.duration })
    void this.#sponsor.load(film.id)
    this.#open()
    return () => {
      if (this.#played >= .5) this.tell()
      names.forEach(([n, f]) => el.removeEventListener(n, f))
      document.removeEventListener('visibilitychange', hidden)
      removeEventListener('pagehide', closing)
      el.pause(); el.removeAttribute('src'); el.load() // lets go of the file
    }
  }
  #open() { this.#ready = false; this.broken.value = false; this.el.src = `/media/${this.film.file_path.split('/').map(encodeURIComponent).join('/')}`; this.el.load() }

  #tick = () => {
    if (!this.#ready) return
    const { el } = this, t = el.currentTime, step = t - this.#last
    this.#last = t
    this.time.value = t
    if (el.paused) return
    if (step > 0 && step <= 3) { this.#played += step; this.#since += step }
    if (this.#since >= TELL) this.tell()
    const to = this.#sponsor.reach(t)
    if (to !== undefined) el.currentTime = Math.min(to, el.duration || to)
  }

  /** Where it is, and for how long it played. What does not arrive is said the next time. */
  tell() {
    if (!this.#ready) return
    const seconds = Math.min(MOST, Math.round(this.#played))
    this.#played -= seconds; this.#since = 0
    saying(api<Now>('/api/kids/playing', { method: 'POST', json: { video: this.film.id, time: Math.round(this.time.peek() * 10) / 10, seconds }, keepalive: true }).then(heard, (e: ApiError) => {
      this.#played += seconds
      if (e.status === 404) home() // it was taken away
    }))
  }

  play = () => { this.el.play()?.catch(() => { /* the button is there */ }) }
  toggle = () => { if (this.el.paused) this.play(); else this.el.pause() }
  seek = (t: number) => {
    const to = Math.max(0, Math.min(this.length.peek() - 1, t))
    this.time.value = to
    if (this.#ready) this.el.currentTime = to
  }
  retry = () => this.#open()
}
