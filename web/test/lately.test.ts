/** What a child saw last in a game, so that it does not meet the same again and again. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { chance } from '../src/games/chance'
import { toldOf } from '../src/games/Film'
import { FACTS } from '../src/games/dinofilm'
import { DINOS, make, type Dino } from '../src/games/dinos'
import { lately, longAgo, saw } from '../src/games/lately'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

it('those that were never there come first, then those of the longest ago', () => {
  expect(longAgo(['a', 'b', 'c', 'd'], [], 2)).toEqual(['a', 'b']); expect(longAgo(['a', 'b', 'c', 'd'], ['b', 'a'], 3)).toEqual(['c', 'd', 'b']); expect(longAgo(['a', 'b'], ['x', 'a', 'b'], 1)).toEqual(['a']); expect(longAgo(['a'], ['a'], 5)).toEqual(['a'])
})
it('is kept per child and per game, each of them once, the last one last', () => {
  saw(3, 'dinos', ['trex', 'tri']); saw(3, 'dinos', ['spino', 'trex']); saw(4, 'dinos', ['stego']); saw(3, 'planets', ['mars'])
  expect(lately(3, 'dinos')).toEqual(['tri', 'spino', 'trex']); expect(lately(4, 'dinos')).toEqual(['stego']); expect(lately(3, 'planets')).toEqual(['mars']); expect(lately(5, 'dinos')).toEqual([])
})
it('never grows without end', () => { for (let i = 0; i < 300; i++) saw(3, 'dinos', [`x${i}`]); expect(lately(3, 'dinos').length).toBeLessThan(130); expect(lately(3, 'dinos').at(-1)).toBe('x299') })
it('something else was kept there, or nothing can be kept: then by chance, without an error', () => {
  for (const wrong of ['5', '{"3":5}', '{"3":{"dinos":"trex"}}', '{"3":{"dinos":[1]}}', 'x', 'null', '[]']) { localStorage.setItem('kids_lately', wrong); expect(lately(3, 'dinos'), wrong).toEqual([]); saw(3, 'dinos', ['trex']); expect(lately(3, 'dinos'), wrong).toEqual(['trex']) }
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') }); expect(() => saw(3, 'dinos', ['tri'])).not.toThrow()
})

it('level after level others come: nobody is there twice as long as somebody was not there at all', () => {
  for (let turn = 0; turn < 12; turn++) {
    const met: Dino[] = []; let before: Dino[] = []
    for (let level = 1; level <= 24; level++) {
      const r = make(level, chance(level * 7919 + turn), { lately: met }), where = `turn ${turn}, level ${level}, ${r.kind}`
      if (['sand', 'shadow', 'eggs', 'eat', 'half'].includes(r.kind) && before.length + r.shown.length <= DINOS.length) for (const d of r.shown) expect(before, where).not.toContain(d)
      for (const d of r.shown) { if (met.includes(d)) met.splice(met.indexOf(d), 1); met.push(d) } before = r.shown
      if (level === 12) expect(new Set(met).size, where).toBe(DINOS.length)
    }
  }
})
it('of a film another thing is left out each time, also after the app was closed', () => {
  for (const d of DINOS) { const out: string[] = []; for (let n = 0; n < 5; n++) { const { told, left } = toldOf<string>(d, FACTS[d], lately(3, 'dinos.left')); expect(told, d).toHaveLength(3); expect(told, d).not.toContain(left); expect(told, d).toEqual((FACTS[d] as readonly string[]).filter(f => f !== left)); saw(3, 'dinos.left', [`${d}.${left}`]); out.push(left) } expect(new Set(out).size, d).toBe(4); expect(out[4]).toBe(out[0]) }
})
