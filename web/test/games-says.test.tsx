/** What the voice says in the games: the letter, when a level or a question with a letter begins, and nothing else. */
import { act, screen, waitFor } from '@testing-library/preact'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buttons, click, games, hub, IDS, NAMES, open, play, start, type Id } from './games'

const said: string[][] = []
/** Anew for every test, as the app is: it asks the very same app whether it may speak. */
const listen = () => vi.doMock('../src/kids/sound', async original => { const real = await original<typeof import('../src/kids/sound')>(); return { ...real, wake: () => {}, loadVoice: () => Promise.resolve(), hush: () => { said.push([]) }, say: (...l: string[]) => { if (real.speaks.value) said.push(l) } } })
const all = () => said.filter(l => l.length).map(l => l.join(' / ')), rest = () => act(() => new Promise(r => setTimeout(r, 60)))
beforeEach(() => { listen(); said.length = 0; localStorage.clear() })
const aloud = (at: Partial<Record<Id, number>> = {}, more: object = {}) => open(games({ aloud: true, ...more }, at), { language: 'nl' }), loud = () => screen.queryByRole('button', { name: 'Stem' })
/** The game, once it had the time to say something. */
const into = async (id: Id, level = 1) => { await aloud({ [id]: level }); const game = await start(id, true); await rest(); return game }

describe('the voice', () => {
  it('names the letter when a level begins, and is quiet while one plays and at the end', async () => {
    const game = await into('writing'); expect(all()).toEqual(['De letter L']); await play('writing', game); await screen.findByRole('dialog', {}, { timeout: 6000 }); await rest(); expect(all()).toEqual(['De letter L'])
    click(screen.getByRole('button', { name: 'Verder' })); await waitFor(() => expect(all()).toEqual(['De letter L', 'De letter I']))
  })
  it.each([['tracing', 31, 'De letter L / De letter I'], ['writing', 27, 'De letter L / De letter T'], ['writing', 40, 'De letter E / De letter L']] as const)('names both when there are two: %s %i', async (id, level, line) => { await into(id, level); expect(all()).toEqual([line]) })
  it('names each new letter of the first letters when it comes, and not what is on a picture', async () => {
    const game = await into('first'), now = () => `De letter ${game.querySelector('.g-letter')!.getAttribute('aria-label')!.at(-1)!.toUpperCase()}`, one = now(); expect(all()).toEqual([one])
    for (const card of buttons(game, '.g-word-card')) if (!card.disabled) click(card); expect(all()).toEqual([one]); await waitFor(() => expect(now()).not.toBe(one), { timeout: 3000 }); await rest(); expect(all()).toEqual([one, now()])
  })
  // Which letter is missing: the voice would give it away.
  it.each([['first', 31], ['first', 41], ['first', 51], ['writing', 60], ['name', 1], ['tracing', 1], ['tracing', 16], ['tracing', 26], ['tracing', 41], ['tracing', 45], ['pairs', 60]] as const)('is quiet, without a loudspeaker, where there is no letter to name: %s %i', async (id, level) => { await into(id, level); expect(all()).toEqual([]); expect(loud()).toBeNull() })
  it('is quiet where one chooses, and in every other game', async () => {
    await aloud(); await hub(true); await rest()
    for (const id of IDS.filter(g => !['writing', 'first'].includes(g))) { click(screen.getByRole('button', { name: NAMES[id][1] })); await screen.findByRole('region', { name: NAMES[id][1] }); await rest(); expect(loud(), id).toBeNull(); click(screen.getByRole('button', { name: 'Terug naar de spelletjes' })); await screen.findByRole('heading', { name: 'Wat gaan we spelen?' }) }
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
    click(screen.getByRole('button', { name: 'Beginletter' })); game = await screen.findByRole('region', { name: 'Beginletter' }); await rest(); const now = () => `De letter ${game.querySelector('.g-letter')!.getAttribute('aria-label')!.at(-1)!.toUpperCase()}`, one = now()
    for (const card of buttons(game, '.g-word-card')) if (!card.disabled) click(card); await waitFor(() => expect(now()).not.toBe(one), { timeout: 3000 }); await rest(); said.length = 0; click(screen.getByRole('button', { name: 'Wat begint met deze letter? Zeg het nog eens' })); expect(all()).toEqual([now()])
  })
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
})

describe('choosing a game', () => {
  it('is a row of large cards with a name each, without levels or numbers', async () => {
    await open(games({}, { train: 12 })); await hub(); const row = screen.getByRole('group', { name: 'What shall we play?' })
    expect([...row.querySelectorAll('button')].map(b => b.textContent)).toEqual(Object.values(NAMES).map(n => n[0])); expect(row.textContent).not.toMatch(/\d/)
  })
  it('goes on and back with an arrow, and begins at the game of just now', async () => {
    const moved: [Element, ScrollToOptions][] = []; Element.prototype.scrollBy = function (this: Element, o: ScrollToOptions) { moved.push([this, o]) } as never; Element.prototype.scrollTo = function (this: Element, o: ScrollToOptions) { moved.push([this, o]) } as never
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) { return [...this.parentElement!.children].indexOf(this) * 300 }); vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(280); vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1180); vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(3900)
    await open(); await hub(); expect(screen.queryByRole('button', { name: 'Previous games' })).toBeNull(); click(screen.getByRole('button', { name: 'Next games' })); expect(moved.at(-1)![1].left).toBeGreaterThan(280)
    click(screen.getByRole('button', { name: 'Music' })); await screen.findByRole('region', { name: 'Music' }); click(screen.getByRole('button', { name: 'Back to the games' })); await screen.findByRole('heading', { name: 'What shall we play?' })
    expect(moved.at(-1)![1].left).toBe(11 * 300 + 140 - 590); vi.restoreAllMocks()
  })
})
