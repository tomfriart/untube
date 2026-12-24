/** From signing in to the app. Every way in loads the page anew; index.html draws the page one came in through again before
    the first paint, without its words, and here it opens: the things leave, and the colour parts from the face one tapped. */
import { SHAPES, type ShapeName } from '../lib/shapes'
import { ready } from './ready'

/** What is drawn, all in pixels of the screen. */
export interface Curtain {
  /** The page and the face. */ back: string; tint: string
  /** The face: its middle, half its width, its outline. */ x: number; y: number; r: number; shape: ShapeName
  /** The face as a hole in the page. */ hole: string
  things: { src: string; w: number; x: number; y: number; turn: number; /** Under the face: part of the page. */ under?: boolean }[]
  /** Only fades. */ fade: boolean
}
type Drawn = HTMLElement & { of?: Curtain }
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

/** `longest`: how long it waits for the page behind, in ms. */
export async function raise(longest = 2500): Promise<void> {
  const box = document.getElementById('curtain') as Drawn | null
  if (!box) return
  const end = Date.now() + longest, behind = () => document.querySelector<HTMLElement>('#app .page, #app .kids, #app .door')
  while (!behind() && Date.now() < end) await pause(16)
  const page = behind()
  if (page) await ready(page, page.scrollTop, end - Date.now())
  // What was drawn last also has to be on the screen, or the first moments of it are lost.
  await Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), pause(200)])
  box.style.pointerEvents = 'none'; box.style.animation = 'none'
  await Promise.race([Promise.allSettled(open(box).map(a => a.finished)), pause(1600)])
  box.remove()
}

function open(box: Drawn): Animation[] {
  const c = box.of
  if (!c || !box.animate) return []
  if (c.fade || matchMedia('(prefers-reduced-motion: reduce)').matches) return [box.animate({ opacity: [1, 0] }, { duration: 260, easing: 'ease-out', fill: 'forwards' })]
  const [face, page] = [...box.children] as HTMLElement[], under = [...page!.children], over = [...box.children].slice(2), w = innerWidth, h = innerHeight
  const all = Math.hypot(Math.max(c.x, w - c.x), Math.max(c.y, h - c.y)) / INNER, at = (r: number, turn = 0) => hole(c.x, c.y, r, c.shape, w, h, turn)
  // The colour of the face runs ahead of what opens, as a ring.
  const part = (e: HTMLElement, from: number, delay: number) => e.animate({ clipPath: [at(from), at(all, 50)] }, { duration: 820, delay, easing: 'cubic-bezier(.55, .05, .6, .85)', fill: 'both' })
  return [part(page!, c.r, 130), part(face!, 0, 190), ...c.things.map((t, i) => {
    const e = (t.under ? under : over).shift()!, mx = t.x + t.w / 2, my = t.y + t.w / 2, dx = mx - c.x || 1, dy = my - c.y || 1, d = Math.hypot(dx, dy)
    // Straight away from the face, until it is off the screen; the nearest ones first.
    const far = Math.min((dx > 0 ? w - mx : mx) / Math.abs(dx), (dy > 0 ? h - my : my) / Math.abs(dy)) * d + t.w
    return e.animate({ transform: [place(t.x, t.y, t.turn), place(t.x + dx / d * far, t.y + dy / d * far, t.turn + (i % 2 ? 80 : -80))] }, { duration: 600, delay: Math.min(140, d / 6), easing: 'cubic-bezier(.4, 0, .75, .35)', fill: 'forwards' })
  })]
}
