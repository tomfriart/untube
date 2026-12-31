import { rise, type Chance } from './chance'
import type { About } from './game'
import { capital } from './letters'
import { DIGITS, ROADS, type Road } from './roads'

/** One after another: a road over the whole sheet, or a digit or letter, which has a sign. */
export interface Sheet { roads: Road[]; sign: string }
export interface Tracing { what: 'road' | 'digit' | 'number' | 'letters' | 'word' | 'name'; sheets: Sheet[]; /** How wide the road is, 1 for the first. */ wide: number }

const ORDER = [...'1742356980'], NUMBERS = ['12', '35', '47', '69', '80'], LETTERS = ['LI', 'TH', 'FE', 'VA', 'XY', 'OC', 'UJ', 'DP', 'MN', 'SB'], MOST = 10
/** From short to long. */
const WORDS = {
  en: ['SUN', 'CAT', 'FISH', 'MOON', 'TREE', 'STAR', 'HOUSE', 'TRAIN', 'APPLE', 'ROBOT', 'FLOWER', 'ROCKET', 'BANANA', 'TURTLE', 'RAINBOW', 'DOLPHIN', 'ELEPHANT', 'BUTTERFLY'],
  nl: ['ZON', 'KAT', 'VIS', 'BOOM', 'MAAN', 'STER', 'HUIS', 'TREIN', 'APPEL', 'BLOEM', 'RAKET', 'BANAAN', 'KIKKER', 'DOLFIJN', 'OLIFANT', 'VLINDER', 'REGENBOOG', 'SCHILDPAD'],
}, FRIEND = { en: 'FRIEND', nl: 'VRIEND' }
const OTHER: Record<string, string> = { ß: 'SS', æ: 'AE', œ: 'OE', ø: 'O', ł: 'L', đ: 'D', þ: 'TH' }

/** A name in the letters that there are roads for; without any it is a friend's. */
export function inCapitals(name: string, language: About['language']) {
  const plain = [...name.toLowerCase()].map(l => OTHER[l] ?? l).join('').normalize('NFD').toUpperCase().replace(/[^A-Z]/g, '').slice(0, MOST)
  return plain || FRIEND[language]
}
const written = (text: string): Sheet[] => [...text].map(sign => ({ sign, roads: DIGITS[sign] ?? capital(sign) }))

export function make(level: number, _: Chance, { name, language, at = level }: About): Tracing {
  const wide = rise(at, .9, .45), own = level === 41 || level === 60
  if (level < 16) return { what: 'road', wide, sheets: (level < 3 ? [level] : [level - 2, level]).map(n => ({ sign: '', roads: ROADS[n - 1]! })) }
  if (level < 26) return { what: 'digit', wide, sheets: written(ORDER[level - 16]!) }
  if (level < 31) return { what: 'number', wide, sheets: written(NUMBERS[level - 26]!) }
  if (level < 41) return { what: 'letters', wide, sheets: written(LETTERS[level - 31]!) }
  return { what: own ? 'name' : 'word', wide, sheets: written(own ? inCapitals(name, language) : WORDS[language][level - 42]!) }
}
