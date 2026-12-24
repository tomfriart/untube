import { ofChild } from '../kids/looks'
import type { Card } from '../data/me'
import { shapeOf } from '../lib/shapes'
import { hole, KEPT, type Curtain } from '../shell/curtain'
import { calm } from '../theme/calm'
import type { Coat } from './coat'
import { picture } from './drawn'
import type { Kind } from './scatter'

/** A thing of the background: its middle on the screen. */
export interface Lying { kind: Kind; hue: string; size: number; x: number; y: number; turn: number; under?: boolean }
type Who = Pick<Card, 'id' | 'name' | 'shape' | 'tint' | 'photo'> & { role?: Card['role'] }

/** The page of Glass is a picture; the others are one colour. */
function ground(): string {
  const top = [...document.querySelectorAll<HTMLCanvasElement>('[data-ground] .ground canvas')].filter(c => c.style.visibility !== 'hidden').sort((a, b) => Number(b.style.zIndex) - Number(a.style.zIndex))[0]
  return `${top ? `url(${top.toDataURL()}) 0 0 / 100vw 100lvh no-repeat ` : ''}${getComputedStyle(document.documentElement).backgroundColor}`
}

/** Draws the page without its words, over itself, and keeps it for the page that is loaded next (shell/curtain.ts). Only decoration: nobody stays outside because of it. */
export async function close(...what: Parameters<typeof draw>): Promise<void> {
  try { await draw(...what) } catch { try { sessionStorage.removeItem(KEPT) } catch { /* then nothing is kept either */ } }
}
async function draw(door: HTMLElement, who: Who | undefined, coat: Coat | undefined, things: readonly Lying[]): Promise<void> {
  if (!window.drawCurtain) return
  const face = who && (door.querySelector(`.halo[data-who="${who.id}"] > *`) ?? door.querySelector('.halo > *')), from = face ?? door.querySelector('.btn.fill') ?? door, b = from.getBoundingClientRect()
  const child = who?.role === 'child' ? ofChild({ id: who.id, shape: who.shape, tint: who.tint }) : undefined
  const x = b.left + b.width / 2, y = b.top + b.height / 2, r = face ? b.width / 2 : 0, shape = child?.shape ?? (who ? shapeOf(who.shape, who.id * 3) : 'c9')
  const c: Curtain = {
    back: coat?.sf ?? ground(), tint: child?.colour ?? (face ? getComputedStyle(face).backgroundColor : coat?.p ?? getComputedStyle(from).backgroundColor),
    x, y, r, shape, hole: hole(x, y, r, shape, innerWidth, innerHeight), fade: calm.value,
    // The pictures have free space around them, a hundredth part of 12 on each side (drawn.ts).
    things: things.map(t => ({ src: picture(t.kind, t.hue), w: t.size * 1.24, x: t.x - t.size * .62, y: t.y - t.size * .62, turn: t.turn, ...(t.under && { under: true }) })),
  }
  sessionStorage.setItem(KEPT, JSON.stringify(c)) // first: without it nothing would open again
  const box = window.drawCurtain(c)
  // A page that nobody looks at does not move, and would never be done.
  await Promise.race([box.animate?.({ opacity: [0, 1] }, { duration: 200, easing: 'ease-out' }).finished, new Promise(r => setTimeout(r, 400))])
}
