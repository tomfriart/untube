import { chance } from './chance'

/** Stamps, a sponge and a roller, straight on the sheet: what is drawn there has to be in the picture that hangs up. */
type Pen = CanvasRenderingContext2D
const DARK = '#1b2236', round = (p: Pen, x: number, y: number, r: number) => { p.beginPath(); p.arc(x, y, r, 0, 2 * Math.PI); p.fill() }
/** The bodies, in a box from -1 to 1. */
const BODIES: ((p: Pen) => void)[] = [
  p => round(p, 0, 0, .92),
  p => { for (let i = 0; i < 6; i++) round(p, .52 * Math.sin(i * 1.0472), .52 * Math.cos(i * 1.0472), .44); round(p, 0, 0, .6) },
  p => { p.beginPath(); p.moveTo(-.8, .9); p.bezierCurveTo(-.95, -1.3, .95, -1.3, .8, .9); p.lineTo(.4, .66); p.lineTo(0, .9); p.lineTo(-.4, .66); p.closePath(); p.fill() },
  p => { round(p, 0, .1, .8); p.beginPath(); p.moveTo(-.76, -.1); p.lineTo(-.7, -.98); p.lineTo(-.14, -.62); p.lineTo(.14, -.62); p.lineTo(.7, -.98); p.lineTo(.76, -.1); p.closePath(); p.fill() },
  p => { p.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? .64 : 1; p.lineTo(r * Math.sin(a), -r * Math.cos(a)) } p.closePath(); p.fill() },
  p => { p.beginPath(); p.moveTo(0, .95); p.bezierCurveTo(-1.7, -.1, -.75, -1.25, 0, -.5); p.bezierCurveTo(.75, -1.25, 1.7, -.1, 0, .95); p.closePath(); p.fill() },
]
export const STAMPS = BODIES.length
/** Friend `k`, so large, with its middle there. */
export function friends(p: Pen, k: number, x: number, y: number, size: number, colour: string) {
  p.save(); p.translate(x, y); p.scale(size / 2, size / 2); p.fillStyle = colour; BODIES[k % STAMPS]!(p)
  for (const s of [-1, 1]) { p.fillStyle = '#fff'; round(p, s * .27, -.12, .2); p.fillStyle = DARK; round(p, s * .27 + .03, -.1, .1) }
  p.strokeStyle = DARK; p.lineWidth = .09; p.lineCap = 'round'; p.beginPath(); p.arc(0, .16, .26, .25, Math.PI - .25); p.stroke(); p.restore()
}
/** A dab of a wet sponge: many small spots, more in the middle; in the same place always the same ones. */
export function sponge(p: Pen, x: number, y: number, colour: string) { const c = chance(x * 1009 + y); p.save(); p.fillStyle = colour; p.globalAlpha = .5; for (let i = 0; i < 26; i++) { const a = c() * 2 * Math.PI, r = c() * 74; round(p, x + r * Math.cos(a), y + r * Math.sin(a), 4 + c() * 11) } p.restore() }
