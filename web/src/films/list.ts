/** Films and series from folders of the server, as the pages of Cinema show them. */
import { shelves } from '../data/library'
import { count, num, watchTime } from '../lib/format'
import { href, type Place } from '../shell/router'
import { genre } from './genres'
import { msg } from '../lib/words'

export type { Place }
export interface Title {
  id: number; kind: 'film' | 'series'; title: string; /** What it is called as well, as in another language. */ also: string[]; year: number | null; /** From which age; null when nobody says. */ age: number | null
  /** Files with a picture, '' without. */ poster: string; backdrop: string; genres: string[]; minutes: number | null; added: string
  /** How many files: parts of a film, or episodes. */ videos: number; seasons: number; folder: string; /** The last year of a series. */ to?: number; ended?: boolean
  /** How sharp: 2160, 1080, 720 or 480; 0 when nobody looked. */ quality: number; /** One saw all of it, or is in the middle of it. */ seen: boolean; begun: boolean
}
/** Which one of a series, or of the parts of a film. */
export interface Which { id: string; /** null: in no season; 0: the specials. */ season: number | null; /** The folder it is in, when that is no season. */ part: string; episode: number; /** The last, for a file with several. */ until: number; title: string; /** Its picture. */ still: string }
export interface Part extends Which { text: string; date: string; minutes: number | null; /** Where one is, in seconds; 0: not in the middle of it. */ time: number; duration: number; seen: boolean }
export type Opened = Omit<Title, 'videos'> & { /** Those one looks after, and whether they may see it. */ children?: { id: number; name: string; on: boolean }[]; text: string; known: boolean; videos: Part[]; /** Where one goes on. */ go: { id: string; time: number } }
/** What plays with a tap. */
export interface Card extends Which { /** The number of its film or series, and what that is called. */ of: number; name: string; kind: Title['kind']; year: number | null; folder: string; poster: string; backdrop: string; time: number; duration: number }
/** A series with new episodes. */
export interface Fresh { id: number; title: string; folder: string; poster: string; backdrop: string; new: number; seasons: { season: number | null; from: number; to: number; /** Every episode of it is new. */ all: boolean }[] }
export type Row = { is: 'episodes' | 'films' | 'series' | 'short' | 'folder' | 'all'; folder?: string; name?: string; many?: Many } & ({ shows: 'titles'; items: Title[] } | { shows: 'videos'; items: Card[] } | { shows: 'episodes'; items: Fresh[] })
export interface Many { titles: number; videos: number }
export interface Shelf { going: Card[]; rows: Row[]; genres: { name: string; many: number; picture: string }[]; many: { films: number; series: number } | Many }
/** `plays`: the parts of a film, mostly one. */
export interface Found { titles: (Title & { plays?: string[] })[]; videos: Card[] }

/** What is opened from a place stays there, so that Back and the menu know it. */
export const within = (at: Place, id: string | number, start = false) => href({ ...at, id: String(id), ...(start && { start }) })
/** Where a film or series belongs: in its folder when that has a place of its own. */
export const placeFor = ({ kind, folder }: { kind: Title['kind']; folder: string }): Place => shelves.value?.some(s => s.folder === folder) ? { page: 'folder', folder } : { page: kind === 'series' ? 'series' : 'films' }
/** Where otherwise the number of a video stands: this one is a film or an episode. Those of YouTube have 11 characters. */
export const isFilm = (id: string) => /^f[0-9a-f]{20}$/.test(id)
/** What the server is asked for. */
export const asks = (at: Place) => at.page === 'folder' ? `folder=${encodeURIComponent(at.folder)}` : at.page === 'series' ? 'kind=series' : 'kind=film'
export const small = (name: string) => name && `/api/films/pictures/small/${name}`
export const large = (name: string) => `/api/films/pictures/${name}`
export const stillOf = (v: { still: string }) => `/api/films/stills/${v.still}`
/** The one picture for it in a list of videos. */
export const pictureOf = (v: Pick<Card, 'kind' | 'still' | 'backdrop'>) => v.kind === 'film' && v.backdrop ? small(v.backdrop) : stillOf(v)
/** Of which series an episode is, and which one: "Tidewatch, season 1, episode 2". */
export const ofWhat = (f: { series: string } & Pick<Which, 'season' | 'episode' | 'until'>) => [f.series, f.season === null ? '' : whichOne(f).replace(/^S/, 's')].filter(Boolean).join(', ')
/** What a locked phone shows of the one that plays. */
export const onLock = (f: Pick<Card, 'still' | 'backdrop'> & Pick<Which, 'season' | 'episode' | 'until'> & { series: string }) => {
  const still = stillOf(f), wide = f.backdrop ? [small(f.backdrop)] : []
  return { pictures: f.series ? [still, ...wide] : [...wide, still], by: ofWhat(f) }
}

export const films = (x: number) => count(x, msg`film`, msg`films`), series = (x: number) => msg`${num(x)} series`
/** "12 films", or what holds for both. */
export const howMany = (all: readonly Title[], at: Place) => all.length && all.every(t => t.kind === 'series') || (!all.length && at.page === 'series') ? series(all.length) : all.every(t => t.kind === 'film') ? films(all.length) : msg`${num(all.length)} films and series`
const seasons = (x: number) => count(x, msg`season`, msg`seasons`), episodes = (x: number) => count(x, msg`episode`, msg`episodes`)
const years = (t: Pick<Title, 'year' | 'to' | 'ended'>) => !t.year ? '' : t.ended && t.to === t.year ? `${t.year}` : t.ended && t.to ? msg`${t.year} to ${t.to}` : t.to ? msg`since ${t.year}` : `${t.year}`
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** Under a poster. `length`: that is what one looks for. */
export const inShort = (t: Pick<Title, 'kind' | 'minutes' | 'year' | 'seasons' | 'videos'>, length = false) => t.kind === 'film' ? length && t.minutes ? watchTime(t.minutes * 60) : `${t.year ?? ''}` : t.seasons ? seasons(t.seasons) : episodes(t.videos)
/** Under the title on its own page. */
export const inFull = (t: Opened) => [...(t.kind === 'film' ? [t.year, t.minutes && watchTime(t.minutes * 60)] : [years(t), t.seasons > 0 && seasons(t.seasons)]), t.age === 0 ? msg`all ages` : t.age && msg`${t.age} and up`, t.genres.slice(0, 3).map(genre).join(', ')].filter(Boolean).join(', ')

const from = (a: number, b: number) => b > a + 1 ? msg`${a} to ${b}` : b > a ? msg`${a} and ${b}` : `${a}`
/** "Season 2, episode 4". */
export const whichOne = (v: Pick<Which, 'season' | 'episode' | 'until'>) => v.season === null ? '' : `${v.season ? msg`Season ${v.season}, episode` : msg`Special`} ${from(v.episode, v.until)}`
/** "21 min left", for what one is in the middle of. */
export const left = (v: { time: number; duration: number }) => !v.time || !v.duration ? '' : v.duration - v.time < 60 ? msg`almost done` : msg`${watchTime(v.duration - v.time)} left`
/** The two lines under what plays with a tap. `going`: one is watching it, so the next one says that it is. */
export function linesOf(v: Card, going = false): [string, string] {
  const rest = left(v) || (going && v.kind === 'series' ? msg`next episode` : '')
  if (v.kind === 'film') return [v.episode ? msg`${v.name}, part ${v.episode}` : v.name, [v.year, rest].filter(Boolean).join(', ')]
  return v.season === null ? [v.title || v.name, [v.name, rest].filter(Boolean).join(', ')] : [v.name, [whichOne(v), rest].filter(Boolean).join(', ')]
}
/** In one line, where nothing else says which series it is. */
export const fullName = (v: Pick<Card, 'kind' | 'name' | 'title'> & Pick<Which, 'season' | 'episode' | 'until'>) => v.kind === 'film' ? v.name : [v.name, v.title || whichOne(v)].filter(Boolean).join(': ')
/** "Season 2, episode 1 and 2", "Season 3", "Seasons 1, 2 and 3". */
export function whichNew(f: Fresh): string {
  const [one, more] = f.seasons
  if (!one || (one.season === null && !more)) return episodes(f.new)
  if (more) { const all = f.seasons.filter(s => s.season).map(s => s.season!); return all.length < 2 ? all.length ? msg`Season ${all[0]} and specials` : msg`Specials` : msg`Seasons ${all.slice(0, -1).join(', ')} and ${all.at(-1)}` }
  const name = one.season ? msg`Season ${one.season}` : msg`Specials`
  // From the first to the last only when none in between is missing.
  return one.all && f.new > 1 ? name : f.new === 1 || f.new > one.to - one.from ? upper(whichOne({ season: one.season, episode: one.from, until: one.to })) : `${name}, ${episodes(f.new)}`
}

/** As one types it: without accents and capitals. */
export const bare = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export const byName = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }), named = new WeakMap<object, string>(), letters = new WeakMap<Title, string>()
/** The name it stands under: The, A, An, De, Het and Een do not count. */
export function sortName(t: Pick<Title, 'title'>): string { let s = named.get(t); if (s === undefined) named.set(t, s = t.title.replace(/^(the|an?|de|het|een) (?=\S)/i, '')); return s }
export const LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
/** Known once: sorting asks for it again and again. */
export function letterOf(t: Title): string {
  let l = letters.get(t)
  if (l === undefined) { const c = bare(sortName(t).slice(0, 2)).charAt(0).toUpperCase(); letters.set(t, l = c >= 'A' && c <= 'Z' ? c : '#') }
  return l
}
export type Order = 'name' | 'new' | 'year' | 'length'
const place = (t: Title) => letterOf(t) === '#' ? 0 : 1
/** What begins with a digit or a sign stands before the letters, as in the alphabet beside it. */
export const order = (all: readonly Title[], by: Order) => [...all].sort((a, b) => (by === 'new' ? b.added.localeCompare(a.added) : by === 'year' ? (b.year ?? 0) - (a.year ?? 0) : by === 'length' ? (a.minutes ?? 1e4) - (b.minutes ?? 1e4) : place(a) - place(b)) || byName.compare(sortName(a), sortName(b)))

export interface Group { key: string; /** On a button among others. */ short: string; name: string; parts: Part[] }
export const keyOf = (p: Which) => p.season === null ? `-${p.part}` : String(p.season)
/** The seasons of a series, and what is in none. */
export function groupsOf(parts: readonly Part[]): Group[] {
  const all = new Map<string, Group>()
  for (const p of parts) {
    const key = keyOf(p), name = p.season === null ? p.part || msg`Others` : p.season ? msg`Season ${p.season}` : msg`Specials`
    if (!all.has(key)) all.set(key, { key, name, short: p.season ? String(p.season) : name, parts: [] })
    all.get(key)!.parts.push(p)
  }
  return [...all.values()]
}
/** How an episode is called in a list. */
export const partName = (p: Which) => { const x = p.until > p.episode ? msg`${p.episode} and ${p.until}` : `${p.episode}`; return p.season === null ? p.title : p.title ? `${x}. ${p.title}` : msg`Episode ${x}` }
