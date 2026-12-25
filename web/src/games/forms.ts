/** Flat shapes, each in a box of 100 by 100. */
const star = (points: number, out: number, in_: number, turn = 0) => `M${Array.from({ length: points * 2 }, (_, i) => { const a = (i + turn) * Math.PI / points, r = i % 2 ? in_ : out; return `${(50 + r * Math.sin(a)).toFixed(1)} ${(50 - r * Math.cos(a)).toFixed(1)}` }).join('L')}z`
const even = (corners: number, r = 47, turn = 0) => `M${Array.from({ length: corners }, (_, i) => { const a = (i + turn) * 2 * Math.PI / corners; return `${(50 + r * Math.sin(a)).toFixed(1)} ${(50 - r * Math.cos(a)).toFixed(1)}` }).join('L')}z`
const petals = `M${Array.from({ length: 72 }, (_, i) => { const a = i / 72 * 2 * Math.PI, r = 48 * (1 - .24 * (1 - Math.cos(6 * a)) / 2); return `${(50 + r * Math.sin(a)).toFixed(1)} ${(50 - r * Math.cos(a)).toFixed(1)}` }).join('L')}z`

export const FORM = {
  circle: 'M50 6a44 44 0 1 1 0 88 44 44 0 0 1 0-88z', square: 'M12 12h76v76H12z', triangle: 'M50 10 92 86H8z', star: star(5, 48, 21), heart: 'M50 90C22 68 6 52 6 33 6 12 36 4 50 26 64 4 94 12 94 33c0 19-16 35-44 57z',
  rectangle: 'M6 27h88v46H6z', diamond: 'M50 4 82 50 50 96 18 50z', half: 'M6 72a44 44 0 0 1 88 0z', oval: 'M50 22c27 0 45 12 45 28S77 78 50 78 5 66 5 50s18-28 45-28z', hexagon: even(6, 48, .5),
  moon: 'M66 7C40 6 18 25 18 50s22 44 48 43C48 84 40 68 40 50S48 16 66 7z', cross: 'M36 8h28v28h28v28H64v28H36V64H8V36h28z', drop: 'M50 4c18 26 32 40 32 58a32 32 0 0 1-64 0C18 44 32 30 50 4z', pentagon: even(5),
  trapezoid: 'M28 24h44l24 52H4z', octagon: even(8, 47, .5), flower: petals, star6: star(6, 48, 27), slant: 'M30 26h64L70 74H6z', arrow: 'M50 6 92 48H68v46H32V48H8z',
} as const
export type Form = keyof typeof FORM
/** In the order in which a child meets them. */
export const FORMS = Object.keys(FORM) as Form[]
/** Which look different when they are turned, without becoming another one. */
export const TURNS: readonly Form[] = ['triangle', 'heart', 'half', 'oval', 'rectangle', 'moon', 'drop', 'trapezoid', 'arrow', 'pentagon', 'slant']
/** Those that look like each other, together. */
export const ALIKE: readonly Form[] = ['circle', 'oval', 'octagon', 'hexagon', 'pentagon', 'rectangle', 'square', 'trapezoid', 'slant', 'diamond', 'star', 'star6', 'flower', 'drop', 'heart', 'moon', 'half']
