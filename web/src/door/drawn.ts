/** The things in the background as images. A browser draws an image once and then only moves it; a shape on the page itself Firefox draws anew in every frame, and everything waits for that. */
import { SHAPES, type ShapeName } from '../lib/shapes'
import type { Kind } from './scatter'

/** In 100 by 100: filled, drawn with a line, or both, which makes round corners. */
interface Outline { d: string; fill: boolean; line: number }
const dot = (x: number) => `M${x - 11} 50a11 11 0 1 0 22 0a11 11 0 1 0-22 0z`
const corners = (name: ShapeName) => `M${SHAPES[name].slice(8, -1).replaceAll('%', '').split(',').map(p => p.trim()).join('L')}Z`
export function outline(kind: Kind): Outline {
  switch (kind) {
    case 'play': return { d: 'M34 22v56l46-28z', fill: true, line: 12 }
    case 'wave': return { d: 'M10 50q10-26 20 0t20 0 20 0 20 0', fill: false, line: 13 }
    case 'pill': return { d: 'M25 31h50a19 19 0 0 1 0 38h-50a19 19 0 0 1 0-38z', fill: true, line: 0 }
    case 'dots': return { d: dot(16) + dot(50) + dot(84), fill: true, line: 0 }
    case 'half': return { d: 'M7 62a43 43 0 0 1 86 0z', fill: true, line: 12 }
    case 'ring': return { d: corners('c9'), fill: false, line: 13 }
    default: return { d: corners(kind), fill: true, line: 0 }
  }
}

/** As an image. It has free space around it for the width of a line, 12 hundredths, which scatter.css takes away again. */
export function picture(kind: Kind, hue: string): string {
  const { d, fill, line } = outline(kind)
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-12 -12 124 124"><path d="${d}" fill="${fill ? hue : 'none'}"${line ? ` stroke="${hue}" stroke-width="${line}" stroke-linecap="round" stroke-linejoin="round"` : ''}/></svg>`)}`
}
