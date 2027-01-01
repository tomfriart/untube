import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { CHILD, dialog, openFinn, press } from './finn'
import { IDS } from './games'
import { time } from './kids'
import type { Answer } from './library'

beforeEach(() => { sessionStorage.clear(); localStorage.clear() })
const GAMES = { games: true, games_time: 'together', games_minutes: 20, games_grow: true, games_aloud: true, games_sounds: true, play: { played: 480, left: 2400, drawings: 0, games: Object.fromEntries(IDS.map((g, i) => [g, { level: i + 1, on: g !== 'music' }])) } }
/** Its level here is its place in the list. */
const place = (id: typeof IDS[number]) => IDS.indexOf(id) + 1
const open = async (child: object = {}, answers: Record<string, Answer> = {}) => {
  const s = await openFinn({ hash: '#child/4/games', child: { ...GAMES, ...child }, answers: { 'GET /api/children/4/drawings': () => ({ drawings: [] }), 'GET /api/children/4/puzzle': () => ({ pictures: [] }), 'GET /api/children/4/games/how': () => ({ days: 28, games: {}, signs: [] }),
    ...Object.fromEntries(IDS.map((g): [string, Answer] => [`PUT /api/children/4/games/${g}`, c => { const now = s.now.child as unknown as typeof GAMES; return (s.now.child = { ...now, play: { ...now.play, games: { ...now.play.games, [g]: { ...now.play.games[g], ...(c.body as object) } } } } as never) }])), ...answers } })
  await screen.findByRole('switch', { name: 'Games' })
  return Object.assign(s, { saves: () => s.sent('PUT', '/api/children/4').map(c => c.body) })
}
const flip = (name: string) => userEvent.click(screen.getByRole('switch', { name })), choose = (name: string) => userEvent.click(screen.getByRole('radio', { name }))

describe('the games on the page of a child', () => {
  it('one row leads there, and says how it is', async () => {
    await openFinn({ child: GAMES }); const row = await screen.findByRole('link', { name: /^Games/ }); expect(row).toHaveAttribute('href', '#child/4/games'); expect(row).toHaveTextContent(`${IDS.length - 1} of ${IDS.length}, together with the videos`)
  })
  it.each([[{ games: false }, 'Off'], [{ games_time: 'own' }, `${IDS.length - 1} of ${IDS.length}, 20 minutes a day`], [{ games_time: 'free' }, `${IDS.length - 1} of ${IDS.length}, without a limit`]])('%j', async (child, words) => { await openFinn({ child: { ...GAMES, ...child } }); expect(await screen.findByRole('link', { name: /^Games/ })).toHaveTextContent(words) })
  it('today says how much of it was playing', async () => { await openFinn({ child: { ...GAMES, time: time(40, { watched: 1200 }) } }); await screen.findByText('left today, 20 of 60 used, 8 of them for games') })
  it('or beside it, when the games have minutes of their own', async () => { await openFinn({ child: { ...GAMES, games_time: 'own' } }); await screen.findByText('left today, 20 of 60 watched'); screen.getByText('Games: 8 of 20 minutes') })
  it('without a limit it says only how long', async () => { await openFinn({ child: { ...GAMES, games_time: 'free' } }); await screen.findByText('Games: 8 minutes') })
  it('and nothing without games, or when none was played', async () => { await openFinn({ child: { ...GAMES, play: { ...GAMES.play, played: 0 } } }); await screen.findByText('left today, 20 of 60 watched'); expect(screen.queryByText(/^Games:/)).toBeNull() })
})

describe('minutes for games alone', () => {
  const over = { ...GAMES, time: time(0, { watched: 3600 }), play: { ...GAMES.play, left: 0, more: 0 } }, add = '15 minutes more for games'
  it('once the watching is over: the games open again, the videos do not', async () => {
    const s = await openFinn({ child: over, answers: { 'POST /api/children/4/games/more': c => (s.now.child = { ...s.now.child, play: { ...s.now.child.play, left: 900, more: (c.body as { minutes: number }).minutes * 60 } } as never) } })
    await screen.findByText('No time left today'); expect(screen.queryByText(/^Only for games:/)).toBeNull(); await press(add); await screen.findByText('Only for games: 15 minutes'); screen.getByText('No time left today'); expect(s.sent('POST', '/api/children/4/games/more').map(c => c.body)).toEqual([{ minutes: 15 }]); expect(s.sent('POST', '/api/children/4/more')).toHaveLength(0)
  })
  it.each([['left', {}], ['over', { time: over.time }], ['stopped', { time: time(0, { why: 'stopped' }) }]])('can be taken back on their own, also with the day %s', async (_, more) => {
    const s = await openFinn({ child: { ...GAMES, ...more, play: { ...GAMES.play, more: 690 } }, answers: { 'DELETE /api/children/4/games/more': () => (s.now.child = { ...s.now.child, play: { ...s.now.child.play, more: 0 } } as never) } })
    await screen.findByText('Only for games: 12 minutes'); const back = screen.getByRole('button', { name: 'Take back 12 minutes for games' }); expect(back.textContent).toBe('Take back 12 min of games'); await press('Take back 12 minutes for games'); await waitFor(() => expect(screen.queryByText(/^Only for games:/)).toBeNull()); expect(screen.queryByRole('button', { name: /^Take back/ })).toBeNull(); expect(s.sent('DELETE', '/api/children/4/games/more')).toHaveLength(1); expect(s.sent('POST', '/api/children/4/stop')).toHaveLength(0)
  })
  it.each([['no games', { games: false }], ['no limit', { games_time: 'free', play: { ...GAMES.play, left: null } }], ['all games off', { play: { ...over.play, games: Object.fromEntries(IDS.map(g => [g, { level: 1, on: false }])) } }]])('nothing to give with %s', async (_, more) => { await openFinn({ child: { ...over, ...more } }); await screen.findByRole('button', { name: '15 minutes more' }); expect(screen.queryByRole('button', { name: add })).toBeNull() })
})

const HOW = { days: 28, games: { pairs: { seconds: 5400, levels: 12, last: '2026-12-27' }, train: { seconds: 600, levels: 2, last: '2026-12-20' }, music: { seconds: 20, levels: 0, last: '2026-12-26' }, first: { seconds: 0, levels: 0, last: '2026-11-02' } },
  signs: [{ sign: '12', skill: 'know', recent: '01', times: 2, at: '2026-12-26' }, { sign: '7', skill: 'write', recent: '111', times: 3, at: '2026-12-26' }, { sign: 'b', skill: 'know', recent: '0111', times: 9, at: '2026-12-27' }, { sign: 'b', skill: 'write', recent: '1100', times: 4, at: '2026-12-27' }] }
describe('how it goes', () => {
  const how = async (answer: object) => { const s = await open({}, { 'GET /api/children/4/games/how': () => answer }); return { s, at: within(await screen.findByRole('region', { name: 'How it goes' })) } }
  it('the time of each game, the longest first, and only what was played', async () => {
    const { at } = await how(HOW); await at.findByText('Pairs'); expect(at.getAllByRole('listitem').slice(0, 3).map(l => l.textContent)).toEqual(['Pairs1 h 30 min12 levels', 'Sorting10 min2 levels', 'Musicless than a minute']); at.getByText('In the last four weeks.')
  })
  it('letters and numbers: well, still practising, hard; and more about one', async () => {
    const { at } = await how(HOW); await at.findByText('Goes well'); const group = (name: string) => within(at.getByRole('group', { name })).getAllByRole('button').map(b => b.getAttribute('aria-label'))
    expect([group('Goes well'), group('Practising'), group('Still hard')]).toEqual([['b', 'Writing 7'], ['12'], ['Writing b']])
    await userEvent.click(at.getByRole('button', { name: 'Writing b' })); at.getByText(/^Writing b: 2 of the last 4 times right at once\. Last/); await userEvent.click(at.getByRole('button', { name: 'b' })); at.getByText(/^Recognising b: 3 of the last 4 times right at once, 9 times in all\. Last/); expect(at.queryByText(/^Writing b:/)).toBeNull()
  })
  it('says so when nothing was played yet', async () => { const { at } = await how({ days: 28, games: {}, signs: [] }); await at.findByText('Nothing yet'); at.getByText('Here you see which games Finn plays, and which letters and numbers go well.') })
  it('without games there is nothing about it', async () => { await open({ games: false }); expect(screen.queryByRole('region', { name: 'How it goes' })).toBeNull() })
})

describe('a game that is all done', () => {
  const play = { ...GAMES.play, games: { ...GAMES.play.games, train: { level: 61, on: true } } }
  it('says that, and not that there is a level 61', async () => { await open({ play }); expect(screen.getByText(/^All 60 levels are done\. /)).toBeInTheDocument(); expect(screen.queryByText(/61/)).toBeNull() })
  it('and goes on from the last one when a grown-up chooses from where', async () => { const s = await open({ play, games_grow: false }), at = screen.getByRole('group', { name: 'Level of Sorting' }); expect(within(at).getByRole('spinbutton')).toHaveAttribute('aria-valuenow', '60'); await userEvent.click(within(at).getAllByRole('button')[0]!); await waitFor(() => expect(s.sent('PUT', '/api/children/4/games/train').at(-1)?.body).toEqual({ level: 59 })) })
})

describe('the page about the games', () => {
  it.each([['en', 'In English', 'N is for nose'], ['nl', 'In Dutch', 'N van neus']])('a voice reads in %s, or not', async (language, words, line) => { const s = await open({ language }); expect(screen.getByRole('switch', { name: 'Read aloud' })).toBeChecked(); screen.getByText(`${words}, a voice names the letter or number when a level begins, says “${line}” after the right picture, which planet or dinosaur it is, and something about that dinosaur at the end. Finn can also turn it off in the game, with the loudspeaker.`); await flip('Read aloud'); expect(s.saves()).toEqual([{ games_aloud: false }]) })
  it('says who made the pictures of the dinosaurs, as their licence asks', async () => { await open(); screen.getByText(/Dinosaurs: what they have, what they eat and their bones\. Pictures by TotalDino and others, from Wikimedia Commons$/) })
  it('sounds, or not', async () => { const s = await open(); expect(screen.getByRole('switch', { name: 'Sounds' })).toBeChecked(); screen.getByText(/^A beep at the till, the hair dryer, what the animals and figures say/); await flip('Sounds'); await waitFor(() => expect(s.saves()).toEqual([{ games_sounds: false }])) })
  it('has all of them, each with what it is good for and how far it is', async () => {
    await open(); expect(screen.getByRole('heading', { level: 1, name: 'Games' })).toBeInTheDocument(); const list = within(screen.getByRole('region', { name: 'Which games' }))
    expect(list.getAllByRole('switch').map(s => s.getAttribute('aria-label'))).toEqual(['Puzzle', 'Differences', 'Drawing', 'Getting dressed', 'Hairdresser', 'Animal doctor', 'Baby', 'Dentist', 'Racing', 'Building', 'Cooking', 'Shopping', 'Washing', 'Waste', 'Planets', 'Dinosaurs', 'Shapes', 'Sorting', 'Pairs', 'Counting', 'Adding up', 'Tracing', 'Writing', 'Numbers', 'My name', 'First letter', 'What’s next?', 'Music', 'Hide and seek'])
    list.getByText('Level 1 of 60. Looking closely, fitting'); list.getByText(`Level ${place('hiding')} of 60. Looking around`); list.getByText(`Level ${place('washing')} of 60. What goes with what, a steady hand`); list.getByText(`Level ${place('numbers')} of 60. Writing 1 to 100`); expect(list.getByRole('switch', { name: 'Music' })).not.toBeChecked(); expect(list.queryByRole('spinbutton')).toBeNull()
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
  it('level: grows by itself, or from the level that somebody says', async () => {
    const s = await open(); screen.getByText(/A finished level opens the next/); await choose('From level'); await waitFor(() => expect(s.saves()).toEqual([{ games_grow: false }])); screen.getByText('Say below from which level each game goes on. A finished level opens the next, and easier ones can always be played again.'); await press('Level of Shapes: more', 'Level of Shapes: more')
    await waitFor(() => expect(s.sent('PUT', '/api/children/4/games/shapes').map(c => c.body)).toEqual([{ level: place('shapes') + 1 }, { level: place('shapes') + 2 }])); await press('Level of Puzzle: less'); expect(s.sent('PUT', '/api/children/4/games/puzzle')).toHaveLength(0)
  })
  it('all games from one level, after a question', async () => {
    const s = await open({ games_grow: false }, { 'PUT /api/children/4/games': c => { const now = s.now.child as unknown as typeof GAMES, { level } = c.body as { level: number }; return (s.now.child = { ...now, play: { ...now.play, games: Object.fromEntries(IDS.map(g => [g, { ...now.play.games[g]!, level }])) } } as never) } }); await press('Choose for all games'); const d = await dialog('All games from level'); d.getByText(/also where Finn is further now/); await userEvent.click(d.getByRole('button', { name: 'Level: more' })); await userEvent.click(d.getByRole('button', { name: 'Use for all games' }))
    await waitFor(() => expect(s.sent('PUT', '/api/children/4/games').map(c => c.body)).toEqual([{ level: 2 }])); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); expect(screen.getByRole('spinbutton', { name: 'Level of Puzzle' })).toHaveAttribute('aria-valuenow', '2')
  })
  describe('the pictures in the puzzle', () => {
    let more: string[] = []
    beforeEach(() => { more = [] })
    const videos = (...chosen: string[]) => [...['Kelp train', 'Moon bus', 'Seal song'], ...more].map((title, i) => ({ id: `v${i}`, title, thumbnail: `/api/children/4/videos/v${i}/thumb`, chosen: chosen.includes(`v${i}`) }))
    const region = async () => within(await screen.findByRole('region', { name: 'Pictures in the puzzle' })), pictured = (at: Awaited<ReturnType<typeof region>>) => at.queryAllByRole('img').map(i => i.getAttribute('alt'))
    const puzzle = async (...chosen: string[]) => { let now = videos(...chosen); return open({}, { 'GET /api/children/4/puzzle': () => ({ pictures: now }), 'PUT /api/children/4/puzzle': c => { now = videos(...(c.body as { videos: string[] }).videos); return { pictures: now } } }) }
    it('none chosen: drawings and pictures of the videos by turns; then the chosen ones only', async () => {
      const s = await puzzle(), at = await region(); await at.findByText('Drawings and videos by turns'); expect(pictured(at)).toEqual([]); await userEvent.click(at.getByRole('button', { name: 'Choose' }))
      const d = await dialog('Pictures in the puzzle'), all = d.getAllByRole('checkbox'); expect(all.map(c => c.getAttribute('aria-label') ?? (c as HTMLInputElement).labels?.[0]?.textContent?.trim())).toEqual(['Kelp train', 'Moon bus', 'Seal song']); await userEvent.click(all[2]!); await userEvent.click(all[0]!); await userEvent.click(d.getByRole('button', { name: 'Use 2 pictures' }))
      await waitFor(() => expect(s.sent('PUT', '/api/children/4/puzzle').map(c => c.body)).toEqual([{ videos: ['v0', 'v2'] }])); await at.findByText('Every puzzle shows one of these, another one at each level.'); expect(pictured(at)).toEqual(['Kelp train', 'Seal song'])
    })
    it('looks for one, and keeps what was chosen before; none is possible too', async () => {
      more = Array.from({ length: 10 }, (_, i) => `Snail ${i}`)
      const s = await puzzle('v1'), at = await region(); await at.findByRole('img', { name: 'Moon bus' }); await userEvent.click(at.getByRole('button', { name: 'Choose' })); const d = await dialog('Pictures in the puzzle')
      await userEvent.type(d.getByRole('textbox', { name: 'Search the videos of Finn' }), 'seal'); await waitFor(() => expect(d.getAllByRole('checkbox')).toHaveLength(1)); await userEvent.click(d.getByRole('checkbox')); await userEvent.click(d.getByRole('button', { name: 'Use 2 pictures' }))
      await waitFor(() => expect(s.sent('PUT', '/api/children/4/puzzle').at(-1)!.body).toEqual({ videos: ['v1', 'v2'] })); await waitFor(() => expect(pictured(at)).toEqual(['Moon bus', 'Seal song']))
      await userEvent.click(at.getByRole('button', { name: 'Choose' })); const again = await dialog('Pictures in the puzzle'); for (const c of again.getAllByRole('checkbox', { checked: true })) await userEvent.click(c); await userEvent.click(again.getByRole('button', { name: 'Use none' })); await at.findByText('Drawings and videos by turns')
    })
    it('a few at a time, and what was chosen before stands first', async () => {
      more = Array.from({ length: 24 }, (_, i) => `Snail ${i}`)
      await puzzle('v20'); const at = await region(); await userEvent.click(await at.findByRole('button', { name: 'Choose' })); const d = await dialog('Pictures in the puzzle'), all = () => d.getAllByRole('checkbox').map(c => (c as HTMLInputElement).labels![0]!.textContent!.trim())
      expect(all()).toHaveLength(12); expect(all().slice(0, 3)).toEqual(['Snail 17', 'Kelp train', 'Moon bus']); await userEvent.click(d.getByRole('button', { name: 'Show more' })); expect(all()).toHaveLength(24); await userEvent.click(d.getByRole('button', { name: 'Show more' })); expect(all()).toHaveLength(27); expect(d.queryByRole('button', { name: 'Show more' })).toBeNull()
      await userEvent.click(d.getAllByRole('checkbox')[1]!); expect(all().slice(0, 2)).toEqual(['Snail 17', 'Kelp train']) // nothing moves under the finger
    })
    it('refused: the choice stays open, and says why', async () => {
      const s = await open({}, { 'GET /api/children/4/puzzle': () => ({ pictures: videos() }), 'PUT /api/children/4/puzzle': () => new Error('Not found') }), at = await region(); await userEvent.click(await at.findByRole('button', { name: 'Choose' })); const d = await dialog('Pictures in the puzzle'); await userEvent.click(d.getAllByRole('checkbox')[0]!); await userEvent.click(d.getByRole('button', { name: 'Use 1 picture' }))
      await screen.findByText(/Not saved: Not found/); expect(s.sent('PUT', '/api/children/4/puzzle')).toHaveLength(1); expect(d.getAllByRole('checkbox')[0]).toBeChecked()
    })
    it('without videos it says where they come from, and without the puzzle there is nothing about it', async () => {
      await open(); await (await region()).findByText('Once Finn has videos you choose from their pictures here.'); await flip('Puzzle'); await waitFor(() => expect(screen.queryByRole('region', { name: 'Pictures in the puzzle' })).toBeNull())
    })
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
