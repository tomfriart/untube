/** What stands under films and series, their order, and choosing among them. */
import { describe, expect, it } from 'vitest'
import { choices, fits, NONE, readFilter, writeFilter } from '../src/films/filter'
import { bare, howMany, inShort, left, letterOf, linesOf, order, whichNew, whichOne, type Card, type Fresh, type Title } from '../src/films/list'

const title = (name: string, more: Partial<Title> = {}): Title => ({ id: name.length, kind: 'film', title: name, also: [], year: 2001, age: null, poster: '', backdrop: '', genres: [], minutes: null, added: '', videos: 1, seasons: 0, folder: 'films', quality: 0, seen: false, begun: false, ...more })
const names = (all: Title[]) => all.map(t => t.title)

describe('names', () => {
  it('as people sort them: the article does not count, in English and in Dutch', () => {
    const all = ['The Fox', 'Zebra 10', 'De boot', 'Zebra 9', 'Élan', 'Het bos', '9 floors', 'Een tas', 'A kite', 'Dekker', 'Ångström'].map(n => title(n))
    expect(names(order(all, 'name'))).toEqual(['9 floors', 'Ångström', 'De boot', 'Het bos', 'Dekker', 'Élan', 'The Fox', 'A kite', 'Een tas', 'Zebra 9', 'Zebra 10'])
    expect(order(all, 'name').map(letterOf).join('')).toBe('#ABBDEFKTZZ')
  })
  it('a sign or another script stands with the digits', () => { expect(['...and then', '鯨', 'The', 'De'].map(n => letterOf(title(n)))).toEqual(['#', '#', 'T', 'D']) })
  it('other orders', () => {
    const all = [title('B', { year: 1990, added: '2', minutes: 80 }), title('A', { year: 2010, added: '1', minutes: null }), title('C', { year: null, added: '3', minutes: 60 })]
    expect([names(order(all, 'new')), names(order(all, 'year')), names(order(all, 'length'))]).toEqual([['C', 'B', 'A'], ['A', 'B', 'C'], ['C', 'B', 'A']])
  })
  it('as one types them', () => { expect(bare('GARÇON Élan')).toBe('garcon elan') })
})

describe('what stands under it', () => {
  it('a poster', () => {
    expect([inShort(title('A')), inShort(title('A', { minutes: 89 }), true), inShort(title('A', { minutes: null }), true), inShort(title('A', { year: null }))]).toEqual(['2001', '1 h 29 min', '2001', ''])
    expect([1, 3].map(seasons => inShort(title('A', { kind: 'series', seasons, videos: 24 })))).toEqual(['1 season', '3 seasons']); expect([1, 24].map(videos => inShort(title('A', { kind: 'series', videos })))).toEqual(['1 episode', '24 episodes'])
  })
  const card = (more: Partial<Card>): Card => ({ id: 'f1', of: 1, name: 'Tidewatch', kind: 'series', year: 2020, folder: 'series', poster: '', backdrop: '', season: 2, part: '', episode: 4, until: 4, title: 'Kelp', still: 'f1.1', time: 0, duration: 0, ...more })
  it('what one is watching', () => {
    expect(linesOf(card({ time: 1200, duration: 2460 }), true)).toEqual(['Tidewatch', 'Season 2, episode 4, 21 min left']); expect(linesOf(card({}), true)).toEqual(['Tidewatch', 'Season 2, episode 4, next episode'])
    expect(linesOf(card({ kind: 'film', name: 'The ferry', season: null, episode: 0, time: 600, duration: 4800 }), true)).toEqual(['The ferry', '2020, 1 h 10 min left']); expect(linesOf(card({ kind: 'film', name: 'Long', season: null, episode: 2, year: null, time: 5, duration: 0 }))).toEqual(['Long, part 2', ''])
    expect(linesOf(card({ season: null, name: 'Songs', title: 'Wind' }))).toEqual(['Wind', 'Songs']); expect(linesOf(card({ season: null, name: 'Songs', title: 'Wind', time: 30, duration: 180 }), true)).toEqual(['Wind', 'Songs, 2 min left'])
    expect(left({ time: 100, duration: 130 })).toBe('almost done')
  })
  it('which episode', () => { expect([{ season: 1, episode: 3, until: 3 }, { season: 1, episode: 3, until: 4 }, { season: 1, episode: 3, until: 6 }, { season: 0, episode: 2, until: 2 }, { season: null, episode: 2, until: 2 }].map(whichOne)).toEqual(['Season 1, episode 3', 'Season 1, episode 3 and 4', 'Season 1, episode 3 to 6', 'Special 2', '']) })
  it('which are new', () => {
    const fresh = (n: number, ...seasons: [number | null, number, number, boolean?][]): Fresh => ({ id: 1, title: 'T', folder: '', poster: '', backdrop: '', new: n, seasons: seasons.map(([season, from, to, all = false]) => ({ season, from, to, all })) })
    expect([fresh(1, [3, 6, 6]), fresh(2, [2, 1, 2]), fresh(3, [1, 8, 10]), fresh(3, [1, 2, 9]), fresh(8, [2, 1, 8, true]), fresh(1, [2, 1, 1, true]), fresh(9, [1, 1, 4], [2, 1, 5]), fresh(9, [1, 1, 4], [2, 1, 5], [3, 1, 1]), fresh(2, [2, 1, 1], [0, 1, 1]), fresh(4, [null, 1, 4]), fresh(1, [0, 2, 2])].map(whichNew))
      .toEqual(['Season 3, episode 6', 'Season 2, episode 1 and 2', 'Season 1, episode 8 to 10', 'Season 1, 3 episodes', 'Season 2', 'Season 2, episode 1', 'Seasons 1 and 2', 'Seasons 1, 2 and 3', 'Season 2 and specials', '4 episodes', 'Special 2'])
  })
  it('how many', () => { const film = title('A'), one = title('B', { kind: 'series' }); expect([howMany([film], { page: 'films' }), howMany([], { page: 'films' }), howMany([], { page: 'series' }), howMany([one, one], { page: 'folder', folder: 'x' }), howMany([one, film], { page: 'folder', folder: 'x' })]).toEqual(['1 film', '0 films', '0 series', '2 series', '2 films and series']) })
})

describe('choosing', () => {
  const all = [title('Fox', { genres: ['Drama', 'Comedy'], year: 1964, minutes: 80, age: 6, quality: 2160, also: ['De vos'], seen: true }), title('Kite', { genres: ['Drama'], year: 2021, minutes: 110, age: 12, quality: 1080, begun: true }), title('Moon', { genres: ['Science Fiction'], year: 2015, minutes: 150, age: null, quality: 480 }), title('Orbit', { year: null })]
  const by = (more: object, q = '') => names(all.filter(fits({ ...NONE, ...more }, q)))
  it('each of them, and all at once', () => {
    expect([by({}), by({ genre: 'Drama' }), by({ year: '2020' }), by({ year: 'old' }), by({ length: '90' }), by({ length: '120' }), by({ length: 'more' }), by({ age: '6' }), by({ age: '12' }), by({ quality: '2160' }), by({ genre: 'Drama', length: '120' })])
      .toEqual([['Fox', 'Kite', 'Moon', 'Orbit'], ['Fox', 'Kite'], ['Kite'], ['Fox'], ['Fox'], ['Kite'], ['Moon'], ['Fox'], ['Fox', 'Kite'], ['Fox'], ['Kite']])
    expect([by({ seen: 'no' }), by({ seen: 'begun' }), by({ seen: 'yes' })]).toEqual([['Moon', 'Orbit'], ['Kite'], ['Fox']])
  })
  it('by a name, also the one in another language', () => { expect([by({}, ' VOS '), by({}, 'i'), by({ genre: 'Drama' }, 'o')]).toEqual([['Fox'], ['Kite', 'Orbit'], ['Fox']]) })
  it('what there is to choose, and not what holds for all or none', () => {
    const c = choices(all, 2026); expect(c.genre.map(x => [x.name, x.many])).toEqual([['Drama', 2], ['Comedy', 1], ['Science Fiction', 1]]); expect(c.year.map(x => x.name)).toEqual(['2020 and later', '2010 to 2019', 'Before 1970'])
    expect([c.length, c.age, c.quality].map(l => l.map(x => x.name))).toEqual([['Under 90 minutes', '90 minutes to 2 hours', 'Over 2 hours'], ['Up to 6 years', 'Up to 12 years'], ['4K', '1080p', 'Lower']])
    expect(choices([title('A', { quality: 1080, minutes: 80 })])).toEqual({ genre: [], year: [], length: [], age: [], quality: [] })
  })
  it('the address keeps it', () => {
    expect(writeFilter(NONE)).toBe(''); expect(writeFilter({ genre: 'Science Fiction', order: 'new' })).toBe('genre=Science+Fiction&order=new'); expect(readFilter('genre=Science+Fiction&order=new')).toEqual({ ...NONE, genre: 'Science Fiction', order: 'new' }); expect(readFilter('seen=x&order=boat')).toEqual(NONE)
  })
})
