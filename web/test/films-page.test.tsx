/** Cinema: its tabs with their rows, everything there is, and the page of one film or series. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { choose } from './choose'
import { card, FRESH, GOING, heading, HOME, KELP, NIGHT, open, part, ROBIN, SHELF, TIDE, title, TRAIN, WATCH } from './cinema'
import { href, parse } from '../src/shell/router'

beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
const menu = () => within(screen.getByRole('navigation', { name: 'Main' })), tabs = () => within(screen.getByRole('navigation', { name: 'Cinema' }))
const row = (name: string) => screen.findByRole('region', { name }), link = (name: string | RegExp) => screen.getByRole('link', { name })
const pick = async (of: string, item: string) => { await userEvent.click(screen.getByRole('button', { name: of })); await userEvent.click(within(await screen.findByRole('menu')).getByText(item)) }
const posters = () => [...document.querySelectorAll('.ci-many strong')].map(e => e.textContent)

describe('addresses', () => {
  it.each([
    ['#cinema', { page: 'cinema' }], ['#films', { page: 'films' }], ['#films/3', { page: 'films', id: '3' }], ['#series/f2', { page: 'series', id: 'f2' }], ['#films/f2?start', { page: 'films', id: 'f2', start: true }],
    ['#films/all', { page: 'films', all: '' }], ['#films/all?genre=Drama', { page: 'films', all: 'genre=Drama' }], ['#series/f2?shuffle=41', { page: 'series', id: 'f2', mix: 41 }], ['#folder/Old%20%26%20new/f2', { page: 'folder', folder: 'Old & new', id: 'f2' }], ['#folder/children/all?seen=no', { page: 'folder', folder: 'children', all: 'seen=no' }],
  ] as const)('%s', (hash, route) => { expect(parse(hash)).toEqual(route); expect(href(route)).toBe(hash) })
})

describe('the way there', () => {
  it('one entry in the menu, for all of it', async () => {
    await open('#series/3', { shelves: SHELF }); await heading('Tidewatch'); const names = menu().getAllByRole('link').map(a => a.textContent)
    expect(names.filter(n => ['Cinema', 'Films', 'Series', 'Kids videos'].includes(n!))).toEqual(['Cinema']); expect(menu().getAllByRole('link', { current: 'page' }).map(a => a.getAttribute('href'))).toEqual(['#cinema'])
  })
  it('one line in the library on a phone, and the bar at the bottom as it was', async () => { await open('#library', { phone: true, shelves: SHELF }); expect([...document.querySelectorAll('.lib > ul a')].map(a => [a.querySelector('.t1')!.textContent, a.getAttribute('href')])).toEqual([['Cinema', '#cinema'], ['Rejected', '#rejected']]) })
  it('and for a person alone, while nobody signs in', async () => {
    await open('#series/3', { who: null, shelves: SHELF }); await heading('Tidewatch'); expect(menu().getAllByRole('link', { current: 'page' }).map(a => [a.textContent, a.getAttribute('href')])).toEqual([['Cinema', '#cinema']])
    location.hash = '#cinema'; await row('New films'); expect(tabs().getAllByRole('link').map(a => a.textContent)).toEqual(['Home', 'Films', 'Series', 'Kids videos'])
  })
  it('for a person alone on a phone', async () => { await open('#library', { who: null, phone: true }); expect(document.querySelector('.lib > ul a')).toHaveAttribute('href', '#cinema') })
  it.each([['without folders', { ...ROBIN, films: undefined }], ['for a member', { ...ROBIN, role: 'member', films: undefined }]])('nowhere %s', async (_, who) => { await open('#library', { who }); expect(document.querySelector('a[href="#cinema"]')).toBeNull() })
})

describe('home', () => {
  it('has tabs for the films, the series, and the folders with a place of their own', async () => {
    await open('#cinema', { shelves: SHELF }); await row('New films'); expect(tabs().getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([['Home', '#cinema'], ['Films', '#films'], ['Series', '#series'], ['Kids videos', '#folder/children']])
    expect(tabs().getByRole('link', { current: 'page' })).toHaveTextContent('Home'); expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cinema')
  })
  it('what one is watching goes on with a tap', async () => {
    await open(); const going = within(await row('Continue watching')); expect(going.getByRole('link', { name: 'Play Tidewatch, Season 1, episode 2, 21 min left' })).toHaveAttribute('href', '#series/f2'); expect(going.getByRole('link', { name: 'Play The night train, 2019, 1 h 42 min left' })).toHaveAttribute('href', '#films/f1'); expect(document.querySelectorAll('.at')).toHaveLength(2)
  })
  it('its name opens the series or the film, where the picture plays', async () => {
    await open(); const going = within(await row('Continue watching')), names = () => going.getAllByRole('link').filter(a => !a.querySelector('.th')); expect(names().map(a => [a.textContent, a.getAttribute('href')])).toEqual([['Tidewatch Season 1, episode 2, 21 min left', '#series/3'], ['The night train 2019, 1 h 42 min left', '#films/1']])
    await userEvent.click(names()[0]!); await waitFor(() => expect(location.hash).toBe('#series/3')); await heading('Tidewatch')
  })
  it('from the beginning, seen, or out of the row', async () => {
    const s = await open(); await row('Continue watching'); await pick('More for Tidewatch', 'Mark as seen'); await waitFor(() => expect(s.sent('PUT', '/api/films/seen').map(c => c.body)).toEqual([{ videos: ['f2'], on: true }])); await waitFor(() => expect(s.sent('GET', '/api/films/home')).toHaveLength(2))
    await pick('More for Tidewatch', 'Remove from this row'); await waitFor(() => expect(s.sent('DELETE', '/api/films/going/3')).toHaveLength(1)); await pick('More for Tidewatch', 'All episodes'); await waitFor(() => expect(location.hash).toBe('#series/3'))
  })
  it('begins again when asked', async () => { await open(); await row('Continue watching'); await pick('More for The night train', 'From the beginning'); await waitFor(() => expect(location.hash).toBe('#films/f1?start')) })
  it('new episodes, one card for a series', async () => {
    await open(); const news = within(await row('New episodes')); expect(news.getByRole('link', { name: /Tidewatch/ })).toHaveAttribute('href', '#series/3'); expect(news.getByRole('link', { name: /Tidewatch/ })).toHaveTextContent('2 newTidewatch Season 2, episode 1 and 2')
    expect(news.getByRole('link', { name: 'New episodes: All series' })).toHaveAttribute('href', '#series/all')
  })
  it('new films and what is new in a folder, each with the way to all of it', async () => {
    await open('#cinema', { shelves: SHELF }); const films = within(await row('New films')); expect(films.getAllByRole('link').map(a => a.getAttribute('href'))).toEqual(['#films/all', '#films/2', '#films/1']); expect(films.getByText('Seen')).toBeInTheDocument()
    const own = within(await row('New in Kids videos')); expect(own.getByRole('link', { name: 'New in Kids videos: All 3 series' })).toHaveAttribute('href', '#folder/children/all'); expect(own.getByRole('link', { name: 'Play Wind, Songs' })).toHaveAttribute('href', '#folder/children/f9')
  })
  it('another picture where one is missing, and in the end its name', async () => {
    await open(); const one = within(await row('New films')).getByRole('link', { name: /night train/ }); expect(one.querySelector('img')).toHaveAttribute('src', '/api/films/pictures/small/w500-1.jpg'); fireEvent.error(one.querySelector('img')!); expect(one.querySelector('img')).toBeNull(); expect(one.querySelector('.ci-name')).toHaveTextContent('The night train')
    const going = within(await row('Continue watching')).getAllByRole('link')[0]!, src = () => going.querySelector('img')?.getAttribute('src'), seen = [src()]; for (let i = 0; i < 3; i++) { fireEvent.error(going.querySelector('img')!); seen.push(src()) }
    expect(seen).toEqual(['/api/films/stills/f2.1', '/api/films/pictures/small/w1280-1.jpg', '/api/films/pictures/small/w500-1.jpg', undefined])
  })
  it('says where the folders are chosen when there is nothing', async () => { await open('#cinema', { answers: { 'GET /api/films/home': () => ({ going: [], rows: [], genres: [], many: { films: 0, series: 0 } }) } }); await screen.findByText(/Nothing here yet/); expect(link('Admin, Cinema')).toHaveAttribute('href', '#admin/films') })
})

describe('the other tabs', () => {
  const FILMS = { going: [GOING[1]], genres: [{ name: 'Drama', many: 410, picture: 'w1280-1.jpg' }, { name: 'Comedy', many: 1, picture: '' }], many: { films: 1204, series: 186 }, rows: [{ is: 'films', shows: 'titles', items: [KELP] }, { is: 'short', shows: 'titles', items: [KELP] }] }
  it('films', async () => {
    const s = await open('#films', { answers: { 'GET /api/films/home': () => FILMS } }); await row('Recently added'); expect(s.sent('GET', '/api/films/home')[0]!.query).toEqual({ tab: 'films' }); expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Films')
    expect(link('All 1,204 films')).toHaveAttribute('href', '#films/all'); expect(link('Recently added: Show all')).toHaveAttribute('href', '#films/all?order=new'); expect(link('Not seen yet, under 90 minutes: Show all')).toHaveAttribute('href', '#films/all?seen=no&length=90')
    expect(within(await row('Not seen yet, under 90 minutes')).getByRole('link', { name: /kelp/ })).toHaveTextContent('1 h 20 min'); expect(within(await row('By genre')).getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([['Drama 410 films', '#films/all?genre=Drama'], ['Comedy 1 film', '#films/all?genre=Comedy']])
  })
  it('series', async () => { await open('#series', { answers: { 'GET /api/films/home': () => ({ ...HOME, rows: [{ is: 'episodes', shows: 'episodes', items: [FRESH] }, { is: 'series', shows: 'titles', items: [TIDE] }] }) } }); await row('New series'); expect(link('All 186 series')).toHaveAttribute('href', '#series/all'); expect(screen.queryByRole('link', { name: 'New episodes: All series' })).toBeNull(); expect(link('New series: Show all')).toHaveAttribute('href', '#series/all?order=new') })
  it('a folder', async () => {
    const s = await open('#folder/children', { shelves: SHELF, answers: { 'GET /api/films/home': () => ({ going: [], genres: [], many: { titles: 24, videos: 300 }, rows: [{ is: 'folder', shows: 'videos', folder: 'children', name: 'Kids videos', items: [card('f9', 'Songs', { kind: 'series', folder: 'children', title: 'Wind' })] }] }) } })
    await row('Recently added'); expect(s.sent('GET', '/api/films/home')[0]!.query).toEqual({ folder: 'children' }); expect(link('All 24 series')).toHaveAttribute('href', '#folder/children/all'); expect(tabs().getByRole('link', { current: 'page' })).toHaveTextContent('Kids videos'); expect(document.title).toContain('Kids videos')
  })
  it('something for who can not choose', async () => {
    const s = await open('#films', { answers: { 'GET /api/films/home': () => FILMS, 'GET /api/films/any': () => TRAIN } }); await row('Recently added'); await userEvent.click(screen.getByRole('button', { name: 'Surprise me' })); await heading('The night train'); expect(location.hash).toBe('#films/1'); expect(s.sent('GET', '/api/films/any')[0]!.query).toEqual({ kind: 'film' })
  })
})

describe('looking for one', () => {
  const FOUND = { titles: [TIDE], videos: [card('f9', 'Songs', { kind: 'series', folder: 'children', title: 'Wind' })] }
  it('films, series and videos', async () => {
    const s = await open('#cinema', { answers: { 'GET /api/films/find': () => FOUND } }); await row('New films'); await userEvent.type(screen.getByRole('textbox', { name: 'Find a film or series' }), 'ti'); const hits = within(await screen.findByRole('list', { name: 'Films and series' }))
    expect(hits.getByRole('link', { name: /Tidewatch/ })).toHaveAttribute('href', '#series/3'); expect(s.sent('GET', '/api/films/find').at(-1)!.query).toEqual({ q: 'ti' }); expect(within(screen.getByRole('region', { name: 'Videos' })).getByRole('link', { name: /^Play Wind/ })).toHaveAttribute('href', '#films/f9'.replace('films', 'series')); expect(screen.queryByRole('region', { name: 'New films' })).toBeNull()
  })
  it('nothing with that name', async () => { await open('#cinema', { answers: { 'GET /api/films/find': () => ({ titles: [], videos: [] }) } }); await row('New films'); await userEvent.type(screen.getByRole('textbox'), 'zz'); await screen.findByText('Nothing with this name.') })
  it('behind a button on a phone', async () => {
    await open('#cinema', { phone: true, answers: { 'GET /api/films/find': () => FOUND } }); await heading('Cinema'); expect(screen.queryByRole('textbox')).toBeNull(); await userEvent.click(screen.getByRole('button', { name: 'Find a film or series' })); await userEvent.type(screen.getByRole('textbox'), 'ti'); await screen.findByRole('list', { name: 'Films and series' })
    await userEvent.click(screen.getByRole('button', { name: 'Close the search' })); await row('New films'); expect(screen.queryByRole('textbox')).toBeNull()
  })
})

describe('everything', () => {
  const MANY = [title(1, 'The night train', { genres: ['Drama'], year: 1964, minutes: 100, quality: 2160 }), title(2, 'A kelp forest', { genres: ['Documentary'], year: 2021, minutes: 80, seen: true, added: '2026-03-01' }), title(4, '9 lives', { genres: ['Drama', 'Comedy'], year: 2012, minutes: 130 }), title(5, 'De boot', { genres: ['Drama'], year: 2013, minutes: 85, begun: true })]
  const all = (hash = '#films/all', more = {}) => open(hash, { answers: { 'GET /api/films/titles': () => MANY }, ...more }), ready = () => screen.findByRole('list', { name: 'All films' })
  it('by name, without counting the article, and how many there are', async () => { const s = await all(); await ready(); expect(posters()).toEqual(['9 lives', 'De boot', 'A kelp forest', 'The night train']); expect(screen.getByRole('heading', { level: 1, name: /All films/ })).toBeInTheDocument(); screen.getByText('4 films'); expect(s.sent('GET', '/api/films/titles')[0]!.query).toEqual({ kind: 'film' }) })
  it('filters stand in the address, and Back does not go through each of them', async () => {
    await all(); await ready(); const long = history.length; await pick('Genre', 'Drama'); expect(posters()).toEqual(['9 lives', 'De boot', 'The night train']); expect(location.hash).toBe('#films/all?genre=Drama'); screen.getByText('3 films')
    await userEvent.click(screen.getByRole('button', { name: 'Not seen yet' })); expect(posters()).toEqual(['9 lives', 'The night train']); expect(screen.getByRole('button', { name: 'Not seen yet' })).toHaveAttribute('aria-pressed', 'true'); expect(history.length).toBe(long); await pick('Genre: Drama', 'Every genre'); expect(location.hash).toBe('#films/all?seen=no')
  })
  it('an address with filters', async () => { await all('#films/all?seen=no&length=120&order=year'); await ready(); expect(posters()).toEqual(['The night train']); expect(screen.getByRole('button', { name: 'Length: 90 minutes to 2 hours' })).toBeInTheDocument() })
  it('in another order, without the alphabet', async () => { await all(); await ready(); screen.getByRole('navigation', { name: 'Letters' }); await choose(screen.getByRole('combobox', { name: 'Order' }), 'Newest here'); expect(posters()[0]).toBe('A kelp forest'); expect(screen.queryByRole('navigation', { name: 'Letters' })).toBeNull(); expect(location.hash).toBe('#films/all?order=new') })
  it('by a part of the name', async () => { await all(); await ready(); await userEvent.type(screen.getByRole('textbox', { name: 'Find a film' }), 'BOO'); await waitFor(() => expect(posters()).toEqual(['De boot'])) })
  it('nothing fits: back to everything', async () => { await all('#films/all?genre=Western'); await screen.findByText(/Nothing fits/); await userEvent.click(screen.getByRole('button', { name: 'Show everything' })); await ready(); expect(location.hash).toBe('#films/all') })
  it('letters that nothing begins with can not be chosen', async () => {
    await all(); await ready(); const letters = within(screen.getByRole('navigation', { name: 'Letters' })); expect(letters.getAllByRole('button')).toHaveLength(27); expect(letters.getAllByRole('button').filter(b => !(b as HTMLButtonElement).disabled).map(b => b.textContent)).toEqual(['#', 'B', 'K', 'N'])
    const seen: string[] = []; Element.prototype.scrollIntoView = function () { seen.push(this.querySelector('strong')!.textContent!) }; await userEvent.click(letters.getByRole('button', { name: 'K' })); expect(seen).toEqual(['A kelp forest']); expect(letters.getByRole('button', { name: 'K' })).toHaveAttribute('aria-current', 'true')
  })
  it('a finger over the letters shows which one, and goes to the nearest that has something', async () => {
    await all('#films/all', { phone: true }); await ready(); const bar = screen.getByRole('navigation', { name: 'Letters' }), seen: string[] = []; Element.prototype.scrollIntoView = function () { seen.push(this.querySelector('strong')!.textContent!) }
    bar.getBoundingClientRect = () => ({ top: 0, height: 270, left: 0, right: 20, bottom: 270, width: 20, x: 0, y: 0, toJSON() {} }); const at = (type: string, y: number) => act(() => { bar.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, clientY: y }), { pointerType: 'touch', pointerId: 1 })) })
    at('pointerdown', 35); expect(document.querySelector('.ci-bubble')).toHaveTextContent('B'); at('pointermove', 100); expect(document.querySelector('.ci-bubble')).toHaveTextContent('K'); at('pointerup', 100); expect(document.querySelector('.ci-bubble')).toBeNull(); expect(seen).toEqual(['De boot', 'A kelp forest'])
  })
  it('on a phone the filters come from below, and nothing changes before one says so', async () => {
    await all('#films/all', { phone: true }); await ready(); screen.getByText('4 films, by name'); await userEvent.click(screen.getByRole('button', { name: 'Filter and order' })); const sheet = within(screen.getByRole('dialog', { name: 'Filter and order' })); await userEvent.click(sheet.getByRole('radio', { name: 'Drama' })); await userEvent.click(sheet.getByRole('radio', { name: 'Not seen yet' }))
    expect(location.hash).toBe('#films/all'); await userEvent.click(sheet.getByRole('button', { name: 'Show 2 films' })); await waitFor(() => expect(location.hash).toBe('#films/all?seen=no&genre=Drama')); expect(screen.getByText('2 films, not seen yet, Drama, by name')).toBeInTheDocument(); expect(posters()).toEqual(['9 lives', 'The night train'])
    await userEvent.click(screen.getByRole('button', { name: 'Filter and order' })); await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear' })); await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Show 4 films' })); await waitFor(() => expect(location.hash).toBe('#films/all'))
  })
  it('a surprise from what is left', async () => { await all('#films/all?genre=Documentary'); await ready(); await userEvent.click(screen.getByRole('button', { name: 'Surprise me' })); await waitFor(() => expect(location.hash).toBe('#films/2')) })
  it('and first one that nobody saw or began', async () => { await all(); await ready(); vi.spyOn(Math, 'random').mockReturnValue(.6); await userEvent.click(screen.getByRole('button', { name: 'Surprise me' })); vi.restoreAllMocks(); await waitFor(() => expect(location.hash).toBe('#films/1')) })
  it('of a thousand only what is near the screen', async () => {
    const box = Element.prototype.getBoundingClientRect, style = window.getComputedStyle; Element.prototype.getBoundingClientRect = function () { return this.tagName === 'LI' ? { ...box.call(this), height: 280 } as DOMRect : this.matches('.ci-many') ? { top: -this.closest('.page')!.scrollTop } as DOMRect : box.call(this) }; vi.spyOn(window, 'getComputedStyle').mockImplementation((e: Element) => new Proxy(style.call(window, e), { get: (s, k) => k === 'gridTemplateColumns' ? '1px 1px 1px 1px' : k === 'rowGap' ? '20px' : typeof s[k as never] === 'function' ? (s[k as never] as unknown as () => void).bind(s) : s[k as never] }) as never)
    try {
      const lots = Array.from({ length: 1000 }, (_, i) => title(i + 1, `${String.fromCharCode(65 + Math.floor(i / 40))} film ${i}`)); await open('#films/all', { answers: { 'GET /api/films/titles': () => lots } }); const list = await ready(), page = list.closest('.page')!
      expect(list.children.length).toBeLessThan(50); expect(list.children[0]).toHaveAttribute('aria-posinset', '1'); expect(list.children[0]).toHaveAttribute('aria-setsize', '1000'); await userEvent.click(within(screen.getByRole('navigation', { name: 'Letters' })).getByRole('button', { name: 'K' }))
      expect(page.scrollTop).toBe(100 * 300 - 12); expect(posters()).toContain('K film 400'); expect(list.children.length).toBeLessThan(50); expect(parseFloat(list.style.paddingTop) + parseFloat(list.style.paddingBottom) + list.children.length / 4 * 300).toBe(250 * 300)
    } finally { Element.prototype.getBoundingClientRect = box; vi.restoreAllMocks() }
  })
})

describe('one film or series', () => {
  it('a film', async () => {
    await open('#films/1', { answers: { 'GET /api/films/title/1': () => ({ ...NIGHT, backdrop: 'w1280-a.jpg' }) } }); await heading('The night train'); screen.getByText('A train leaves.'); screen.getByText('2019, 1 h 52 min, 12 and up, Drama'); expect(link('Play')).toHaveAttribute('href', '#films/f1'); expect(screen.queryByRole('link', { name: 'From the beginning' })).toBeNull(); expect(document.querySelector('.drop img')).toHaveAttribute('src', '/api/films/pictures/w1280-a.jpg')
  })
  it('one that was begun', async () => { const s = await open('#films/1', { answers: { 'GET /api/films/title/1': () => ({ ...NIGHT, begun: true, videos: [part('f1', null, 0, '', { time: 600, duration: 6720 })], go: { id: 'f1', time: 600 } }) } }); expect(await screen.findByRole('link', { name: 'Continue, 1 h 42 min left' })).toHaveAttribute('href', '#films/f1'); expect(link('From the beginning')).toHaveAttribute('href', '#films/f1?start'); await userEvent.click(screen.getByRole('button', { name: 'Seen' })); await waitFor(() => expect(s.sent('PUT', '/api/films/seen')[0]!.body).toEqual({ videos: ['f1'], on: true })); await waitFor(() => expect(s.sent('GET', '/api/films/title/1')).toHaveLength(2)) })
  it('one that was seen', async () => { const s = await open('#films/1', { answers: { 'GET /api/films/title/1': () => ({ ...NIGHT, seen: true }) } }); await userEvent.click(await screen.findByRole('button', { name: 'Not seen' })); await waitFor(() => expect(s.sent('PUT', '/api/films/seen')[0]!.body).toEqual({ videos: ['f1'], on: false })) })
  it('a film in parts', async () => { await open('#films/1', { answers: { 'GET /api/films/title/1': () => ({ ...NIGHT, known: false, go: { id: 'f9', time: 0 }, videos: [part('f8', null, 1, ''), part('f9', null, 2, '')] }) } }); expect(await screen.findByRole('link', { name: 'Play part 2' })).toHaveAttribute('href', '#films/f9'); expect(link('Part 1')).toHaveAttribute('href', '#films/f8'); expect(document.querySelector('.credits')).toBeNull() })
  it('a series, a season at a time', async () => {
    const s = await open('#series/3'); await heading('Tidewatch'); screen.getByText('2019 to 2022, 2 seasons, 12 and up, Drama'); expect(link('Play season 1, episode 1')).toHaveAttribute('href', '#series/f2'); const list = () => [...document.querySelectorAll('.episodes strong')].map(e => e.textContent); expect(list()).toEqual(['1. Kelp', '2 and 3. Storm']); screen.getByText('Low tide.')
    await userEvent.click(screen.getByRole('radio', { name: 'Specials' })); expect(list()).toEqual(['1. Making of']); await userEvent.click(screen.getByRole('radio', { name: 'More' })); expect(list()).toEqual(['Loose']); await userEvent.click(screen.getByRole('radio', { name: '2' })); expect(list()).toEqual(['Episode 1']); expect(s.sent('GET', '/api/films/title/3')).toHaveLength(1)
  })
  it('the button stays short, whatever the next one is called', async () => {
    const long = 'THE ENORMOUS LIGHTHOUSE BAKING CONTEST with everybody who was ever on this channel', only = { ...WATCH, videos: [part('f6', null, 1, long), part('f7', null, 2, 'Short')], go: { id: 'f6', time: 0 } }
    await open('#series/3', { answers: { 'GET /api/films/title/3': () => only } }); const button = await screen.findByRole('link', { name: `Play ${long}` }); expect(button).toHaveTextContent(/^Play$/); expect(document.querySelector('.title-on')).toHaveTextContent(long)
  })
  it('under the button stands which one it is', async () => {
    await open('#series/3', { answers: { 'GET /api/films/title/3': () => ({ ...WATCH, go: { id: 'f3', time: 1380 }, videos: WATCH.videos.map(v => v.id === 'f3' ? { ...v, time: 1380 } : v) }) } }); expect(await screen.findByRole('link', { name: /^Continue with season 1/ })).toHaveTextContent(/^Continue$/)
    expect(document.querySelector('.title-on')).toHaveTextContent('Season 1, episode 2 and 3: Storm, 21 min left')
  })
  it('a series in a random order', async () => {
    await open('#series/3'); await userEvent.click(await screen.findByRole('button', { name: 'Shuffle' })); await waitFor(() => expect(location.hash).toMatch(/^#series\/f\d\?shuffle=\d+$/)); expect(location.hash).not.toContain('f5?') // not the special
  })
  it('nothing to shuffle in a film', async () => { await open('#films/1'); await heading('The night train'); expect(screen.queryByRole('button', { name: 'Shuffle' })).toBeNull() })
  it('nor with one episode', async () => {
    await open('#series/3', { answers: { 'GET /api/films/title/3': () => ({ ...WATCH, videos: WATCH.videos.slice(0, 1) }) } }); await heading('Tidewatch'); expect(screen.queryByRole('button', { name: 'Shuffle' })).toBeNull()
  })
  it('opens with the season in which one is, and says how far', async () => {
    const at = { ...WATCH, go: { id: 'f4', time: 1380 }, videos: WATCH.videos.map(v => v.season === 1 ? { ...v, seen: true } : v.id === 'f4' ? { ...v, time: 1380 } : v) }; await open('#series/3', { answers: { 'GET /api/films/title/3': () => at } }); expect(await screen.findByRole('link', { name: 'Continue with season 2, episode 1' })).toHaveAttribute('href', '#series/f4')
    expect(screen.getByRole('radio', { name: '2' })).toBeChecked(); within(document.querySelector<HTMLElement>('.episodes')!).getByText('21 min left'); await userEvent.click(screen.getByRole('radio', { name: '1' })); expect(document.querySelectorAll('.episodes .ci-seen')).toHaveLength(2)
  })
  it('one episode, all up to there, or a whole season as seen', async () => {
    const s = await open('#series/3'), told = () => s.sent('PUT', '/api/films/seen').at(-1)?.body; await heading('Tidewatch'); await pick('More for 1. Kelp', 'Mark as seen'); await waitFor(() => expect(told()).toEqual({ videos: ['f2'], on: true })); await pick('More for 2 and 3. Storm', 'Seen up to here'); await waitFor(() => expect(told()).toEqual({ videos: ['f2', 'f3'], on: true }))
    await userEvent.click(screen.getByRole('button', { name: 'All of these seen' })); await waitFor(() => expect(s.sent('PUT', '/api/films/seen')).toHaveLength(3)); expect(told()).toEqual({ videos: ['f2', 'f3'], on: true })
  })
  it('a season that was seen, as not seen', async () => { const s = await open('#series/3', { answers: { 'GET /api/films/title/3': () => ({ ...WATCH, videos: WATCH.videos.map(v => ({ ...v, seen: true })) }) } }); await heading('Tidewatch'); await userEvent.click(screen.getByRole('button', { name: 'Not seen' })); await waitFor(() => expect(s.sent('PUT', '/api/films/seen')[0]!.body).toEqual({ videos: ['f2', 'f3'], on: false })) })
  it('up to one outside the seasons, without the specials', async () => { const s = await open('#series/3'); await heading('Tidewatch'); await userEvent.click(screen.getByRole('radio', { name: 'More' })); await pick('More for Loose', 'Seen up to here'); await waitFor(() => expect(s.sent('PUT', '/api/films/seen')[0]!.body).toEqual({ videos: ['f2', 'f3', 'f4', 'f6'], on: true })) })
  it('many seasons in a list', async () => { await open('#series/3', { answers: { 'GET /api/films/title/3': () => ({ ...WATCH, videos: Array.from({ length: 9 }, (_, i) => part('g' + i, i + 1, 1, 'S' + i)), go: { id: 'g0', time: 0 } }) } }); await heading('Tidewatch'); await choose(screen.getByRole('combobox', { name: 'Season' }), 'Season 9'); await screen.findByRole('link', { name: /1\. S8/ }) })
  it('Back goes to the list one came from, with its filters', async () => { await open('#films/all?genre=Drama', { answers: { 'GET /api/films/titles': () => [TRAIN, KELP] } }); await userEvent.click(await screen.findByRole('link', { name: /night train/ })); await heading('The night train'); await userEvent.click(screen.getByRole('button', { name: 'Back' })); await waitFor(() => expect(location.hash).toBe('#films/all?genre=Drama')) })
  it('and to its own place when one came from nowhere', async () => { await open('#films/1'); await heading('The night train'); await userEvent.click(screen.getByRole('button', { name: 'Back' })); await waitFor(() => expect(location.hash).toBe('#films')) })
  it('one that is not there', async () => { await open('#films/7'); await screen.findByText('This film is not there.') })
})
