/** Which films or series one wants to see, as the address of the page keeps it. */
import { genre } from './genres'
import { bare, type Order, type Title } from './list'
import { msg } from '../lib/words'

export interface Filter { /** no: not seen and not begun. */ seen: '' | 'no' | 'begun' | 'yes'; genre: string; /** The first year of ten, or `old`. */ year: string; /** 90: shorter; 120: up to two hours; more. */ length: string; /** At most. */ age: string; quality: string; order: Order }
export const NONE: Filter = { seen: '', genre: '', year: '', length: '', age: '', quality: '', order: 'name' }
export const ORDERS: readonly (readonly [Order, string])[] = [['name', msg`Name`], ['new', msg`Newest here`], ['year', msg`Year`], ['length', msg`Length`]]
/** What it is in order of, in a sentence. */
export const BY: Record<Order, string> = { name: msg`by name`, new: msg`by what is new`, year: msg`by year`, length: msg`by length` }
export const SEEN: readonly (readonly [Filter['seen'], string])[] = [['', msg`Everything`], ['no', msg`Not seen yet`], ['begun', msg`Started`], ['yes', msg`Seen`]]
const LENGTHS: [string, string][] = [['90', msg`Under 90 minutes`], ['120', msg`90 minutes to 2 hours`], ['more', msg`Over 2 hours`]], QUALITIES: [string, string][] = [['2160', '4K'], ['1080', '1080p'], ['720', '720p'], ['480', msg`Lower`]]
const OLD = 1970

export function readFilter(query: string): Filter {
  const q = new URLSearchParams(query), f: Filter = { ...NONE }, one = <T extends string>(all: readonly (readonly [T, string])[], v: string | null) => all.find(([x]) => x === v)?.[0]
  for (const k of ['genre', 'year', 'length', 'age', 'quality'] as const) f[k] = q.get(k) ?? ''
  f.seen = one(SEEN, q.get('seen')) ?? ''; f.order = one(ORDERS, q.get('order')) ?? 'name'
  return f
}
/** Only what is not as it always is. */
export const writeFilter = (f: Partial<Filter>) => new URLSearchParams(Object.entries(f).filter(([k, v]) => v && v !== NONE[k as keyof Filter])).toString()

const decade = (t: Title) => !t.year ? '' : t.year < OLD ? 'old' : String(Math.floor(t.year / 10) * 10)
const lengthOf = (t: Title) => !t.minutes ? '' : t.minutes < 90 ? '90' : t.minutes <= 120 ? '120' : 'more'
const IS: Record<'genre' | 'year' | 'length' | 'age' | 'quality', (t: Title, v: string) => boolean> = {
  genre: (t, v) => t.genres.includes(v), year: (t, v) => decade(t) === v, length: (t, v) => lengthOf(t) === v, age: (t, v) => t.age !== null && t.age <= Number(v), quality: (t, v) => String(t.quality) === v,
}
export type Kind = keyof typeof IS
export const KINDS: readonly (readonly [Kind, string, string])[] = [['genre', msg`Genre`, msg`Every genre`], ['year', msg`Year`, msg`Every year`], ['length', msg`Length`, msg`Every length`], ['age', msg`Age`, msg`Every age`], ['quality', msg`Quality`, msg`Every quality`]]

/** `q`: a part of one of its names. */
export function fits(f: Filter, q = ''): (t: Title) => boolean {
  const on = KINDS.filter(([k]) => f[k]), words = bare(q.trim())
  return t => (!f.seen || (f.seen === 'yes' ? t.seen : f.seen === 'begun' ? t.begun : !t.seen && !t.begun)) && on.every(([k]) => IS[k](t, f[k])) && (!words || [t.title, ...t.also].some(n => bare(n).includes(words)))
}

export interface Choice { value: string; name: string; many: number }
/** What there is to choose among these; nothing where there is only one. */
export function choices(all: readonly Title[], now = new Date().getFullYear()): Record<Kind, Choice[]> {
  const many = (k: Kind, v: string) => all.reduce((sum, t) => sum + (IS[k](t, v) ? 1 : 0), 0)
  const of = (k: Kind, list: [string, string][]) => { const got = list.map(([value, name]) => ({ value, name, many: many(k, value) })).filter(c => c.many); return got.length > 1 ? got : [] }
  const years = [...new Set(all.map(decade))].filter(Boolean).sort((a, b) => a === 'old' ? 1 : b === 'old' ? -1 : +b - +a), last = String(Math.floor(now / 10) * 10)
  return {
    genre: of('genre', [...new Set(all.flatMap(t => t.genres))].map(g => [g, genre(g)])).sort((a, b) => b.many - a.many || a.name.localeCompare(b.name)),
    year: of('year', years.map(y => [y, y === 'old' ? msg`Before ${OLD}` : y === last ? msg`${y} and later` : msg`${y} to ${+y + 9}`])),
    length: of('length', LENGTHS), quality: of('quality', QUALITIES),
    age: of('age', [...new Set(all.map(t => t.age).filter(a => a !== null))].sort((a, b) => a - b).map(a => [String(a), a ? msg`Up to ${a} years` : msg`All ages`])),
  }
}
