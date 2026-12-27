import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { CHILD, dialog, openFinn, press } from './finn'
import { IDS } from './games'
import { time } from './kids'
import type { Answer } from './library'

beforeEach(() => { sessionStorage.clear(); localStorage.clear() })
const GAMES = { games: true, games_time: 'together', games_minutes: 20, games_grow: true, games_aloud: true, play: { played: 480, left: 2400, drawings: 0, games: Object.fromEntries(IDS.map((g, i) => [g, { level: i + 1, on: g !== 'music' }])) } }
const open = async (child: object = {}, answers: Record<string, Answer> = {}) => {
  const s = await openFinn({ hash: '#child/4/games', child: { ...GAMES, ...child }, answers: { 'GET /api/children/4/drawings': () => ({ drawings: [] }),
    ...Object.fromEntries(IDS.map((g): [string, Answer] => [`PUT /api/children/4/games/${g}`, c => { const now = s.now.child as unknown as typeof GAMES; return (s.now.child = { ...now, play: { ...now.play, games: { ...now.play.games, [g]: { ...now.play.games[g], ...(c.body as object) } } } } as never) }])), ...answers } })
  await screen.findByRole('switch', { name: 'Games' })
  return Object.assign(s, { saves: () => s.sent('PUT', '/api/children/4').map(c => c.body) })
}
const flip = (name: string) => userEvent.click(screen.getByRole('switch', { name })), choose = (name: string) => userEvent.click(screen.getByRole('radio', { name }))

describe('the games on the page of a child', () => {
  it('one row leads there, and says how it is', async () => {
    await openFinn({ child: GAMES }); const row = await screen.findByRole('link', { name: /^Games/ }); expect(row).toHaveAttribute('href', '#child/4/games'); expect(row).toHaveTextContent('17 of 18, together with the videos')
  })
  it.each([[{ games: false }, 'Off'], [{ games_time: 'own' }, '17 of 18, 20 minutes a day'], [{ games_time: 'free' }, '17 of 18, without a limit']])('%j', async (child, words) => { await openFinn({ child: { ...GAMES, ...child } }); expect(await screen.findByRole('link', { name: /^Games/ })).toHaveTextContent(words) })
  it('today says how much of it was playing', async () => { await openFinn({ child: { ...GAMES, time: time(40, { watched: 1200 }) } }); await screen.findByText('left today, 20 of 60 used, 8 of them for games') })
  it('or beside it, when the games have minutes of their own', async () => { await openFinn({ child: { ...GAMES, games_time: 'own' } }); await screen.findByText('left today, 20 of 60 watched'); screen.getByText('Games: 8 of 20 minutes') })
  it('without a limit it says only how long', async () => { await openFinn({ child: { ...GAMES, games_time: 'free' } }); await screen.findByText('Games: 8 minutes') })
  it('and nothing without games, or when none was played', async () => { await openFinn({ child: { ...GAMES, play: { ...GAMES.play, played: 0 } } }); await screen.findByText('left today, 20 of 60 watched'); expect(screen.queryByText(/^Games:/)).toBeNull() })
})

describe('the page about the games', () => {
  it.each([['en', 'In English', 'N is for nose'], ['nl', 'In Dutch', 'N van neus']])('a voice reads in %s, or not', async (language, words, line) => { const s = await open({ language }); expect(screen.getByRole('switch', { name: 'Read aloud' })).toBeChecked(); screen.getByText(`${words}, a voice names the letter or number when a level begins, and says “${line}” after the right picture. Finn can also turn it off in the game, with the loudspeaker.`); await flip('Read aloud'); expect(s.saves()).toEqual([{ games_aloud: false }]) })
  it('has all eighteen, each with what it is good for and how far it is', async () => {
    await open(); expect(screen.getByRole('heading', { level: 1, name: 'Games' })).toBeInTheDocument(); const list = within(screen.getByRole('region', { name: 'Which games' }))
    expect(list.getAllByRole('switch').map(s => s.getAttribute('aria-label'))).toEqual(['Puzzle', 'Drawing', 'Racing', 'Building', 'Cooking', 'Washing', 'Shapes', 'Sorting', 'Pairs', 'Counting', 'Tracing', 'Writing', 'Numbers', 'My name', 'First letter', 'What’s next?', 'Music', 'Hide and seek'])
    list.getByText('Level 1 of 60. Looking closely, fitting'); list.getByText('Level 18 of 60. Looking around'); list.getByText('Level 6 of 60. What goes with what, a steady hand'); list.getByText('Level 13 of 60. Writing 1 to 100'); expect(list.getByRole('switch', { name: 'Music' })).not.toBeChecked(); expect(list.queryByRole('spinbutton')).toBeNull()
  })
  it('switches one off, and all', async () => {
    const s = await open(); await flip('Puzzle'); await waitFor(() => expect(s.sent('PUT', '/api/children/4/games/puzzle').map(c => c.body)).toEqual([{ on: false }])); expect(screen.getByRole('switch', { name: 'Puzzle' })).not.toBeChecked(); expect(screen.getByRole('switch', { name: 'Drawing' })).toBeChecked()
    await flip('Games'); await waitFor(() => expect(s.saves()).toEqual([{ games: false }])); expect(screen.queryByRole('region', { name: 'Which games' })).toBeNull(); expect(screen.queryByRole('radiogroup')).toBeNull()
  })
  it('time: with the videos, minutes of its own, or no limit', async () => {
    const s = await open(); screen.getByText(/Playing uses the same minutes as watching/); expect(screen.queryByRole('spinbutton', { name: 'Minutes for games' })).toBeNull()
    await choose('Own minutes'); await screen.findByText(/the videos keep theirs/); await press('Minutes for games: more'); await choose('No limit'); await screen.findByText(/Also when the watching time is over/)
    await waitFor(() => expect(s.saves()).toEqual([{ games_time: 'own' }, { games_minutes: 25 }, { games_time: 'free' }]))
  })
  it('level: grows by itself, or who looks after it chooses', async () => {
    const s = await open(); screen.getByText(/A finished level opens the next/); await choose('I choose'); await waitFor(() => expect(s.saves()).toEqual([{ games_grow: false }])); await press('Level of Shapes: more', 'Level of Shapes: more')
    await waitFor(() => expect(s.sent('PUT', '/api/children/4/games/shapes').map(c => c.body)).toEqual([{ level: 8 }, { level: 9 }])); await press('Level of Puzzle: less'); expect(s.sent('PUT', '/api/children/4/games/puzzle')).toHaveLength(0)
  })
  it('refused: says why and shows what it was', async () => { await open({}, { 'PUT /api/children/4/games/puzzle': () => new Error('No such game.') }); await flip('Puzzle'); await screen.findByText(/Not saved: No such game/); expect(screen.getByRole('switch', { name: 'Puzzle' })).toBeChecked() })
  it('drawings: seen large, and thrown away after a question', async () => {
    let all = [{ id: 7, made: '2026-12-25T10:00:00+00:00', picture: '/api/children/4/drawings/7/picture' }, { id: 6, made: '2026-12-24T10:00:00+00:00', picture: '/api/children/4/drawings/6/picture' }]
    const s = await open({ play: { ...GAMES.play, drawings: 2 } }, { 'GET /api/children/4/drawings': () => ({ drawings: all }), 'DELETE /api/children/4/drawings/7': () => { all = all.slice(1); return { drawings: all } } }), list = within(await screen.findByRole('region', { name: 'Drawings' }))
    const seven = (await list.findAllByRole('button', { name: /^Drawing of/ }))[0]!; await userEvent.click(seven); const large = await dialog(/^Drawing of/); expect(large.getByRole('img')).toHaveAttribute('src', expect.stringContaining('/drawings/7/picture')); await userEvent.click(large.getByRole('button', { name: 'Delete' }))
    await userEvent.click((await dialog('Delete this drawing?')).getByRole('button', { name: 'Delete' })); await waitFor(() => expect(list.getAllByRole('button', { name: /^Drawing of/ })).toHaveLength(1)); expect(s.sent('DELETE', '/api/children/4/drawings/7')).toHaveLength(1)
  })
  it('no drawings yet: says where they come from', async () => { await open(); await screen.findByText('None yet'); screen.getByText('What Finn hangs up in Drawing stands here.') })
  it('goes back to the page of the child', async () => { await open(); await press('Back'); await screen.findByRole('heading', { level: 1, name: CHILD.name }) })
})
