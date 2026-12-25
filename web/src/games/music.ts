import { count, rise, type Chance } from './chance'

export interface Music { voices: number; /** Which voice sings, one after another; 0 is the lowest. */ song: number[]; /** The dots of the tune have the colours of who sings. */ shows: boolean; /** Milliseconds from note to note. */ pace: number }
/** Beginnings of old songs that everybody knows, as notes of the scale. */
const KNOWN = ['01201', '0044554', '22344321', '21012222', '0123444', '4456544', '24421133', '012012343', '445434321']
export const TONES = [262, 294, 330, 349, 392, 440, 494, 523]
/** With fewer voices they are further apart. */
export const toneOf = (voice: number, voices: number) => TONES[voices === 3 ? voice * 2 : voices === 4 ? [0, 2, 4, 7][voice]! : voice]!

export function make(level: number, c: Chance): Music {
  const voices = 3 + Math.floor((level - 1) / 10), n = count(level, 3, 9), known = voices > 5 && level % 2 ? KNOWN.filter(k => k.length === n && [...k].every(v => +v < voices)) : []
  let song = known.length ? [...c.pick(known)].map(Number) : [] as number[]
  while (song.length < n) { const v = c.int(voices); if (v !== song.at(-1) || (v !== song.at(-2) && c() < .3)) song = [...song, v] }
  if (new Set(song).size < 2) song[n - 1] = (song[0]! + 1) % voices
  return { voices, song, shows: level < 24, pace: Math.round(rise(level, 620, 370)) }
}
