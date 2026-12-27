/** The button on the pages of Cinema that checks for something new, and how far that is. */
import { screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { KELP, open, SHELF, title } from './cinema'
import { toast } from './finn'
import { refuse, type Answer } from './library'

const IDLE = { busy: false, waits: false, percent: 0, films: 0, episodes: 0, away: [], wrong: '', failed: false }, LOOK = '/api/films/look'
const start = async (hash = '#films', first: object = {}, answers: Record<string, Answer> = {}, phone = false) => {
  const is = { now: { ...IDLE, ...first } as object, rows: [KELP] as object[] }
  const s = await open(hash, { shelves: SHELF, phone, answers: { [`GET ${LOOK}`]: () => is.now, [`POST ${LOOK}`]: () => { is.now = { ...IDLE, busy: true }; return is.now }, 'GET /api/films/home': () => ({ going: [], genres: [], many: { films: 1204, series: 186 }, rows: [{ is: 'films', shows: 'titles', items: is.rows }] }), ...answers } })
  return Object.assign(s, { is, to: (what: object) => { is.now = { ...IDLE, ...what } } })
}
const button = (name: string) => screen.findByRole('button', { name }), bar = () => screen.findByRole('progressbar', { name: /^Checking for new/ })
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

describe('where it is', () => {
  it.each([['#films', 'Check for new films', { kind: 'film' }], ['#series', 'Check for new episodes', { kind: 'series' }], ['#folder/children', 'Check for new videos', { folder: 'children' }]])('%s', async (hash, name, query) => {
    const s = await start(hash); await userEvent.click(await button(name)); expect(s.sent('POST', LOOK).map(c => c.query)).toEqual([query]); expect(s.sent('GET', LOOK)[0]!.query).toEqual(query)
  })
  it('also on a phone', async () => { await start('#films', {}, {}, true); await button('Check for new films') })
  it('not on the first tab: that is all of them together', async () => { await start('#cinema'); await screen.findByRole('region', { name: 'New films' }); expect(screen.queryByRole('button', { name: /^Check for new/ })).toBeNull() })
})

describe('how far it is', () => {
  it('counts up, and then the new ones are there', async () => {
    const s = await start(); await userEvent.click(await button('Check for new films')); const at = await bar(); expect(at).toHaveTextContent('0%'); expect(screen.queryByRole('button', { name: 'Check for new films' })).toBeNull()
    s.to({ busy: true, percent: 43 }); await waitFor(() => expect(at).toHaveTextContent('43%'), { timeout: 3000 }); expect(at).toHaveAttribute('aria-valuenow', '43'); const before = s.sent('GET', '/api/films/home').length
    s.is.rows = [KELP, title(8, 'Night boat')]; s.to({ films: 3 }); await toast('3 new films'); await waitFor(() => expect(s.sent('GET', '/api/films/home').length).toBe(before + 1)); await screen.findByText('Night boat'); await button('Check for new films'); expect(screen.queryByRole('progressbar', { name: /^Checking/ })).toBeNull()
  })
  it('is there too when somebody else began, or the night', async () => { await start('#series', { busy: true, percent: 71 }); expect(await bar()).toHaveTextContent('71%') })
  it('says when it waits for another part', async () => { await start('#films', { busy: true, waits: true }); expect(await bar()).toHaveAccessibleDescription('Waits until another check is ready') })
  it('does not ask again and again while nothing goes on', async () => { const s = await start(); await button('Check for new films'); await new Promise(go => setTimeout(go, 1300)); expect(s.sent('GET', LOOK)).toHaveLength(1) })
})

describe('what it brought', () => {
  it.each([
    ['#films', { films: 1 }, '1 new film'], ['#films', { films: 0, episodes: 4 }, 'Nothing new'], ['#series', { episodes: 5, films: 2 }, '5 new episodes'], ['#series', {}, 'Nothing new'], ['#folder/children', { episodes: 2 }, '2 new videos'], ['#folder/children', { films: 1, episodes: 2 }, '1 new film, 2 new videos'],
    ['#films', { films: 2, wrong: 'themoviedb.org can not be reached.' }, '2 new films. themoviedb.org can not be reached.'], ['#films', { away: ['films'] }, 'The folder films was empty or could not be read completely. What UnTube knows of it stays.'], ['#films', { failed: true }, 'UnTube could not look'],
  ])('%s %j', async (hash, end, says) => { const s = await start(hash, { busy: true, percent: 90 }); await bar(); s.to(end); await toast(says) })
  it('why something is missing comes in the language of who asks', async () => {
    const s = await start('#films', { busy: true, percent: 90 }), { speak } = await import('../src/lib/words'); await bar(); speak('nl', null, { 'themoviedb.org can not be reached.': 'themoviedb.org is niet bereikbaar.' }); s.to({ films: 2, wrong: 'themoviedb.org can not be reached.' }); await toast('2 new films. themoviedb.org is niet bereikbaar.')
  })
  it('says nothing when one opens the page and nothing went on', async () => { await start('#films', { films: 3 }); await button('Check for new films'); await new Promise(go => setTimeout(go, 100)); expect(document.querySelector('.toast')).toBeNull() })
  it('when it can not begin', async () => { await start('#films', {}, { [`POST ${LOOK}`]: () => refuse(404, { error: 'Not found' }) }); await userEvent.click(await button('Check for new films')); await toast('UnTube could not look: Not found'); await button('Check for new films') })
})
