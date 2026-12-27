/** jsdom cannot play: this stands in for the parts of <video> the player uses. */
import { vi } from 'vitest'

export function fakeMedia(length = 600) {
  const P = HTMLMediaElement.prototype
  const state = new WeakMap<HTMLMediaElement, { t: number; paused: boolean; ended: boolean; muted: boolean; volume: number; rate: number }>()
  const of = (e: HTMLMediaElement) => { let s = state.get(e); if (!s) state.set(e, s = { t: 0, paused: true, ended: false, muted: false, volume: 1, rate: 1 }); return s }
  const fire = (e: HTMLMediaElement, ...names: string[]) => names.forEach(n => e.dispatchEvent(new Event(n)))
  const prop = (name: string, get: (e: HTMLMediaElement) => unknown, set?: (e: HTMLMediaElement, v: never) => void) => Object.defineProperty(P, name, { configurable: true, get(this: HTMLMediaElement) { return get(this) }, ...(set && { set(this: HTMLMediaElement, v: never) { set(this, v) } }) })
  prop('currentTime', e => of(e).t, (e, v: number) => { of(e).t = v; of(e).ended = false; fire(e, 'seeking', 'timeupdate', 'seeked') })
  prop('paused', e => of(e).paused); prop('ended', e => of(e).ended)
  prop('duration', () => length)
  prop('muted', e => of(e).muted, (e, v: boolean) => { of(e).muted = v; fire(e, 'volumechange') })
  prop('volume', e => of(e).volume, (e, v: number) => { if (of(e).volume !== v) { of(e).volume = v; fire(e, 'volumechange') } })
  prop('playbackRate', e => of(e).rate, (e, v: number) => { if (of(e).rate !== v) { of(e).rate = v; fire(e, 'ratechange') } })
  let blind = false
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get: () => blind ? 0 : 1280 })
  prop('buffered', e => ({ length: 1, start: () => 0, end: () => of(e).t + 30 }))
  P.load = vi.fn(function (this: HTMLMediaElement) { Object.assign(of(this), { t: 0, paused: true, ended: false }) })
  P.play = vi.fn(async function (this: HTMLMediaElement) { if (of(this).paused) { of(this).paused = false; fire(this, 'play', 'playing') } })
  P.pause = vi.fn(function (this: HTMLMediaElement) { if (!of(this).paused) { of(this).paused = true; fire(this, 'pause') } })
  const el = () => document.querySelector('video')!
  return {
    el,
    /** The file has arrived. */
    ready: () => fire(el(), 'loadedmetadata', 'canplay'),
    /** Plays on for a while, a quarter of a second at a time. */
    run: (seconds: number) => { for (let i = 0; i < seconds * 4; i++) { of(el()).t += 0.25; fire(el(), 'timeupdate') } },
    end: () => { Object.assign(of(el()), { t: length, ended: true, paused: true }); fire(el(), 'timeupdate', 'pause', 'ended') },
    /** 2 is the network, 4 a file that does not play. */
    fail: (code = 4) => { Object.defineProperty(el(), 'error', { configurable: true, value: { code } }); fire(el(), 'error') },
    /** Only its sound comes. */
    blind: (on: boolean) => { blind = on },
  }
}
