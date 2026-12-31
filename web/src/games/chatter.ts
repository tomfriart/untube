/** Who is in a game says something now and then: each its own sound, with a voice of its own, and a little hop. */
import { useEffect } from 'preact/hooks'
import { talks } from '../kids/sound'
import { CALLS, hears, sound, type Sound } from './sounds'

/** What they say, and how high: large ones low, small ones high. */
const SAYS: Record<string, readonly [readonly Sound[], number?]> = {
  dog: [['dog']], cat: [['cat', 'cat', 'purr']], rabbit: [['nibble']], mouse: [['squeak']], duck: [['duck']], frog: [['frog']], owl: [['owl']],
  bear: [CALLS, .84], lion: [CALLS, .86], hippo: [CALLS, .8], croc: [CALLS, .82], monster: [CALLS, .8], bin: [CALLS, .88], client: [CALLS],
  baby: [['coo']], twin: [['coo'], 1.12], little: [['chirp']],
  trex: [['trex']], tri: [['tri']], stego: [['stego']], brachio: [['brachio']], ankylo: [['ankylo']], raptor: [['raptor']], spino: [['spino']], iguano: [['iguano']], diplo: [['diplo']], carno: [['carno']], styraco: [['styraco']], pachy: [['pachy']], theri: [['theri']], dilo: [['dilo']], compso: [['compso']],
  car: [['toot']], bus: [['toot'], .82],
}
export type Voice = keyof typeof SAYS & string
/** A friend calls like a child, at the pitch that goes with its colour. */
const pitchOf = (colour: string) => .94 + [...colour].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 97, 7) / 97 * .28
let latest: Sound | undefined
/** Not the same twice in a row, when there is something else to say. */
function oneOf(kinds: readonly Sound[]) { const others = kinds.filter(k => k !== latest), from = others.length ? others : kinds; latest = from[Math.floor(Math.random() * from.length)]!; return latest }
const PAN = .7

/** This one says something, if it can say anything at all. */
export function says(who: string, how: { pan?: number; loud?: number } = {}) { const is = SAYS[who]; if (is) sound(oneOf(is[0]), { pitch: is[1] ?? 1, ...how }) }

/** So long until the first one, and between two of them; each time a bit different. */
const FIRST = [6000, 6000] as const, NEXT = [15_000, 15_000] as const
/** Not who sits behind something, sleeps, waits its turn outside, hangs on the wall or is only a mark on a line. */
const NOT = '.act-in, .act-shade, .act-walker:not([data-out]), .hair-photo, .dress-photo, .g-track-line, [data-asleep]'
const WHO = '[data-voice], .fig.awake'
function there(field: Element) {
  const { width, height, left, top } = field.getBoundingClientRect()
  return [...field.querySelectorAll<HTMLElement>(WHO)].filter(e => { if (e.closest(NOT) || e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) return false; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return x >= left && x <= left + width && y >= top && y <= top + height })
}
/** Somebody who can be seen says something, from where it stands. */
export function somebody(field: Element) {
  const all = there(field), who = all[Math.floor(Math.random() * all.length)]; if (!who) return
  const f = field.getBoundingClientRect(), r = who.getBoundingClientRect(), how = { pan: f.width ? ((r.left + r.width / 2 - f.left) / f.width * 2 - 1) * PAN : 0 }, name = who.dataset.voice
  if (name) says(name, how); else sound(oneOf(CALLS), { ...how, pitch: pitchOf(who.style.getPropertyValue('--c')) })
  if (who instanceof HTMLElement && !matchMedia('(prefers-reduced-motion: reduce)').matches) who.animate?.([{ translate: '0 0' }, { translate: '0 -7%' }, { translate: '0 0' }, { translate: '0 -4%' }, { translate: '0 0' }], { duration: 620, easing: 'ease-in-out', composite: 'add' })
}
/** Again and again while `on`; never through the voice, and not when nobody looks. */
export function useChatter(field: { current: Element | null }, on: boolean) {
  useEffect(() => {
    if (!on) return undefined
    let timer: ReturnType<typeof setTimeout>
    const wait = ([least, more]: readonly [number, number]) => { timer = setTimeout(() => { const free = !document.hidden && !talks(); if (free && hears.peek() && field.current) somebody(field.current); wait(free ? NEXT : [1500, 500]) }, least + Math.random() * more) }
    wait(FIRST); return () => clearTimeout(timer)
  }, [on])
}
