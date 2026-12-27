/** Admin, Cinema: the folders, and what themoviedb.org says. */
import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { choose } from './choose'
import { refuse, video, type Answer } from './library'
import { openApp } from './open'
import { ANSWERS, DEFAULTS, openSettings, row, settle } from './settingsServer'
import type { Settings } from '../src/data/types'

const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [], films: true }, PATH = '/api/admin/films'
const IDLE = { step: '', done: 0, of: 0, percent: 0 }, folder = (name: string, kind: string, more = {}) => ({ name, kind, chosen: false, shown: kind === 'each' ? 'Children' : '', away: false, films: 0, series: 0, episodes: 0, ...more })
const FULL = { folders: [folder('children', 'each', { series: 11, episodes: 890 }), folder('films', 'films', { films: 1048 }), folder('series', 'series', { series: 264, episodes: 14268 })], given: true, looked: new Date(Date.now() - 5 * 60000).toISOString(), key: true, wrong: '', unknown: 21, now: IDLE }
const open = async (is: object = FULL, answers: Record<string, Answer> = {}) => {
  let now = is; localStorage.setItem('untube_me', JSON.stringify(ROBIN))
  const s = await openApp([video('x')], '#admin/films', { settings: DEFAULTS as Partial<Settings>, answers: { ...ANSWERS, 'GET /api/me': () => ROBIN, [`GET ${PATH}`]: () => now, [`PUT ${PATH}`]: () => now, [`POST ${PATH}/look`]: () => ({ ...now, now: { step: 'folders', done: 0, of: 0, percent: 0 } }), ...answers } })
  await settle(); return { ...s, set: (to: object) => { now = to }, saved: () => s.sent('PUT', PATH).map(c => c.body) }
}
const pick = (list: string, name: string) => choose(screen.getByRole('combobox', { name: list }), name)
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

describe('intros and endings', () => {
  const some = (more = {}) => ({ ...FULL, intros: { on: true, busy: false, all: false, done: 1204, of: 14210, ...more } })
  it('says how far it is, and can be turned off', async () => {
    const s = await open(some()); const part = within(screen.getByRole('region', { name: 'Intros and endings' })); part.getByText('1,204 of 14,210 episodes are done, 8%.'); await userEvent.click(part.getByRole('switch', { name: 'Look for intros and endings' })); await waitFor(() => expect(s.saved()).toEqual([{ intros: false }]))
  })
  it('while it is busy, and when it is ready', async () => { await open(some({ busy: true })); screen.getByText('1,204 of 14,210 episodes are done, 8%. UnTube is busy with it now.') })
  it('nothing about how far when it is off', async () => { await open(some({ on: false })); expect(screen.getByRole('switch', { name: 'Look for intros and endings' })).not.toBeChecked(); expect(screen.queryByText(/episodes are done/)).toBeNull() })
  it('and not without episodes', async () => { await open(some({ done: 0, of: 0 })); expect(screen.queryByText(/episodes are done/)).toBeNull() })
  it('all of them now, with how far it is, until it is stopped', async () => {
    const s = await open(some()); s.set(some({ all: true, busy: true })); await userEvent.click(screen.getByRole('button', { name: 'Scan now' })); expect(s.saved()).toEqual([{ intros_all: true }]); await screen.findByText(/8%\. UnTube is busy with it now/)
    s.set(some({ all: true, busy: true, done: 7105 })); await screen.findByText(/7,105 of 14,210 episodes are done, 50%/, {}, { timeout: 6000 })
    s.set(some({ done: 7105 })); await userEvent.click(screen.getByRole('button', { name: 'Stop' })); expect(s.saved().at(-1)).toEqual({ intros_all: false }); await screen.findByRole('button', { name: 'Scan now' })
  }, 12_000)
  it('no button when there is nothing to do, or when it is off', async () => { await open(some({ done: 14210 })); screen.getByText(/episodes are done, 100%/); expect(screen.queryByRole('button', { name: 'Scan now' })).toBeNull() })
  it('it is not ready before it is ready', async () => { await open(some({ done: 14209 })); screen.getByText(/episodes are done, 99%/) })
  it('no button while it is off', async () => { await open(some({ on: false })); expect(screen.queryByRole('button', { name: 'Scan now' })).toBeNull() })
  it('what happens at one is up to everybody', async () => {
    const s = await openSettings('playback'); await pick('Skip intros', 'After 3 seconds'); await waitFor(() => expect(s.sent('PUT', '/api/settings').at(-1)?.body).toMatchObject({ intro_skip: '3' })); expect(screen.getByRole('combobox', { name: 'Skip endings' })).toHaveTextContent('After 5 seconds')
    await pick('Skip endings', 'At once'); await waitFor(() => expect(s.sent('PUT', '/api/settings').at(-1)?.body).toMatchObject({ ending_skip: 'now' }))
  })
})

describe('Admin, Cinema', () => {
  it('stands after storage', async () => { await open(); expect(within(screen.getByRole('navigation', { name: 'Admin' })).getAllByRole('link').map(a => a.textContent)).toEqual(['People', 'Requests', 'Storage', 'Cinema', 'Downloads', 'Sign-in', 'System']) })
  it('the folders and how much is in them', async () => {
    await open(); for (const text of ['/media/children, 11 series, 890 episodes', '/media/films, 1,048 films', '/media/series, 264 series, 14,268 episodes']) screen.getByText(text)
    expect(screen.getByRole('combobox', { name: 'What is in children' })).toHaveTextContent('A series in each folder'); screen.getByText(/never changes, moves or deletes a file/); screen.getByText(/Last looked 5 min ago/)
  })
  it('what a folder is can be said, and left to UnTube again', async () => {
    const s = await open({ ...FULL, folders: [folder('films', 'films', { chosen: true })] }); await pick('What is in films', 'Series'); await waitFor(() => expect(s.saved()).toEqual([{ folder: 'films', kind: 'series' }]))
    await pick('What is in films', 'Let UnTube decide'); await waitFor(() => expect(s.saved()).toHaveLength(2)); expect(s.saved()[1]).toEqual({ folder: 'films', kind: '' })
  })
  it('a folder can have a place of its own in the menu', async () => {
    const s = await open(), before = s.sent('GET', '/api/me').length, field = (of: string) => screen.getByLabelText<HTMLInputElement>(`Name of ${of} in the menu`); expect(field('children').value).toBe('Children'); expect(field('films').value).toBe(''); expect(field('films').placeholder).toBe('Name in the menu')
    await userEvent.clear(field('children')); await userEvent.type(field('children'), 'Kids videos{Enter}'); await waitFor(() => expect(s.saved()).toEqual([{ folder: 'children', shown: 'Kids videos' }])); await waitFor(() => expect(s.sent('GET', '/api/me').length).toBe(before + 1))
  })
  it('and for a person alone, while nobody signs in', async () => {
    const s = await openSettings('downloads', { films: true, shelves: [] }, { [`GET ${PATH}`]: () => FULL, [`PUT ${PATH}`]: () => FULL }), link = () => within(screen.getByRole('navigation', { name: 'Main' })).queryByRole('link', { name: 'Cinema' })
    const field = await screen.findByLabelText<HTMLInputElement>('Name of children in the menu'), before = s.sent('GET', '/api/settings').length; expect(link()).not.toBeNull(); s.settings = { ...s.settings, shelves: [{ folder: 'children', name: 'Kids videos' }] }
    await userEvent.clear(field); await userEvent.type(field, 'Kids videos{Enter}'); await waitFor(() => expect(s.sent('GET', '/api/settings').length).toBe(before + 1)); await waitFor(() => expect(s.lib.shelfName('children')).toBe('Kids videos'))
  })
  it('looks now, and says how far it is', async () => {
    const s = await open(); s.set({ ...FULL, now: { step: 'details', done: 312, of: 1311, percent: 74 } }); await userEvent.click(screen.getByRole('button', { name: 'Look now' })); expect(s.sent('POST', PATH + '/look')).toHaveLength(1)
    await screen.findByText('Looking through the folders'); expect(screen.getByRole('button', { name: 'Looking, 0%' })).toBeDisabled(); await screen.findByText('Getting titles and posters, 312 of 1,311', {}, { timeout: 4000 }); expect(screen.getByRole('button', { name: 'Looking, 74%' })).toBeDisabled(); s.set(FULL); await screen.findByRole('button', { name: 'Look now' }, { timeout: 4000 })
  })
  it('a disk that is away', async () => { await open({ ...FULL, folders: [folder('films', 'films', { films: 3, away: true })] }); screen.getByText(/could not be read completely/) })
  it('says how to give it a folder', async () => { await open({ ...FULL, folders: [], given: false, looked: '', key: false }); screen.getByText(/as \/media\/films/); expect(screen.queryByRole('button', { name: 'Look now' })).toBeNull() })
  it('the key is asked, and never shown', async () => {
    const s = await open({ ...FULL, key: false, unknown: 0 }), key = screen.getByLabelText<HTMLInputElement>('Key of themoviedb.org'); expect(key.type).toBe('password'); await userEvent.type(key, 'a'.repeat(32) + '{Enter}')
    await waitFor(() => expect(s.saved()).toEqual([{ key: 'a'.repeat(32) }])); expect(key.value).toBe('')
  })
  it('says what is wrong with it', async () => { await open({ ...FULL, key: false }, { [`PUT ${PATH}`]: () => refuse(400, { error: 'themoviedb.org does not accept this key.' }) }); await userEvent.type(screen.getByLabelText('Key of themoviedb.org'), 'b{Enter}'); await waitFor(() => within(row('films_key')).getByText('themoviedb.org does not accept this key.')) })
  it('takes it away again', async () => { const s = await open(); expect(screen.getByLabelText('Key of themoviedb.org')).toHaveAttribute('placeholder', 'Saved. Type a new one to change it'); await userEvent.click(screen.getByRole('button', { name: 'Remove' })); await waitFor(() => expect(s.saved()).toEqual([{ key: '' }])) })
  it('why it stopped, and how many it does not know', async () => { await open({ ...FULL, wrong: 'themoviedb.org can not be reached.' }); screen.getByText('themoviedb.org can not be reached.'); screen.getByText(/does not know 21 of them/) })
  it('says where it comes from, as they ask', async () => { await open(); expect(screen.getByRole('link', { name: 'The Movie Database' })).toHaveAttribute('href', 'https://www.themoviedb.org'); expect(screen.getByAltText('TMDB')).toBeInTheDocument(); expect(document.querySelector('.credits')).toHaveTextContent('UnTube uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.') })
})
