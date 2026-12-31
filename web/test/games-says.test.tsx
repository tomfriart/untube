/** What the voice says in the games: the letter or number when a level or question begins, the letter with its word after the right picture, and nothing else. Which planet or dinosaur it is: games-naming.test.tsx. */
import { act, screen, waitFor } from '@testing-library/preact'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buttons, click, games, hub, IDS, NAMES, open, play, start, type Id } from './games'

const said: string[][] = []
/** What the next line waits for: how long it takes to say it. */
let takes: Promise<void> = Promise.resolve()
/** Anew for every test, as the app is: it asks the very same app whether it may speak. */
const listen = () => vi.doMock('../src/kids/sound', async original => { const real = await original<typeof import('../src/kids/sound')>(); return { ...real, wake: () => {}, loadVoice: () => Promise.resolve(), hush: () => { said.push([]) }, say: (...l: string[]) => { if (!real.speaks.value) return Promise.resolve(); said.push(l); return takes } } })
const all = () => said.filter(l => l.length).map(l => l.join(' / ')), rest = () => act(() => new Promise(r => setTimeout(r, 60)))
beforeEach(() => { listen(); said.length = 0; takes = Promise.resolve(); localStorage.clear() })
const aloud = (at: Partial<Record<Id, number>> = {}, more: object = {}) => open(games({ aloud: true, ...more }, at), { language: 'nl' }), loud = () => screen.queryByRole('button', { name: 'Geluid' })
const now = (game: Element) => `De letter ${game.querySelector('.g-letter')!.getAttribute('aria-label')!.at(-1)!.toUpperCase()}`
const cards = (game: Element) => { const l = now(game).at(-1)!, all = buttons(game, '.g-word-card'), begins = (b: Element) => b.getAttribute('aria-label')![0] === l; return { right: all.find(begins)!, wrong: all.filter(b => !begins(b)) } }
const isFor = (card: Element) => { const word = card.getAttribute('aria-label')!; return `${word[0]} van ${word.toLowerCase()}` }
/** The game, once it had the time to say something. */
const into = async (id: Id, level = 1) => { await aloud({ [id]: level }); const game = await start(id, true); await rest(); return game }

describe('the voice', () => {
  it('names the letter when a level begins, and is quiet while one plays and at the end', async () => {
    const game = await into('writing'); expect(all()).toEqual(['De letter L']); await play('writing', game); await screen.findByRole('dialog', {}, { timeout: 6000 }); await rest(); expect(all()).toEqual(['De letter L'])
    click(screen.getByRole('button', { name: 'Verder' })); await waitFor(() => expect(all()).toEqual(['De letter L', 'De letter I']))
  })
  it.each([['tracing', 31, 'De letter L / De letter I'], ['writing', 27, 'De letter L / De letter T'], ['writing', 40, 'De letter E / De letter L']] as const)('names both when there are two: %s %i', async (id, level, line) => { await into(id, level); expect(all()).toEqual([line]) })
  it('names each new letter of the first letters when it comes, and says its word after the right picture, not after a wrong one', async () => {
    const game = await into('first'), one = now(game), { right, wrong } = cards(game); expect(all()).toEqual([one]); for (const card of wrong) click(card); expect(all()).toEqual([one])
    click(right); expect(all()).toEqual([one, isFor(right)]); await waitFor(() => expect(now(game)).not.toBe(one), { timeout: 3000 }); await rest(); expect(all()).toEqual([one, isFor(right), now(game)])
  })
  it.each([11, 21])('also with the small letter, and by its sound: %i', async level => { const game = await into('first', level), { right } = cards(game); click(right); expect(all().at(-1)).toBe(isFor(right)) })
  it('in English it is for the word', async () => { await open(games({ aloud: true })); const game = await start('first'); await rest(); const l = game.querySelector('.g-letter')!.getAttribute('aria-label')!.at(-1)!, right = buttons(game, '.g-word-card').find(b => b.getAttribute('aria-label')![0]!.toLowerCase() === l)!; click(right); expect(all().at(-1)).toBe(`${l.toUpperCase()} is for ${right.getAttribute('aria-label')!.toLowerCase()}`) })
  it('the next question waits until the word is said, but not for ever', async () => {
    let end = () => {}; const game = await into('first'), one = now(game); takes = new Promise(r => { end = r }); click(cards(game).right); await act(() => new Promise(r => setTimeout(r, 1700))); expect(now(game)).toBe(one); await act(async () => { end(); await rest() }); expect(now(game)).not.toBe(one)
    takes = new Promise(() => {}); click(cards(game).right); await screen.findByRole('dialog', {}, { timeout: 6000 })
  }, 12_000)
  it('who leaves while it is said does not find a later question in the next game', async () => {
    let end = () => {}; const game = await into('first'); takes = new Promise(r => { end = r }); click(cards(game).right); click(screen.getByRole('button', { name: 'Terug naar de spelletjes' })); await screen.findByRole('heading', { name: 'Wat gaan we spelen?' })
    takes = Promise.resolve(); click(screen.getByRole('button', { name: 'Beginletter' })); const again = await screen.findByRole('region', { name: 'Beginletter' }); await rest(); const one = now(again); said.length = 0; await act(async () => { end(); await new Promise(r => setTimeout(r, 1300)) }); expect(now(again)).toBe(one); expect(all()).toEqual([])
  })
  it.each([[1, '1'], [10, '10'], [60, '99']] as const)('names the number one is going to write: level %i', async (level, line) => { await into('numbers', level); expect(all()).toEqual([line]); expect(loud()).not.toBeNull() })
  it('and the second one when that comes', async () => { const game = await into('numbers', 21); expect(all()).toEqual(['21']); await play('numbers', game); await waitFor(() => expect(all()).toEqual(['21', '22']), { timeout: 3000 }); await play('numbers', game); await screen.findByRole('dialog', {}, { timeout: 4000 }); await rest(); expect(all()).toEqual(['21', '22']) })
  it('a word that goes on on another sheet is no reason to say something', async () => { const game = await into('writing', 27); await play('writing', game); await screen.findByRole('dialog', {}, { timeout: 6000 }); expect(all()).toEqual(['De letter L / De letter T']) })
  // Which letter is missing: the voice would give it away.
  it.each([['first', 46], ['first', 51], ['first', 56], ['writing', 60], ['name', 1], ['tracing', 1], ['tracing', 16], ['tracing', 26], ['tracing', 41], ['tracing', 45], ['pairs', 60]] as const)('is quiet, without a loudspeaker, where there is no letter to name: %s %i', async (id, level) => { await into(id, level); expect(all()).toEqual([]); expect(loud()).toBeNull() })
  it('is quiet where one chooses, and in every other game', async () => {
    await aloud(); await hub(true); await rest()
    for (const id of IDS.filter(g => !['writing', 'numbers', 'first', 'planets', 'dinos'].includes(g))) { click(screen.getByRole('button', { name: NAMES[id][1] })); await screen.findByRole('region', { name: NAMES[id][1] }); await rest(); expect(loud(), id).toBeNull(); click(screen.getByRole('button', { name: 'Terug naar de spelletjes' })); await screen.findByRole('heading', { name: 'Wat gaan we spelen?' }) }
    expect(all()).toEqual([])
  })
  it('stops when one leaves, or looks at all levels', async () => {
    await into('writing'); said.length = 0; click(screen.getByRole('button', { name: /^Alle stappen/ })); await waitFor(() => expect(said).toContainEqual([])); expect(all()).toEqual([])
  })
})

describe('hearing it again', () => {
  const task = () => screen.queryByRole('button', { name: 'Schrijf de letters. Zeg het nog eens' })
  it('a tap on what to do says the letter again, also the later one of the first letters', async () => {
    let game = await into('writing'); click(task()!); expect(all()).toEqual(['De letter L', 'De letter L']); click(screen.getByRole('button', { name: 'Terug naar de spelletjes' })); await screen.findByRole('heading', { name: 'Wat gaan we spelen?' }); said.length = 0
    click(screen.getByRole('button', { name: 'Beginletter' })); game = await screen.findByRole('region', { name: 'Beginletter' }); await rest(); const one = now(game)
    click(cards(game).right); await waitFor(() => expect(now(game)).not.toBe(one), { timeout: 3000 }); await rest(); said.length = 0; click(screen.getByRole('button', { name: 'Wat begint met deze letter? Zeg het nog eens' })); expect(all()).toEqual([now(game)])
  })
  it('and the number', async () => { await into('numbers', 47); said.length = 0; click(screen.getByRole('button', { name: 'Schrijf de getallen. Zeg het nog eens' })); expect(all()).toEqual(['73']) })
  it('not when the voice is off, or where there is no letter', async () => { await into('writing'); click(loud()!); await waitFor(() => expect(task()).toBeNull()); expect(screen.getByRole('heading', { name: 'Schrijf de letters' }).querySelector('button')).toBeNull() })
})

describe('without the voice', () => {
  it('a child turns it off with the loudspeaker, for the next time too, and on again', async () => {
    await into('writing'); expect(loud()).toHaveAttribute('aria-pressed', 'true'); said.length = 0
    click(loud()!); await waitFor(() => expect(loud()).toHaveAttribute('aria-pressed', 'false')); expect(all()).toEqual([]); expect(localStorage.getItem('kids_quiet')).toBe('[4]')
    click(screen.getByRole('button', { name: 'Terug naar de spelletjes' })); click(await screen.findByRole('button', { name: 'Schrijven' })); await screen.findByRole('region', { name: 'Schrijven' }); await rest(); expect(all()).toEqual([])
    click(loud()!); await waitFor(() => expect(all()).toEqual(['De letter L'])); expect(loud()).toHaveAttribute('aria-pressed', 'true'); expect(localStorage.getItem('kids_quiet')).toBe('[]')
  })
  it('a grown-up turns it off: nothing is said, and the child has no button for it', async () => { await aloud({}, { aloud: false }); await start('writing', true); await rest(); expect(all()).toEqual([]); expect(loud()).toBeNull(); expect(screen.getByRole('heading', { name: 'Schrijf de letters' })).toBeTruthy() })
  it('nor a word after the right picture, and the next question comes as fast as before', async () => { await aloud({}, { aloud: false }); const game = await start('first', true), one = now(game); click(cards(game).right); await waitFor(() => expect(now(game)).not.toBe(one), { timeout: 1600 }); expect(all()).toEqual([]) })
})

describe('choosing a game', () => {
  it('is a row of large cards with a name each, without levels or numbers', async () => {
    await open(games({}, { train: 12 })); await hub(); const row = screen.getByRole('group', { name: 'What shall we play?' })
    expect([...row.querySelectorAll('button')].map(b => b.textContent)).toEqual(Object.values(NAMES).map(n => n[0])); expect(row.textContent).not.toMatch(/\d/)
  })
  it('goes on and back with an arrow, and begins at the game of just now', async () => {
    const moved: [Element, ScrollToOptions][] = []; Element.prototype.scrollBy = function (this: Element, o: ScrollToOptions) { moved.push([this, o]) } as never; Element.prototype.scrollTo = function (this: Element, o: ScrollToOptions) { moved.push([this, o]) } as never
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) { return [...this.parentElement!.children].indexOf(this) * 300 }); vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(280); vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1180); vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(4200)
    await open(); await hub(); expect(screen.queryByRole('button', { name: 'Previous games' })).toBeNull(); click(screen.getByRole('button', { name: 'Next games' })); expect(moved.at(-1)![1].left).toBeGreaterThan(280)
    click(screen.getByRole('button', { name: 'Music' })); await screen.findByRole('region', { name: 'Music' }); click(screen.getByRole('button', { name: 'Back to the games' })); await screen.findByRole('heading', { name: 'What shall we play?' })
    expect(moved.at(-1)![1].left).toBe(IDS.indexOf('music') * 300 + 140 - 590); vi.restoreAllMocks()
  })
})
