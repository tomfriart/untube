/** Reading a digit that a child wrote: in its own way, crooked, too wide or trembling. */
import { describe, expect, it } from 'vitest'
import { chance } from '../src/games/chance'
import { FORMS, read } from '../src/games/digits'
import type { Road } from '../src/games/roads'

/** As a hand does it: turned a little, wider or narrower, somewhere else, larger or smaller, not quite straight, and with less points where it went fast. */
function byHand(ways: Road[], seed: number, much: number): Road[] {
  const c = chance(seed), some = (n: number) => (c() * 2 - 1) * n * much, turn = some(.16), wide = 1 + some(.3), size = 1 + some(.35), dx = some(.5), dy = some(.4), bend = [some(.05), some(.05), c() * 6, c() * 6] as const
  return ways.map(w => { const sx = some(.05), sy = some(.05); return w.filter((_, i) => i % 3 === 0 || i === w.length - 1).map(([x, y]) => { const a = x * wide + Math.sin(y * 5 + bend[2]) * bend[0] + sx, b = y + Math.sin(x * 5 + bend[3]) * bend[1] + sy; return [(a * Math.cos(turn) - b * Math.sin(turn)) * size + dx + some(.01), (a * Math.sin(turn) + b * Math.cos(turn)) * size + dy + some(.01)] }) })
}
describe('a digit', () => {
  it('is read, in every way in which people write it', () => { FORMS.forEach((forms, d) => forms.forEach((f, i) => expect(read(f), `${d}, way ${i}`).toBe(d))); expect(FORMS.every(f => f.length > 0)).toBe(true) })
  it('also from a neat hand, and almost always from an unsteady one', () => {
    const wrong = { neat: [] as string[], unsteady: [] as string[], none: 0, of: 0 }
    FORMS.forEach((forms, d) => forms.forEach((f, i) => { for (let s = 0; s < 40; s++) { const neat = read(byHand(f, s * 31 + d, .5)); if (neat !== d) wrong.neat.push(`${d}.${i}>${neat}`); const got = read(byHand(f, s * 17 + d, 1)); wrong.of++; if (got === null) wrong.none++; else if (got !== d) wrong.unsteady.push(`${d}.${i}>${got}`) } }))
    if (process.env.SHOW) process.stdout.write(`${JSON.stringify(wrong)}\n`)
    expect(wrong.neat.length / wrong.of).toBeLessThan(.02); expect(wrong.unsteady.length / wrong.of).toBeLessThan(.03); expect(wrong.none / wrong.of).toBeLessThan(.08)
  }, 60_000)
  it('in doubt it is the one that was asked for, but another one stays another one', () => {
    let no = 0, yes = 0, of = 0; FORMS.forEach((forms, d) => forms.forEach(f => { for (let s = 0; s < 8; s++) { const ink = byHand(f, s * 17 + d, 1); of++; if (read(ink, d) !== d) no++; const neat = byHand(f, s * 31 + d, .5); for (let w = 0; w < 10; w++) if (w !== d && !(w + d === 8 && w * d === 7) && read(neat, w) === w) yes++ } }))
    expect(no / of).toBeLessThan(.01); expect(yes / of / 9).toBeLessThan(.01)
  }, 60_000)
  it('is not what a scribble, a dot or half of it is', () => {
    const zigzag: Road = Array.from({ length: 40 }, (_, i) => [(i % 2) * .6, i / 40]), dot: Road = [[.5, .5], [.52, .5]]; expect(read([zigzag])).toBeNull(); expect(read([dot])).toBeNull(); expect(read([])).toBeNull()
    const eight = FORMS[8]![0]!; expect(read(eight.map(r => r.slice(0, Math.floor(r.length * .3))))).not.toBe(8)
  })
})
