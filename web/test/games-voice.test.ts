/** The files with the voice: every letter, number, first word, planet and dinosaur the games can say is in there, in both languages. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { chance, LEVELS } from '../src/games/chance'
import { DINOS } from '../src/games/dinos'
import type { Game } from '../src/games/game'
import { linesOf, moreLinesOf } from '../src/games/lines'
import { first } from '../src/games/PlayFirst'
import { tracing } from '../src/games/PlayTracing'
import { numbers, writing } from '../src/games/PlayWriting'
import { PLANETS } from '../src/games/planets'
import { WORDS } from '../src/games/words'

const read = (l: string) => { const all = readFileSync(`src/games/voice/${l}.voice`), long = all.readUInt32LE(0); return { all, clips: all.subarray(4 + long), index: JSON.parse(all.subarray(4, 4 + long).toString()) as Record<string, [number, number]> } }

describe('the voice in the games', () => {
  for (const l of ['nl', 'en'] as const) it.each([[l, linesOf(l), 1.5e6], [`film-${l}`, moreLinesOf.film(l), 1.1e6], [`sky-${l}`, moreLinesOf.sky(l), .6e6]] as const)('has every line in %s, each a clip of its own, in a file that is not too large', (file, lines, most) => {
    const { all, clips, index } = read(file)
    expect(lines.filter(line => !index[line]), 'run scripts/voice.mjs').toEqual([])
    expect(Object.keys(index)).toHaveLength(lines.length)
    let at = 0
    // A frame of an MP3 begins with eleven bits that are 1; the clips lie after each other.
    for (const [line, [from, long]] of Object.entries(index).sort((a, b) => a[1][0] - b[1][0])) { expect(from, line).toBe(at); expect(long, line).toBeGreaterThan(700); expect((clips[from]! << 8 | clips[from + 1]!) >> 5, line).toBe(0b11111111111); at += long }
    expect(at).toBe(clips.length); expect(all.length).toBeLessThan(most)
  })
  it('has everything a level can say: all letters, all numbers to 100, every picture with its letter, all planets and all dinosaurs', () => {
    for (const language of ['nl', 'en'] as const) {
      const w = WORDS[language], there = new Set(linesOf(language)), heard = new Set<string>(), about = { name: 'Zoë', language, pictures: [] }, hear = <R>(game: Game<R>, round: R, turn = 0) => { for (const line of game.says!(round, turn, w)) heard.add(line) }
      for (let level = 1; level <= LEVELS; level++) for (let seed = 0; seed < 25; seed++) { const c = () => chance(seed); hear(tracing, tracing.make(level, c(), about)); hear(writing, writing.make(level, c(), about)); for (const turn of level > 20 ? [0, 1] : [0]) hear(numbers, numbers.make(level, c(), about), turn); const round = first.make(level, c(), about); if (round.feast) { hear(first, round); for (const t of round.feast.food) if (round.feast.letters.includes(w.thing[t][0]!.toLowerCase())) heard.add(w.isFor(w.thing[t][0]!.toLowerCase(), t)) } round.asks.forEach((a, i) => { hear(first, round, i); if (a.letter) heard.add(w.isFor(a.letter, a.thing)) }) }
      for (const p of PLANETS) heard.add(w.planets.is[p]); for (const d of DINOS) heard.add(w.dinos.name[d])
      expect([...heard].filter(l => !there.has(l))).toEqual([]); expect([...heard].filter(l => /^\d+$/.test(l)).length).toBe(100); expect(heard.size).toBe(there.size)
    }
  })
  it('says the letter as a capital, and the word as it is written', () => { expect([WORDS.nl.isFor('n', 'nose'), WORDS.en.isFor('n', 'nose'), WORDS.nl.isFor('i', 'octopus')]).toEqual(['N van neus', 'N is for nose', 'I van inktvis']) })
})
