/** From signing in to the app, and back out of it. Every way in loads the page anew; index.html draws the page one came in through again before
    the first paint, without its words, and here it opens. How differs from theme to theme; out of the app (away.ts) it is the same the other way round. */
import { SHAPES, type ShapeName } from '../lib/shapes'
import type { Skin } from '../theme/skin'
import { run } from './lamps'
import { ready } from './ready'

/** What is drawn, all in pixels of the screen. */
export interface Curtain {
  skin: Skin
  /** The page and the face. */ back: string; tint: string
  /** The face: its middle, half its width, its outline. */ x: number; y: number; r: number; shape: ShapeName
  /** The face as a hole in the page. */ hole: string
  /** Not as a hole, but on the page: how it looks there. */ face?: string
  things: { src: string; w: number; x: number; y: number; turn: number; /** Under the face: part of the page. */ under?: boolean }[]
  /** Only fades. */ fade: boolean
  /** On the way out: behind it comes the page to sign in. */ out?: true
}
export type Drawn = HTMLElement & { of?: Curtain }
declare global { interface Window { /** In index.html. */ drawCurtain?: (c: Curtain) => HTMLElement } }
export const KEPT = 'untube_curtain'

/** Everything but a hole of radius r; more than the screen, which may have grown when the page is loaded. It always has as many corners, so a browser can make one out of the other. */
export function hole(x: number, y: number, r: number, shape: ShapeName, w: number, h: number, turn = 0): string {
  const a = turn * Math.PI / 180, points = SHAPES[shape].slice(8, -1).split(',').map(p => p.trim().split(' ').map(n => (parseFloat(n) - 50) / 50 * r) as [number, number])
    .map(([dx, dy]) => `${round(x + dx * Math.cos(a) - dy * Math.sin(a))}px ${round(y + dx * Math.sin(a) + dy * Math.cos(a))}px`)
  const [a0, b0, a1, b1] = [-MORE, -MORE, w + MORE, h + MORE].map(n => `${n}px`)
  return `polygon(evenodd, ${a0} ${b0}, ${a1} ${b0}, ${a1} ${b1}, ${a0} ${b1}, ${a0} ${b0}, ${[...points, points[0]].join(', ')})`
}
const MORE = 300, round = (n: number) => Math.round(n * 100) / 100
export const place = (x: number, y: number, turn: number) => `translate(${round(x)}px, ${round(y)}px) rotate(${round(turn)}deg)`

const pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
/** The deepest dent of an outline is still this far from its middle. */
const INNER = .6
/** Longer than any of them takes: a page that nobody looks at does not move, and would never be done. */
export const done = (moves: Animation[]) => Promise.race([Promise.allSettled(moves.map(a => a.finished)), pause(1600)])

/** `longest`: how long it waits for the page behind, in ms. */
export async function raise(longest = 2500): Promise<void> {
  const box = document.getElementById('curtain') as Drawn | null
  if (!box) return
  try {
    const end = Date.now() + longest, out = box.of?.out
    const behind = () => { const page = document.querySelector<HTMLElement>(out ? '#app .door' : '#app .page, #app .kids, #app .door'); return out && !page?.querySelector('h1') ? null : page }
    while (!behind() && Date.now() < end) await pause(16)
    const page = behind()
    // The page to sign in has photos of people: a moment for them, and not an empty screen.
    if (page) await ready(page, page.scrollTop, Math.min(out ? 400 : Infinity, end - Date.now()))
    // What was drawn last also has to be on the screen, or the first moments of it are lost.
    await Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), pause(200)])
    box.style.pointerEvents = 'none'; box.style.animation = 'none'
    if (box.of && 'animate' in box) await done(move(box, box.of, false))
  } finally { box.remove() }
}

const fade = (box: HTMLElement, shut: boolean) => [box.animate({ opacity: shut ? [0, 1] : [1, 0] }, { duration: 260, easing: 'ease-out', fill: 'forwards' })]
/** Opens a curtain that is drawn, or closes it: `shut`. */
export function move(box: HTMLElement, c: Curtain, shut: boolean): Animation[] {
  if (c.fade || (c.out && !shut) || matchMedia('(prefers-reduced-motion: reduce)').matches) return fade(box, shut)
  return c.skin === 'glass' ? lens(box, c, shut) : c.skin === 'dot' ? board(box, c, shut) : parts(box, c, shut)
}
const farthest = ({ x, y }: Curtain) => Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
const both = <T>(from: T, to: T, shut: boolean): [T, T] => shut ? [to, from] : [from, to]

/** Expressive: the things leave, and the colour parts from the face in its own outline. */
function parts(box: HTMLElement, c: Curtain, shut: boolean): Animation[] {
  const [face, page] = [...box.children] as HTMLElement[], under = [...page!.children], over = [...box.children].slice(2), w = innerWidth, h = innerHeight
  const all = farthest(c) / INNER, at = (r: number, turn = 0) => hole(c.x, c.y, r, c.shape, w, h, turn)
  // The colour of the face runs ahead of what opens, as a ring. The same going back: there it is the first to come.
  const part = (e: HTMLElement, from: number, delay: number) => e.animate({ clipPath: both(at(from), at(all, 50), shut) }, { duration: shut ? 560 : 820, delay, easing: shut ? 'cubic-bezier(.2, .3, .3, 1)' : 'cubic-bezier(.55, .05, .6, .85)', fill: 'both' })
  return [part(page!, c.r, shut ? 90 : 130), part(face!, 0, shut ? 0 : 190), ...c.things.map((t, i) => {
    const e = (t.under ? under : over).shift()!, mx = t.x + t.w / 2, my = t.y + t.w / 2, dx = mx - c.x || 1, dy = my - c.y || 1, d = Math.hypot(dx, dy)
    // Straight away from the face, until it is off the screen; the nearest ones first.
    const far = Math.min((dx > 0 ? w - mx : mx) / Math.abs(dx), (dy > 0 ? h - my : my) / Math.abs(dy)) * d + t.w
    return e.animate({ transform: [place(t.x, t.y, t.turn), place(t.x + dx / d * far, t.y + dy / d * far, t.turn + (i % 2 ? 80 : -80))] }, { duration: 600, delay: Math.min(140, d / 6), easing: 'cubic-bezier(.4, 0, .75, .35)', fill: 'forwards' })
  })]
}

/** Half as wide as a lens that lies on no face: a finger. */
export const FINGER = 44
/** A rim is drawn this large and then only scaled, so that nothing is drawn while it moves. */
const RIM = 200
/** Glass: a lens grows from the face. Behind its rim the page is half clear for a moment, and a second, fainter rim follows as in water. */
function lens(box: HTMLElement, c: Curtain, shut: boolean): Animation[] {
  const [page, face] = [...box.children] as HTMLElement[], from = shut && !c.face ? 0 : c.r || FINGER, all = farthest(c) * 1.04, at = (r: number) => hole(c.x, c.y, r, 'circle', innerWidth, innerHeight)
  const how = (delay: number) => ({ duration: shut ? 540 : 760, delay, easing: shut ? 'cubic-bezier(.16, .5, .3, 1)' : 'cubic-bezier(.6, .02, .5, .9)', fill: 'both' as const })
  const add = (css: string) => { const e = document.createElement('div'); e.style.cssText = css; return box.appendChild(e) }
  const frost = add(`position:absolute;inset:0;background:${c.back};opacity:.58`)
  const rim = (delay: number, strength: number) => add(`position:absolute;left:${c.x - RIM}px;top:${c.y - RIM}px;width:${RIM * 2}px;height:${RIM * 2}px;box-sizing:border-box;border-radius:50%;border:2px solid rgb(255 255 255/.85);box-shadow:0 0 22px rgb(0 0 0/.35),0 0 14px rgb(255 255 255/.4),inset 0 0 34px ${c.tint},inset 0 0 12px rgb(255 255 255/.55)`)
    .animate({ transform: both(`scale(${from / RIM})`, `scale(${all / RIM})`, shut), opacity: both(strength, strength * .7, shut) }, how(delay))
  const clear = (e: HTMLElement, delay: number) => e.animate({ clipPath: both(at(from), at(all), shut) }, how(delay))
  return [clear(page!, shut ? 90 : 0), clear(frost, shut ? 0 : 90), rim(shut ? 90 : 0, 1), rim(shut ? 0 : 90, .55), ...(c.face ? [face!.animate({ opacity: both(1, 0, shut), transform: both('scale(1)', 'scale(1.3)', shut) }, { duration: 240, delay: shut ? 420 : 0, easing: 'ease-out', fill: 'both' as const })] : [])]
}

/** Dot: a board of lamps (lamps.ts). */
function board(box: HTMLElement, c: Curtain, shut: boolean): Animation[] {
  const time = run(box, { w: innerWidth, h: innerHeight, x: c.x, y: c.y, r: c.face ? c.r : 0, all: farthest(c), back: c.back, light: c.tint }, shut, shut ? 620 : 900)
  if (!time) return fade(box, shut)
  for (const e of [...box.children].slice(0, 2) as HTMLElement[]) e.style.visibility = 'hidden'
  return [time]
}
