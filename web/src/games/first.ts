/** A letter and its word: which picture begins with it, which letter a word misses, and in the end the whole word. */
import type { Chance } from './chance'
import type { About } from './game'
import { MORE, THINGS, type ThingName } from './things'
import { WORDS } from './words'

export interface Ask {
  thing: ThingName; word: string
  /** One of them begins with this letter. */
  letter?: string; pictures?: ThingName[]
  /** These places of the word are empty, and are filled from these letters. */
  gaps?: number[]; choices?: string[]
}
/** Monsters with a letter each, and what lies before them: some of it nobody eats. */
export interface Feast { letters: string[]; food: ThingName[] }
export interface First { /** The letter, the small one alone, by its sound alone; the first letter, another one, the whole word; and monsters. */ what: 'letter' | 'small' | 'sound' | 'first' | 'inside' | 'word' | 'monster'; asks: Ask[]; feast?: Feast }

/** Of each kind the first round; of the last three there are half as many, each a larger step. */
const WHAT = [['letter', 1], ['small', 11], ['sound', 21], ['monster', 31], ['first', 46], ['inside', 51], ['word', 56]] as const
/** Of each five rounds with monsters how much each of them eats, and how much is for nobody. */
const EATS = [[2, 3, 3, 4, 4], [2, 2, 3, 3, 4], [2, 2, 2, 3, 3]], NOBODY = [[2, 2, 3, 3, 4], [1, 1, 1, 2, 2], [0, 1, 1, 0, 1]]
/** They sound the same, or almost. */
export const CONFUSED = ['ckq', 'sz', 'vfw', 'dt', 'bp', 'iyj', 'gj', 'ei', 'ou']
/** Of these the first letter says something else than what one hears, or people call it differently: not without their word. */
const UNCLEAR: Record<About['language'], ThingName[]> = { en: ['shirt', 'shoe', 'owl', 'whale', 'jug', 'block', 'cup', 'car', 'cat', 'cactus', 'pan'], nl: ['car', 'egg', 'owl', 'cactus', 'duck', 'strawberry', 'jug', 'block', 'cup', 'shoe', 'kite'] }
/** Look alike. */
const ALIKE = ['bdpq', 'mnuhr', 'ceo', 'ijl', 'vwyx', 'ft', 'agq', 'sz', 'kh'], ABC = [...'abcdefghijklmnopqrstuvwxyz']
const like = (l: string) => ABC.filter(x => x !== l && ALIKE.some(a => a.includes(x) && a.includes(l)))

const alike = (a: string, b: string) => a === b || CONFUSED.some(x => x.includes(a) && x.includes(b))
function feastOf(step: number, c: Chance, language: About['language']): Feast {
  const many = 1 + Math.floor(step / 5), each = EATS[many - 1]![step % 5]!, firstOf = (t: ThingName) => WORDS[language].thing[t][0]!.toLowerCase(), clear = c.mix([...THINGS, ...MORE].filter(t => !UNCLEAR[language].includes(t)))
  const of = (l: string) => clear.filter(t => firstOf(t) === l), letters: string[] = []
  // Those with enough to eat first; with three of them there may be a little less.
  for (const least of [each, 2]) for (const l of c.mix(ABC)) if (letters.length < many && of(l).length >= least && !letters.some(x => alike(x, l))) letters.push(l)
  return { letters, food: c.mix([...letters.flatMap(l => of(l).slice(0, each)), ...clear.filter(t => !letters.some(l => alike(l, firstOf(t)))).slice(0, NOBODY[many - 1]![step % 5]!)]) }
}

export function make(level: number, c: Chance, { language, at = level }: About): First {
  const [what, from] = WHAT.findLast(([, from]) => level >= from)!, k = from > 45 ? (level - from) * 2 + 1 : level - from
  if (what === 'monster') return { what, asks: [], feast: feastOf(k, c, language) }
  const wordOf = (t: ThingName) => WORDS[language].thing[t].toLowerCase(), all = [...THINGS, ...MORE], known = what === 'sound' ? all.filter(t => !UNCLEAR[language].includes(t)) : all
  const asks: Ask[] = [], used = new Set<string>(), n = at < 5 ? 2 : what === 'word' ? 3 : k < 5 ? 3 : 4
  // Not the same letter or word twice in a level.
  const next = (from: ThingName[], sign: (t: ThingName) => string) => { const fresh = from.filter(t => !asks.some(a => a.thing === t)), thing = c.pick(fresh.some(t => !used.has(sign(t))) ? fresh.filter(t => !used.has(sign(t))) : fresh); used.add(sign(thing)); return thing }
  while (asks.length < n) {
    if (what === 'letter' || what === 'small' || what === 'sound') {
      const thing = next(known, t => wordOf(t)[0]!), letter = wordOf(thing)[0]!, many = { letter: k < 4 ? 3 : 4, small: k < 5 ? 4 : 6, sound: k < 3 ? 3 : k < 7 ? 4 : 6 }[what]
      const others = c.mix(known.filter(t => { const l = wordOf(t)[0]!; return l !== letter && (what !== 'sound' || !CONFUSED.some(x => x.includes(l) && x.includes(letter))) })), close = what === 'letter' ? [] : others.filter(t => like(letter).includes(wordOf(t)[0]!)).slice(0, 2)
      // All of them with another first letter, as long as there are.
      const found: ThingName[] = [...close]; for (const t of others) if (found.length < many - 1 && !found.some(f => wordOf(f)[0] === wordOf(t)[0])) found.push(t)
      asks.push({ thing, word: wordOf(thing), letter, pictures: c.mix([thing, ...found.slice(0, many - 1)]) })
    } else {
      const long = what === 'word' ? [3 + Math.floor(k / 3), 4 + Math.floor(k / 2.6)] : [3, 5 + Math.floor(k / 2)], fits = known.filter(t => { const l = wordOf(t).length; return l >= Math.min(long[0]!, 5) && l <= long[1]! }), thing = next(fits, t => t), word = wordOf(thing), places = [...word].map((_, i) => i)
      const gaps = what === 'first' ? [0] : what === 'word' ? places : [k < 5 ? word.length - 1 : c.pick(places.slice(1, -1))], right = gaps.map(i => word[i]!), extra = what === 'word' ? k < 4 ? 0 : k < 8 ? 1 : 2 : k < 5 ? 3 : 5
      const wrong = [...c.mix(like(right[0]!)), ...c.mix(ABC)].filter((l, i, a) => !right.includes(l) && a.indexOf(l) === i)
      asks.push({ thing, word, gaps, choices: c.mix([...right, ...wrong.slice(0, extra)]) })
    }
  }
  return { what, asks }
}
