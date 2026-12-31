/** Cinema for a member whom an admin let in: all of it but what is for admins, and what the children one looks after may see. */
import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { NIGHT, open, ROBIN } from './cinema'
import { FINN, openFinn, region } from './finn'
import { search } from '../src/pages/settings/catalog'

const NOOR = { ...ROBIN, id: 2, name: 'Noor', role: 'member' }, button = (name: string | RegExp) => screen.queryByRole('button', { name })
const LOOK = { 'GET /api/films/look': () => ({ busy: false, waits: false, percent: 0, films: 0, episodes: 0, away: [], wrong: '', failed: false }) }
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

describe('what is for admins', () => {
  it('correcting a film is, the rest of its page is not', async () => {
    await open('#films/1', { who: NOOR }); await screen.findByRole('heading', { level: 1, name: 'The night train' }); expect(screen.getByRole('link', { name: 'Play' })).toHaveAttribute('href', '#films/f1'); expect(button('Seen')).not.toBeNull(); expect(button('Add to playlist')).not.toBeNull(); expect(button('Correct')).toBeNull()
  })
  it('looking for new ones is, and nothing asks for that', async () => { const s = await open('#films', { who: NOOR, answers: LOOK }); await screen.findAllByRole('region', { name: 'Recently added' }); expect(button('Surprise me')).not.toBeNull(); expect(button(/^Check for new/)).toBeNull(); expect(s.sent('GET', '/api/films/look')).toEqual([]) })
  it('an admin has both', async () => { await open('#films', { answers: LOOK }); await screen.findByRole('button', { name: 'Check for new films' }); location.hash = '#films/1'; await screen.findByRole('button', { name: 'Correct' }) })
  it('without anything there is no way to a page for admins', async () => {
    const answers = { 'GET /api/films/home': () => ({ going: [], genres: [], rows: [], many: { films: 0, series: 0 } }) }
    await open('#cinema', { who: NOOR, answers }); expect(await screen.findByText('Nothing here yet.')).toBeInTheDocument(); expect(screen.queryByRole('link', { name: 'Admin, Cinema' })).toBeNull()
  })
})

describe('the settings about intros, see also places.test.tsx', () => {
  const found = (cinema: boolean) => search('intros', { several: true, admin: false, cinema }, []).map(h => h.title)
  it('are found by who has Cinema', () => { expect(found(true)).toContain('Skip intros'); expect(found(false)).toEqual([]); expect(search('intros', { several: true, admin: true, cinema: true }, []).map(h => h.title)).toContain('Skip intros') })
})

describe('the children one looks after', () => {
  const LOU = { ...FINN, id: 5, name: 'Lou' }, page = (who: object) => open('#films/1', { who: { ...who, children: [FINN, LOU] }, answers: { 'GET /api/films/title/1': () => ({ ...NIGHT, children: [{ ...FINN, on: true }, { ...LOU, on: false }] }) } })
  it('on the page of a film: whether they see it, and nothing to switch', async () => {
    await page(NOOR); const r = await region('For the children'); expect([...document.querySelectorAll('.for-kids .opt')].map(o => [o.querySelector('strong')!.textContent, o.querySelector('p')!.textContent])).toEqual([['Finn', 'Sees it under “Films”'], ['Lou', 'Does not see it']]); expect(r.queryAllByRole('switch')).toEqual([])
  })
  const item = (id: number, title: string, on: boolean) => ({ id, kind: 'film', title, also: [], year: 2019, age: 6, minutes: 84, videos: 1, seasons: 0, poster: '', on })
  const list = (may: boolean) => openFinn({ hash: '#child/4/films', child: { films: { given: 1 }, films_over: 'tomorrow' }, answers: { 'GET /api/children/4/films': () => ({ may, titles: [item(1, 'Kelp forest', true), item(2, 'The night train', false)] }) } })
  it('on the page of a child: all of them, with what it has', async () => {
    await list(false); const r = await region('What Finn may see'); r.getByText('An admin who looks after Finn chooses these.'); expect(r.queryAllByRole('switch')).toEqual([])
    expect([...document.querySelectorAll('.may-see .opt')].map(o => [o.querySelector('strong')!.textContent, o.querySelector('.has-it')!.textContent])).toEqual([['Kelp forest', 'Chosen'], ['The night train', 'Not chosen']])
    await userEvent.click(within(r.getByRole('radiogroup', { name: 'What' })).getByRole('radio', { name: 'Chosen' })); await waitFor(() => expect([...document.querySelectorAll('.may-see strong')].map(e => e.textContent)).toEqual(['Kelp forest'])); expect(r.getByText('1 of 2')).toBeInTheDocument()
  })
  it('an admin chooses there', async () => { await list(true); const r = await region('What Finn may see'); expect(r.getAllByRole('switch')).toHaveLength(2); expect(document.querySelector('.has-it')).toBeNull(); expect(r.queryByText(/chooses these/)).toBeNull() })
})
