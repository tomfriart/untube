/** Sharing what one watches: whom to ask, the link, and going on wherever one goes in UnTube. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { film } from './film'
import { open as openCinema } from './cinema'
import type { Answer } from './library'
import { MILA, party, ROBIN as HOST } from './together'
import { settle, watch } from './watching'

const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0 }, SAM = { ...ROBIN, id: 3, name: 'Sam', role: 'member' }, LOU = { ...ROBIN, id: 4, name: 'Lou', role: 'child' }
const NOOR = { ...ROBIN, id: 2, name: 'Noor', role: 'member', pin: 0, asks: false, password_at: '', shared: false, others: [ROBIN, SAM, LOU] }, LINK = 'https://tube.example.com/together/CODE'
const as = (who: object | null) => { localStorage.clear(); if (who) localStorage.setItem('untube_me', JSON.stringify(who)); return { 'GET /api/me': () => who } as Record<string, Answer> }
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
const toast = (text: string | RegExp) => screen.findByText(text, { selector: '.toast span' }), strip = () => screen.findByRole('region', { name: 'Watching together' }), title = (name: string) => screen.findByRole('heading', { level: 1, name })
let room: ReturnType<typeof party>
type How = Parameters<typeof watch>[0]
const page = async ({ answers = {}, who = NOOR as object | null, link = LINK, ...how }: How & { who?: object | null; link?: string } = {}) => {
  room = party({ video: { id: 'x', kind: 'video', title: 'Title of x', duration: 600 }, people: [{ ...HOST, name: 'Noor', person: 2 }] })
  const s = await watch({ ...how, answers: { ...as(who), ...room.answers, 'POST /api/together': ({ body }) => ({ code: 'CODE', seat: 'SEAT', link: (body as { link: boolean }).link ? link : '' }), ...answers } }); s.media.ready(); return s
}
const sheet = async () => { await press('Together'); return within(await screen.findByRole('dialog', { name: 'Watch together' })) }
const party_ = async () => (await import('../src/together/now')).party
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })
afterEach(async () => { (await party_()).peek()?.leave(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('whom to ask', () => {
  it('people of UnTube, but no children; then the player waits', async () => {
    const s = await page(); expect(s.media.el().paused).toBe(false); const d = await sheet(), start = d.getByRole('button', { name: 'Start' }); expect(d.getByText('Title of x')).toBeTruthy(); expect(d.getAllByRole('checkbox').map(b => b.lastChild!.textContent)).toEqual(['Robin', 'Sam']); expect(start).toBeDisabled()
    await userEvent.click(d.getByRole('checkbox', { name: 'Sam' })); await userEvent.click(d.getByRole('switch', { name: 'Others may pause and jump' })); await userEvent.click(start)
    await toast('Sam got a message'); expect(s.sent('POST', '/api/together').map(c => c.body)).toEqual([{ video: 'x', asked: [3], link: false, password: '', may: false }]); expect(screen.queryByRole('dialog')).toBeNull(); expect(s.media.el().paused).toBe(true)
    expect(within(await strip()).getByText('Waiting for the others')).toBeTruthy(); expect(screen.queryByRole('button', { name: 'Together' })).toBeNull()
  })
  it('anyone with the link, with a password', async () => {
    const s = await page(), d = await sheet(); expect(d.queryByLabelText('Password (optional)')).toBeNull(); await userEvent.click(d.getByRole('switch', { name: 'Anyone with the link' })); await userEvent.type(d.getByLabelText('Password (optional)'), ' kelp '); await userEvent.click(d.getByRole('button', { name: 'Start' }))
    const ready = within(await screen.findByRole('dialog', { name: 'The link is ready' })); expect(ready.getByText(LINK)).toBeTruthy(); expect(ready.getByText('kelp')).toBeTruthy(); expect(ready.queryByText(/got a message/)).toBeNull(); expect(ready.queryByText(/home network/)).toBeNull(); expect(s.sent('POST', '/api/together')[0]!.body).toEqual({ video: 'x', asked: [], link: true, password: 'kelp', may: true })
    await userEvent.click(ready.getByRole('button', { name: 'Done' })); expect(screen.queryByRole('dialog')).toBeNull(); expect(within(await strip()).getByRole('button', { name: 'Copy link' })).toBeTruthy()
  })
  it('both', async () => { await page(); const d = await sheet(); await userEvent.click(d.getByRole('checkbox', { name: 'Robin' })); await userEvent.click(d.getByRole('checkbox', { name: 'Sam' })); await userEvent.click(d.getByRole('switch', { name: 'Anyone with the link' })); await userEvent.click(d.getByRole('button', { name: 'Start' })); expect(await screen.findByText('Robin and Sam got a message.')).toBeTruthy() })
  it('says where a link without https works', async () => { await page({ link: 'http://192.0.2.7:3987/together/CODE' }); const d = await sheet(); await userEvent.click(d.getByRole('switch', { name: 'Anyone with the link' })); await userEvent.click(d.getByRole('button', { name: 'Start' })); expect(await screen.findByText(/may only work in your home network/)).toBeTruthy() })
  describe('and something before UnTube', () => {
    const STOPS = /^A page to sign in stands before UnTube at tube\.example\.com and stops whoever opens a link\. It has to let everything under \/together\/ through\. In Pangolin that is the path \/together\/\*\.$/
    const ready = async (links: string, at = 'tube.example.com', link = LINK) => { const s = await page({ link, answers: { 'GET /api/together/way': () => ({ links, at }) } }), d = await sheet(); await userEvent.click(d.getByRole('switch', { name: 'Anyone with the link' })); expect(s.sent('GET', '/api/together/way')).toHaveLength(0); await userEvent.click(d.getByRole('button', { name: 'Start' })); await screen.findByRole('dialog', { name: 'The link is ready' }); await waitFor(() => expect(s.sent('GET', '/api/together/way')).toHaveLength(1)); await settle() }
    it('stops the link: that is said before it is sent', async () => { await ready('kept out'); expect(await screen.findByText(STOPS)).toBeTruthy() })
    it('stands at another address than the link', async () => { await ready('kept out', 'elsewhere.example.com'); expect(screen.queryByText(STOPS)).toBeNull(); expect(screen.queryByText(/page to sign in/)).toBeNull() })
    it.each(['fine', 'unknown'])('is not there as far as one can see: %s', async links => { await ready(links); expect(screen.queryByText(/page to sign in/)).toBeNull() })
  })
  it('stays open when it did not work', async () => { await page({ answers: { 'POST /api/together': () => new Error('An admin switched links off.') } }); const d = await sheet(); await userEvent.click(d.getByRole('checkbox', { name: 'Sam' })); await userEvent.click(d.getByRole('button', { name: 'Start' })); expect(await d.findByRole('alert')).toHaveTextContent('An admin switched links off.'); expect((await party_()).value).toBeNull(); expect(d.getByRole('button', { name: 'Start' })).toBeEnabled() })
  it('a name while nobody signs in', async () => {
    const s = await page({ who: null }), d = await sheet(); expect(d.queryByRole('checkbox')).toBeNull(); expect(d.queryByRole('switch', { name: 'Anyone with the link' })).toBeNull(); await userEvent.click(d.getByRole('button', { name: 'Start' })); expect(d.getByRole('alert')).toHaveTextContent('Fill in a name first'); expect(d.getByLabelText('Your name')).toHaveFocus()
    await userEvent.type(d.getByLabelText('Your name'), 'Robin'); await userEvent.click(d.getByRole('button', { name: 'Start' })); await screen.findByRole('dialog', { name: 'The link is ready' }); expect(s.sent('POST', '/api/together')[0]!.body).toMatchObject({ link: true, name: 'Robin' }); expect(localStorage.getItem('untube_together_name')).toBe('"Robin"')
  })
  it('no link where an admin does not want them', async () => { await page({ settings: { together_links: false } }); const d = await sheet(); expect(d.queryByRole('switch', { name: 'Anyone with the link' })).toBeNull(); expect(d.getByRole('checkbox', { name: 'Sam' })).toBeTruthy() })
  it.each([['nobody to ask and no links', { ...NOOR, others: [LOU], children: [LOU] }], ['links off while nobody signs in', null]])('not with %s', async (_, who) => { await page({ who, settings: { together_links: false } }); await press('Playlist'); expect(screen.queryByRole('button', { name: 'Together' })).toBeNull() })
  it('stands in the menu on a phone', async () => { await page({ phone: true }); await press('More for this video'); await userEvent.click(await screen.findByRole('menuitem', { name: 'Watch together' })); expect(await screen.findByRole('dialog', { name: 'Watch together' })).toBeTruthy() })
  it('a film', async () => {
    room = party({ video: { id: 'f1', kind: 'film', title: 'The night train', duration: 5400 } }); const s = await openCinema('#films/f1', { who: { ...ROBIN, pin: 0, asks: false, password_at: '', shared: false, others: [SAM], films: true, shelves: [] }, answers: { ...room.answers, 'GET /api/films/f1': () => film(), 'POST /api/together': () => ({ code: 'CODE', seat: 'SEAT', link: '' }) } })
    await title('The night train'); await press('Watch together'); const d = within(await screen.findByRole('dialog', { name: 'Watch together' })); expect(d.getByText('The night train')).toBeTruthy(); await userEvent.click(d.getByRole('checkbox', { name: 'Sam' })); await userEvent.click(d.getByRole('button', { name: 'Start' })); await strip(); expect(s.sent('POST', '/api/together')[0]!.body).toMatchObject({ video: 'f1' })
  })
})

describe('while one shares', () => {
  const start = async (how: Parameters<typeof page>[0] = {}) => { const s = await page(how), d = await sheet(); await userEvent.click(d.getByRole('checkbox', { name: 'Sam' })); await userEvent.click(d.getByRole('button', { name: 'Start' })); await strip(); await waitFor(async () => expect((await party_()).value!.tied).toBe(true)); return s }
  const says = (s: { sent: (m: string, p: string) => { body: unknown }[] }) => s.sent('POST', '/together/CODE/SEAT/now').map(c => (c.body as { video?: string | null }).video)
  it('never says first that there is no player', async () => { const s = await start(); await waitFor(() => expect(says(s).length).toBeGreaterThan(0)); expect(says(s)[0]).toBe('x') })
  it('goes on with another video, and on another page a bar says so', async () => {
    const s = await start(), { go } = await import('../src/shell/router'); act(() => go({ page: 'watch', id: 'y' })); await title('Title of y'); await waitFor(() => expect(document.querySelector('video')!.getAttribute('src')).toContain('y')); s.media.ready(); await waitFor(() => expect(says(s).at(-1)).toBe('y')); expect(await strip()).toBeTruthy(); expect(screen.queryByText('Watching together goes on')).toBeNull()
    act(() => go({ page: 'later' })); await title('Watch Later'); const bar = within((await screen.findByText('Watching together goes on')).closest<HTMLElement>('.tog-bar')!); expect(says(s).at(-1)).toBeNull(); await userEvent.click(bar.getByRole('button', { name: 'Back to the video' })); await title('Title of y'); await strip(); await waitFor(() => expect(screen.queryByText('Watching together goes on')).toBeNull())
  })
  it('stops there too', async () => { await start(); const { go } = await import('../src/shell/router'); act(() => go({ page: 'later' })); const bar = within((await screen.findByText('Watching together goes on')).closest<HTMLElement>('.tog-bar')!); await userEvent.click(bar.getByRole('button', { name: 'Stop' })); expect(room.left).toBe(1); await waitFor(() => expect(screen.queryByText('Watching together goes on')).toBeNull()) })
  it('is over', async () => { await start({ answers: {} }); const now = (await party_()).value!; act(() => { now.end.value = 'over' }); await toast('Watching together is over'); expect(screen.queryByRole('region', { name: 'Watching together' })).toBeNull(); expect(await screen.findByRole('button', { name: 'Together' })).toBeTruthy() })
  it('somebody else pauses it here too', async () => { const s = await start(); void s.media.el().play(); await settle(); act(() => { room.hear({ n: 2, people: [...room.now.people, MILA], paused: true, at: 40, said: { n: 1, who: 3, name: 'Mila', what: 'pause', at: 40 } }) }); await waitFor(() => expect(s.media.el().paused).toBe(true)); expect(await screen.findByText('Mila pressed pause', { selector: '.tog-said span' })).toBeTruthy() })
  it('the page is not loaded anew under it, and the door ends it', async () => {
    await start(); const { go } = await import('../src/shell/router'), { startUpdates, page: loads } = await import('../src/data/update'), again = vi.spyOn(loads, 'reload').mockImplementation(() => {}); act(() => go({ page: 'later' })); await title('Watch Later'); vi.useFakeTimers({ toFake: ['Date'] }); const stop = startUpdates('/assets/index-old.js'), was = globalThis.fetch
    vi.stubGlobal('fetch', (path: string, how: RequestInit) => path === '/' ? Promise.resolve(new Response('<script src="/assets/index-new.js">')) : was(path, how)); vi.setSystemTime(Date.now() + 60_000); document.dispatchEvent(new Event('visibilitychange')); await settle(40); expect(again).not.toHaveBeenCalled(); stop()
    const { knock } = await import('../src/data/me'); act(() => knock('who')); expect((await party_()).value).toBeNull(); expect(room.left).toBe(1)
  })
})

describe('what an admin decides', () => {
  it('whether there are links', async () => {
    const { openSettings, inRow } = await import('./settingsServer'), s = await openSettings('system'), links = await waitFor(() => inRow('together_links').getByRole('switch')); expect(links).toBeChecked(); await userEvent.click(links)
    await waitFor(() => expect(s.sent('PUT', '/api/settings').at(-1)?.body).toEqual({ together_links: false })); expect(links).not.toBeChecked(); expect(screen.getByRole('heading', { name: 'Watch together' })).toBeTruthy()
  })
  it('sees when a page to sign in stops them, as long as there are links', async () => {
    const { openSettings, row, inRow } = await import('./settingsServer'); await openSettings('system', {}, { 'GET /api/together/way': () => ({ links: 'kept out', at: 'tube.example.com' }) })
    await waitFor(() => expect(row('together_links')).toHaveTextContent('A page to sign in stands before UnTube at tube.example.com and stops whoever opens a link.')); await userEvent.click(inRow('together_links').getByRole('switch')); await waitFor(() => expect(row('together_links')).not.toHaveTextContent('A page to sign in'))
  })
})
