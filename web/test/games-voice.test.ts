/** The files with the voice: every letter the games can name is in there, in both languages. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { chance, LEVELS } from '../src/games/chance'
import { linesOf } from '../src/games/lines'
import { first } from '../src/games/PlayFirst'
import { tracing } from '../src/games/PlayTracing'
import { writing } from '../src/games/PlayWriting'
import { WORDS } from '../src/games/words'

const read = (l: 'en' | 'nl') => { const all = readFileSync(`src/games/voice/${l}.voice`), long = all.readUInt32LE(0); return { all, clips: all.subarray(4 + long), index: JSON.parse(all.subarray(4, 4 + long).toString()) as Record<string, [number, number]> } }

describe('the voice in the games', () => {
  for (const l of ['nl', 'en'] as const) it(`has every line in ${l}, each a clip of its own, in a file that is not too large`, () => {
    const { all, clips, index } = read(l)
    expect(linesOf(l).filter(line => !index[line]), 'run scripts/voice.mjs').toEqual([])
    expect(Object.keys(index)).toHaveLength(linesOf(l).length)
    let at = 0
    // A frame of an MP3 begins with eleven bits that are 1; the clips lie after each other.
    for (const [line, [from, long]] of Object.entries(index).sort((a, b) => a[1][0] - b[1][0])) { expect(from, line).toBe(at); expect(long, line).toBeGreaterThan(700); expect((clips[from]! << 8 | clips[from + 1]!) >> 5, line).toBe(0b11111111111); at += long }
    expect(at).toBe(clips.length); expect(all.length).toBeLessThan(2.5e5)
  })
  it('has every letter that a level can begin with', () => {
    for (const language of ['nl', 'en'] as const) {
      const there = new Set(linesOf(language)), named = new Set<string>(), about = { name: 'Zoë', language, pictures: [] }, hear = (letters: string[]) => { for (const l of letters) named.add(l.toUpperCase()) }
      for (let level = 1; level <= LEVELS; level++) for (let seed = 0; seed < 25; seed++) { hear(tracing.letters!(tracing.make(level, chance(seed), about), 0)); hear(writing.letters!(writing.make(level, chance(seed), about), 0)); const round = first.make(level, chance(seed), about); round.asks.forEach((_, i) => hear(first.letters!(round, i))) }
      expect(named.size).toBe(26); expect([...named].filter(l => !there.has(WORDS[language].letter(l)))).toEqual([])
    }
  })
})
