/** In which order the rounds of a game come. A game has sixty of them, in kinds: each kind lies together, from easy to hard. By turns they are never the same thing ten times in a row.
 *  Without anything that has to be there when this runs, so the checks in a browser can read it too. */
import type { GameId } from './list'

const LEVELS = 60
/** The rounds from `first` to `last` are of one kind, which a child meets from the level `from` on. */
export type Kind = readonly [first: number, last: number, from: number]

/** Each kind comes back until the last level, always a little harder: next is the one that waits longest, but not the one of just now, and one of which more than half of the rest is comes in time. */
export function byTurns(...kinds: readonly Kind[]): number[] {
  if (kinds.some(([first], i) => first !== (kinds[i - 1]?.[1] ?? 0) + 1) || kinds.at(-1)?.[1] !== LEVELS) throw new RangeError('not every round once')
  const given = kinds.map(() => 0), order: number[] = []; let last = -1
  const many = (k: number) => kinds[k]![1] - kinds[k]![0] + 1, due = (k: number) => kinds[k]![2] + given[k]! * (LEVELS + 1 - kinds[k]![2]) / many(k)
  for (let level = 1; level <= LEVELS; level++) {
    const left = kinds.map((_, k) => k).filter(k => given[k]! < many(k)), there = left.filter(k => kinds[k]![2] <= level), other = (all: number[]) => all.some(k => k !== last) ? all.filter(k => k !== last) : all
    const large = there.find(k => k !== last && (many(k) - given[k]!) * 2 > LEVELS + 1 - level)
    last = large ?? other(there.length ? there : left).reduce((a, b) => due(b) < due(a) ? b : a); order.push(kinds[last]![0] + given[last]!++)
  }
  return order
}

const tens = (...from: [number, number, number, number, number, number]): Kind[] => from.map((f, i) => [i * 10 + 1, i * 10 + 10, f])
export const KINDS: Partial<Record<GameId, readonly Kind[]>> = {
  // The bottle, a nappy, the bath, what it cries for, porridge, and all of it before bed.
  baby: tens(1, 2, 3, 4, 5, 8),
  // Listening and combing, a bath, being ill, burrs and scratches, a broken leg, and to bed.
  caring: tens(1, 2, 3, 4, 5, 8),
  dentist: tens(1, 2, 3, 4, 6, 12), hairdresser: tens(1, 2, 3, 4, 7, 12), dressing: tens(1, 2, 3, 5, 7, 14), planets: tens(1, 2, 3, 4, 6, 20),
  // Paying with coins of two and five is for later.
  shop: tens(1, 2, 4, 12, 20, 28), pairs: tens(1, 2, 3, 5, 7, 24), hiding: tens(1, 2, 5, 7, 3, 20), music: tens(1, 2, 3, 10, 20, 30),
  // Only stars, and gates with a colour, a shape, a number and a sum.
  racing: [[1, 14, 1], [15, 26, 2], [27, 38, 4], [39, 50, 7], [51, 60, 28]],
  // By colour, what it is, shape, size, two at once; and the last two with more wagons.
  train: [[1, 9, 1], [10, 19, 2], [20, 27, 3], [28, 35, 5], [36, 44, 10], [45, 51, 28], [52, 60, 34]],
  // Roads, digits, numbers, two letters, words; the first and the last word is its own name.
  tracing: [[1, 15, 1], [16, 25, 2], [26, 30, 18], [31, 40, 5], [41, 60, 12]],
  // A letter, the small one alone, by its sound; monsters; the first letter, one inside, the whole word.
  first: [[1, 10, 1], [11, 20, 4], [21, 30, 8], [31, 45, 2], [46, 50, 14], [51, 55, 18], [56, 60, 24]],
  // A pattern, one that goes with the shapes and not with the colours, and counting on.
  next: [[1, 15, 1], [16, 31, 2], [32, 60, 5]],
  counting: [[1, 15, 1], [16, 22, 3], [23, 28, 2], [29, 34, 8], [35, 46, 14], [47, 60, 22]],
  // Choosing the answer, a box one counts on from, writing it, three groups, above ten.
  sums: [[1, 20, 1], [21, 29, 2], [30, 40, 12], [41, 50, 18], [51, 60, 30]],
  // With its lines on the ground, without them, and with stones that do not belong to it.
  building: [[1, 20, 1], [21, 40, 2], [41, 60, 16]],
  // Two pictures, everybody on the stage, behind a curtain, and the hard ones.
  differences: [[1, 30, 1], [31, 40, 2], [41, 50, 5], [51, 60, 26]],
  // Capitals, small letters, joined ones.
  name: [[1, 20, 1], [21, 40, 2], [41, 60, 14]],
}
export const ORDER = Object.fromEntries(Object.entries(KINDS).map(([id, kinds]) => [id, byTurns(...kinds)])) as Partial<Record<GameId, readonly number[]>>
/** Which round a child gets at this level, and at which level a round comes. */
export const roundOf = (id: GameId, level: number) => ORDER[id]?.[level - 1] ?? level
export const levelOf = (id: GameId, round: number) => ORDER[id] ? ORDER[id].indexOf(round) + 1 : round
