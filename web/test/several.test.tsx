import { fireEvent, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refuse, video, type Answer } from './library'
import { openApp } from './open'
import { answer, ANSWERS, DEFAULTS, inRow, openSettings, press } from './settingsServer'
import { navigatorWith } from './setup'

const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '2026-11-03T10:00:00+00:00', shared: false, others: [] as object[] }
const NOOR = { ...ROBIN, id: 2, name: 'Noor', role: 'member' }
const as = (who: object) => localStorage.setItem('untube_me', JSON.stringify(who))
/** The page would be loaded anew; here that only counts. */
const reloads = async () => { const { page } = await import('../src/data/update'); page.reload = vi.fn(); return page.reload }
const dialog = async (name: string) => within(await screen.findByRole('dialog', { name }))
const headings = () => within(screen.getByRole('main')).getAllByRole('heading', { level: 2 }).map(h => h.textContent)
const toast = (text: string | RegExp) => screen.findByText(text, { selector: '.toast span' })
const kept = () => JSON.parse(localStorage.getItem('untube_me') ?? 'null')
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

describe('the downloads of everybody', () => {
  const job = (video_id: string, more: object) => ({ video_id, title: `Video ${video_id}`, state: 'queued', attempts: 0, priority: 0, waiting_reason: 'Queued', next_attempt: '', last_error: '', people: 1, ...more })
  const ALL = { 'GET /api/admin/downloads': () => ({ queue: [job('a', { state: 'downloading', people: 2 }), job('b', {}), job('c', { waiting_reason: 'Nobody has room', attempts: 1, people: 3 })], max_attempts: 6 }) }
  const list = async (answers: Record<string, Answer> = {}) => { as(ROBIN); const s = await openApp([video('x')], '#admin/downloads', { answers: { ...ANSWERS, 'GET /api/admin/settings': () => ({ ...DEFAULTS, highest_quality: '' }), ...ALL, ...answers } }); await inQueue().findByText('Video a'); return s }
  const inQueue = () => ({ findByText: (t: string) => waitFor(() => inRow('queue').getByText(t)) }), pick = async (of: string, what: string) => { await userEvent.click(await screen.findByRole('button', { name: `Options for ${of}` })); await userEvent.click(screen.getByRole('menuitem', { name: what })) }

  it('says for how many, without names', async () => {
    const s = await list(); expect([...document.querySelectorAll('[data-at=queue] .opt-text > .mut:nth-child(2)')].map(e => e.textContent)).toEqual(['Downloading now, for 2 people', 'Next in line, for 1 person', 'Tried 1 of 6 times, waits until somebody who wants it has room, for 3 people']); expect(s.sent('GET', '/api/downloads/queue')).toEqual([])
  })
  it('moves, tries again and orders one, for everybody', async () => {
    const s = await list({ 'PUT /api/admin/downloads/b': () => ({ ok: true }), 'PUT /api/admin/downloads': () => ({ ok: true, queued: 2 }) }); for (const what of ['Download first', 'Try again now']) await pick('Video b', what); await userEvent.click(await screen.findByRole('button', { name: 'Options for Video b' })); await userEvent.click(screen.getByRole('menuitemradio', { name: 'Urgent' }))
    await waitFor(() => expect(s.sent('PUT', '/api/admin/downloads/b').map(c => c.body)).toEqual([{ do: 'first' }, { do: 'again' }, { priority: 100 }])); await press('Try all again', 'queue'); await waitFor(() => expect(s.sent('PUT', '/api/admin/downloads').map(c => c.body)).toEqual([{ do: 'again' }]))
  })
  it('stops one for everybody, after a question', async () => {
    const s = await list({ 'DELETE /api/admin/downloads/a': () => ({ ok: true }) }); await pick('Video a', 'Stop for everybody'); const d = await dialog('Stop it for everybody?'); d.getByText(/2 people want this video/); await userEvent.click(d.getByRole('button', { name: 'Cancel' })); expect(s.sent('DELETE', '/api/admin/downloads/a')).toEqual([])
    await pick('Video a', 'Stop for everybody'); await userEvent.click((await dialog('Stop it for everybody?')).getByRole('button', { name: 'Stop' })); await toast('Stopped for everybody'); expect(s.sent('DELETE', '/api/admin/downloads/a')).toHaveLength(1)
  })
})

describe('turning it on', () => {
  const answers = (more: Record<string, Answer> = {}) => ({ 'POST /api/several': () => ({ ok: true, person: 1, look: {} }), 'GET /api/me': () => ROBIN, ...more })
  const fill = async (name: string, password: string) => { const d = await dialog('Who are you?'); if (name) await userEvent.type(d.getByLabelText('Name'), name); if (password) await userEvent.type(d.getByLabelText('Password'), password); await userEvent.click(d.getByRole('button', { name: 'Turn on' })); return d }

  it('stands first under System', async () => { await openSettings('system'); expect(headings()[0]).toBe('Several people'); await press('Set up'); expect((await dialog('Who are you?')).getByLabelText('Name')).toHaveFocus() })
  it('leads to the page with people, signed in', async () => {
    const s = await openSettings('system', {}, answers()), reload = await reloads(); localStorage.setItem('untube_api_key', 'k'); await press('Set up'); await fill('Robin', 'a long password')
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1)); expect(s.sent('POST', '/api/several').map(c => c.body)).toEqual([{ name: 'Robin', password: 'a long password', device: { name: expect.any(String), kind: 'computer' } }])
    expect([location.hash, kept().name, localStorage.getItem('untube_api_key')]).toEqual(['#admin/people', 'Robin', null])
  })
  it('an empty field gets the focus, and nothing is sent', async () => {
    const s = await openSettings('system', {}, answers()); await press('Set up'); const d = await fill('', 'a long password'); expect(d.getByLabelText('Name')).toHaveFocus(); await userEvent.type(d.getByLabelText('Name'), 'Robin'); await userEvent.clear(d.getByLabelText('Password'))
    await userEvent.click(d.getByRole('button', { name: 'Turn on' })); expect(d.getByLabelText('Password')).toHaveFocus(); expect(s.sent('POST', '/api/several')).toEqual([])
  })
  it('says why the server does not want it, and stays', async () => {
    const reload = vi.fn(), s = await openSettings('system', {}, answers({ 'POST /api/several': () => refuse(400, { error: 'A password has at least 8 characters.' }) })); await press('Set up'); const d = await fill('Robin', 'short')
    expect(await d.findByRole('alert')).toHaveTextContent('A password has at least 8 characters.'); expect([reload.mock.calls.length, kept(), d.getByRole<HTMLButtonElement>('button', { name: 'Turn on' }).disabled]).toEqual([0, null, false]); expect(s.sent('GET', '/api/me')).toEqual([])
  })
  it('is on, but who it is does not arrive: starts over all the same', async () => { await openSettings('system', {}, answers({ 'GET /api/me': () => refuse(502, {}) })); const reload = await reloads(); await press('Set up'); await fill('Robin', 'a long password'); await waitFor(() => expect(reload).toHaveBeenCalledTimes(1)); expect(location.hash).toBe('#admin/people') })
  it('sends once, however often one presses, and can be left', async () => {
    const s = await openSettings('system', {}, answers({ 'POST /api/several': () => new Promise(() => {}) })); await press('Set up'); const d = await fill('Robin', 'a long password'); expect(d.getByRole('button', { name: 'Turn on' })).toBeDisabled(); await userEvent.type(d.getByLabelText('Name'), '{Enter}'); expect(s.sent('POST', '/api/several')).toHaveLength(1)
    await userEvent.click(d.getByRole('button', { name: 'Cancel' })); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('is not offered once people sign in, also not by the search', async () => {
    as(ROBIN); await openSettings('system'); await waitFor(() => expect(location.hash).toBe('#admin/system')); await waitFor(() => expect(headings()[0]).toBe('This UnTube')); expect(headings()).not.toContain('Several people'); await userEvent.type(screen.getByRole('textbox', { name: 'Find a setting' }), 'set it up'); await screen.findByText('No setting matches')
  })
  it('alone the search knows it, and nothing about a PIN', async () => {
    await openSettings('playback'); const q = screen.getByRole('textbox', { name: 'Find a setting' }); await userEvent.type(q, 'several'); expect((await screen.findAllByRole('link', { name: /Several people|Set it up/ })).length).toBe(2)
    await userEvent.clear(q); await userEvent.type(q, 'for who’s watching'); await screen.findByText('No setting matches')
  })
})

describe('the own menu', () => {
  const menu = async (name = 'Robin') => { await userEvent.click(screen.getByRole('button', { name: `${name}, your menu` })); return within(screen.getByRole('menu')) }
  const people = [{ ...ROBIN, pin: 4 }]
  const door = { 'GET /api/door': () => ({ on: true, at: 'who', shared: false, people, admin: 'Robin' }) }

  it.each([true, false])('is not there while nobody signs in (phone: %s)', async phone => { await openApp([video('x')], '#feed', { phone }); expect(screen.queryByRole('button', { name: /your menu/ })).toBeNull() })
  it('on a phone it stands in the feed only', async () => { as(ROBIN); await openApp([video('x')], '#feed', { phone: true }); screen.getByRole('button', { name: 'Robin, your menu' }); await userEvent.click(screen.getByRole('link', { name: 'Library' })); await screen.findByRole('heading', { level: 1, name: 'Library' }); await waitFor(() => expect(screen.queryByRole('button', { name: /your menu/ })).toBeNull()) })
  it('on a computer it stands in the side menu, on every page', async () => { as(NOOR); await openApp([video('x')], '#library'); expect(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: 'Noor, your menu' })).toHaveTextContent('NNoorMember') })
  it('says who one is, and leads to the pages', async () => {
    as(ROBIN); await openApp([video('x')], '#feed', { phone: true, answers: { 'GET /api/admin/people': () => [] } }); const m = await menu(); expect(m.getAllByRole('menuitem').map(i => i.textContent)).toEqual(['Admin', 'My account', 'Switch person', 'Sign out'])
    expect(document.querySelector('.menu-me')).toHaveTextContent(/^RRobinAdmin$/); await userEvent.click(m.getByRole('menuitem', { name: 'Admin' })); expect(location.hash).toBe('#admin/people')
  })
  it('shows each child as its own figure, and a grown-up as on every page', async () => {
    as({ ...ROBIN, children: [{ id: 4, name: 'Finn', role: 'child', shape: 'sun', tint: 0, photo: 0 }, { id: 5, name: 'Lou', role: 'child', shape: '', tint: 3, photo: 0 }] }); await openApp([video('x')], '#feed', { phone: true }); const m = await menu()
    expect(m.getAllByRole('menuitem').filter(i => i.querySelector('.fig')).map(i => i.textContent)).toEqual(['Finn', 'Lou']); expect(document.querySelector('.menu-me .fig')).toBeNull()
  })
  it('a member has no Admin, and gets to the account', async () => { as(NOOR); await openApp([video('x')], '#feed', { phone: true }); const m = await menu('Noor'); expect(m.queryByRole('menuitem', { name: 'Admin' })).toBeNull(); await userEvent.click(m.getByRole('menuitem', { name: 'My account' })); expect(location.hash).toBe('#settings/you'); await screen.findByRole('heading', { level: 2, name: 'Signing in' }) })
  it('switching asks who is watching', async () => {
    as(ROBIN); const s = await openApp([video('x')], '#feed', { answers: { ...door, 'POST /api/door/leave': () => ({ ok: true, at: 'who' }) } }); await userEvent.click((await menu()).getByRole('menuitem', { name: 'Switch person' }))
    await screen.findByRole('heading', { level: 1, name: 'Who’s watching?' }); expect(s.sent('POST', '/api/door/leave')).toHaveLength(1); expect(kept().name).toBe('Robin') // whoever comes in next clears it, if it is somebody else
  })
  it('a video that plays stops first, so that its place is saved', async () => {
    as(ROBIN); const s = await openApp([video('x')], '#feed', { answers: { ...door, 'POST /api/door/leave': () => ({ ok: true, at: 'who' }) } }), film = document.body.appendChild(document.createElement('video')), sent: number[] = []; let paused = false
    Object.defineProperty(film, 'paused', { get: () => paused }); film.pause = () => { setTimeout(() => { paused = true; sent.push(s.sent('POST', '/api/door/leave').length); film.dispatchEvent(new Event('pause')) }, 50) }
    await userEvent.click((await menu()).getByRole('menuitem', { name: 'Switch person' })); await waitFor(() => expect(s.sent('POST', '/api/door/leave')).toHaveLength(1)); film.remove(); expect(sent).toEqual([0])
  })
  it('what the page was still saving arrives first', async () => {
    as(ROBIN); let arrive!: () => void; const s = await openApp([video('x')], '#feed', { answers: { ...door, 'PUT /api/progress/x': () => new Promise(r => { arrive = () => r({ ok: true }) }) } }), { background } = await import('../src/lib/api'); void background('/api/progress/x', { method: 'PUT', json: { time: 9 } })
    await userEvent.click((await menu()).getByRole('menuitem', { name: 'Switch person' })); await new Promise(r => setTimeout(r, 50)); expect(s.sent('POST', '/api/door/leave')).toEqual([]); arrive(); await waitFor(() => expect(s.sent('POST', '/api/door/leave')).toHaveLength(1))
  })
  it('without a connection nothing changes, and it says so', async () => { as(ROBIN); const s = await openApp([video('x')], '#feed'); const m = await menu(); s.down = true; await userEvent.click(m.getByRole('menuitem', { name: 'Switch person' })); await toast('Not switched: No connection to UnTube.'); screen.getByRole('heading', { level: 1, name: 'Feed' }) })
  it('signing out asks first, and then nothing of that person stays', async () => {
    as(ROBIN); const s = await openApp([video('x')], '#library', { answers: { 'GET /api/door': () => ({ on: true, at: 'who', shared: false, people: [NOOR], admin: 'Robin' }), 'POST /api/door/sign-out': () => ({ ok: true, at: 'who' }) } })
    await userEvent.click((await menu()).getByRole('menuitem', { name: 'Sign out' })); await answer('Cancel'); expect(s.sent('POST', '/api/door/sign-out')).toEqual([]); localStorage.setItem('untube_view', '{}')
    await userEvent.click((await menu()).getByRole('menuitem', { name: 'Sign out' })); await answer('Sign out'); await screen.findByRole('heading', { level: 1, name: 'Who’s watching?' }); expect([kept(), localStorage.getItem('untube_view'), location.hash]).toEqual([null, null, '#feed'])
  })
})

describe('Settings, You', () => {
  const put = { 'PUT /api/me/pin': () => ({ ok: true, pin: 4 }), 'PUT /api/me/password': () => ({ ok: true }) }
  const tabs = () => within(screen.getByRole('navigation', { name: 'Settings' })).getAllByRole('link').map(a => a.textContent)
  const keys = async (digits: string) => { for (const d of digits) await userEvent.click(screen.getByRole('button', { name: d })) }

  it('is the first page once people sign in, and Settings opens with it', async () => {
    as(NOOR); await openSettings('playback'); expect(tabs()[0]).toBe('You'); expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '#settings/you')
  })
  it('alone it is not there', async () => { await openSettings('you'); expect(tabs()[0]).toBe('Downloads'); expect(screen.getByRole('link', { name: 'Downloads' })).toHaveAttribute('aria-current', 'page'); expect(headings()).toContain('Get videos'); expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '#settings/downloads') })
  it('says when the password was changed', async () => { as(NOOR); await openSettings('you'); expect(inRow('password').getByText(/^Changed on 3 November/)).toBeTruthy(); expect(inRow('pin').getAllByRole('button').map(b => b.textContent)).toEqual(['Set']) })
  it('a PIN is typed twice', async () => {
    as(NOOR); const s = await openSettings('you', {}, put); await press('Set', 'pin'); await screen.findByRole('heading', { name: 'Choose a PIN' }); expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    await keys('258'); expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled(); await keys('0'); await userEvent.click(screen.getByRole('button', { name: 'Next' })); await screen.findByRole('heading', { name: 'Once more' }); expect(screen.getByRole('img', { name: '0 of 4 digits' })).toBeTruthy()
    await keys('2580'); await toast('Your PIN is set'); expect(s.sent('PUT', '/api/me/pin').map(c => c.body)).toEqual([{ pin: '2580' }]); expect(screen.queryByRole('heading', { name: 'Once more' })).toBeNull()
  })
  it('works with a keyboard, up to 6 digits', async () => {
    as(NOOR); const s = await openSettings('you', {}, put); await press('Set', 'pin'); await userEvent.keyboard('12{Enter}34567{Backspace}6'); expect(screen.getByRole('img', { name: '6 of 6 digits' })).toBeTruthy()
    await userEvent.keyboard('{Enter}'); await screen.findByRole('heading', { name: 'Once more' }); await userEvent.keyboard('123456'); await waitFor(() => expect(s.sent('PUT', '/api/me/pin').map(c => c.body)).toEqual([{ pin: '123456' }]))
  })
  it('while the server looks at it, nothing changes', async () => { as(NOOR); await openSettings('you', {}, { 'PUT /api/me/pin': () => new Promise(() => {}) }); await press('Set', 'pin'); await userEvent.keyboard('2580{Enter}2580{Backspace}'); screen.getByRole('img', { name: '4 of 4 digits' }) })
  it('takes nothing but digits: no shortcuts, no key that is held, no letter', async () => {
    as(NOOR); await openSettings('you', {}, put); await press('Set', 'pin'); await userEvent.keyboard('2580'); const key = (init: KeyboardEventInit) => fireEvent.keyDown(document.activeElement!, { key: '1', bubbles: true, ...init })
    key({ ctrlKey: true }); key({ metaKey: true }); key({ altKey: true }); key({ repeat: true }); await userEvent.keyboard('a'); const dots = screen.getByRole('img', { name: '4 of 6 digits' }); expect([...dots.children].map(i => i.className)).toEqual(['on', 'on', 'on', 'on', '', '']); screen.getByRole('heading', { name: 'Choose a PIN' })
  })
  it('Enter on the button to close it closes it', async () => { as(NOOR); await openSettings('you', {}, put); await press('Set', 'pin'); await userEvent.keyboard('2580'); screen.getByRole('button', { name: 'Cancel' }).focus(); await userEvent.keyboard('{Enter}'); expect(screen.queryByRole('heading', { name: 'Choose a PIN' })).toBeNull(); expect(screen.queryByRole('heading', { name: 'Once more' })).toBeNull() })
  it('two that differ: starts again, and says so', async () => {
    as(NOOR); const s = await openSettings('you', {}, put); await press('Set', 'pin'); await userEvent.keyboard('2580{Enter}2581'); expect(await screen.findByRole('alert')).toHaveTextContent('Those two were not the same. Start again.'); screen.getByRole('heading', { name: 'Choose a PIN' }); screen.getByRole('img', { name: '0 of 6 digits' })
    await userEvent.keyboard('9'); expect(screen.queryByRole('alert')).toBeNull(); expect(s.sent('PUT', '/api/me/pin')).toEqual([])
  })
  it('can be closed at any moment', async () => { as(NOOR); const s = await openSettings('you', {}, put); await press('Set', 'pin'); await userEvent.keyboard('2580{Enter}25'); await userEvent.click(screen.getByRole('button', { name: 'Cancel' })); expect(screen.queryByRole('heading', { name: 'Once more' })).toBeNull(); expect(s.sent('PUT', '/api/me/pin')).toEqual([]); await userEvent.keyboard('80'); expect(inRow('pin').getByRole('button', { name: 'Set' })).toHaveFocus() })
  it('the server wants something else: says so on the same page', async () => { as(NOOR); await openSettings('you', {}, { 'PUT /api/me/pin': () => refuse(400, { error: 'A PIN has 4 to 6 digits.' }) }); await press('Set', 'pin'); await userEvent.keyboard('2580{Enter}2580'); expect(await screen.findByRole('alert')).toHaveTextContent('A PIN has 4 to 6 digits.'); screen.getByRole('heading', { name: 'Choose a PIN' }) })
  it('what is typed for the password does not land in the PIN', async () => {
    as(NOOR); let sure = false; const s = await openSettings('you', {}, { 'PUT /api/me/pin': () => sure ? { ok: true, pin: 4 } : refuse(403, { error: 'x', ask: 'password' }), 'POST /api/door/prove': () => { sure = true; return { ok: true } } }); await press('Set', 'pin'); await userEvent.keyboard('2580{Enter}2580')
    const d = await dialog('It’s you, Noor?'); await userEvent.type(d.getByLabelText('Password'), '12345678'); await userEvent.click(d.getByRole('button', { name: 'Continue' })); await toast('Your PIN is set'); expect(s.sent('PUT', '/api/me/pin').map(c => c.body)).toEqual([{ pin: '2580' }, { pin: '2580' }])
  })
  it('a PIN can be changed and removed', async () => { as({ ...NOOR, pin: 6 }); const s = await openSettings('you', {}, put); expect(inRow('pin').getAllByRole('button').map(b => b.textContent)).toEqual(['Change', 'Remove']); await press('Remove', 'pin'); await toast('Your PIN is gone'); expect(s.sent('PUT', '/api/me/pin').map(c => c.body)).toEqual([{ pin: '' }]) })
  it('a new password signs the other devices out, and says so before', async () => {
    as(NOOR); const s = await openSettings('you', {}, put); await press('Change', 'password'); const d = await dialog('Choose a new password'); d.getByText(/other devices/); await userEvent.click(d.getByRole('button', { name: 'Change' })); expect(d.getByLabelText('New password')).toHaveFocus()
    await userEvent.type(d.getByLabelText('New password'), 'another password{Enter}'); await toast('Your password is changed'); expect(s.sent('PUT', '/api/me/password').map(c => c.body)).toEqual([{ password: 'another password' }]); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('a new password goes once', async () => { as(NOOR); const s = await openSettings('you', {}, { 'PUT /api/me/password': () => new Promise(() => {}) }); await press('Change', 'password'); const d = await dialog('Choose a new password'); await userEvent.type(d.getByLabelText('New password'), 'another password{Enter}{Enter}'); expect(d.getByRole('button', { name: 'Change' })).toBeDisabled(); expect(s.sent('PUT', '/api/me/password')).toHaveLength(1) })
  it('a password that is too short: says so and stays', async () => { as(NOOR); await openSettings('you', {}, { 'PUT /api/me/password': () => refuse(400, { error: 'A password has at least 8 characters.' }) }); await press('Change', 'password'); const d = await dialog('Choose a new password'); await userEvent.type(d.getByLabelText('New password'), 'short{Enter}'); expect(await d.findByRole('alert')).toHaveTextContent('at least 8'); expect(d.getByRole('button', { name: 'Change' })).toBeEnabled() })
})

describe('Admin, People', () => {
  const GB = 1024 ** 3, person = (who: object, used = 0, most = 0) => ({ ...who, space: { used: used * GB, most }, quality: '', asks: false, only: 0, last_here: '', devices: 1, pin: false, first: (who as { id: number }).id === 1 })
  const list = (...rows: object[]) => ({ 'GET /api/admin/people': () => rows })
  const openPeople = async (rows: object[], answers: Record<string, Answer> = {}, more: { phone?: boolean } = {}) => { as(ROBIN); const s = await openApp([video('x')], '#admin/people', { answers: { ...list(...rows), ...answers }, ...more }); return s }
  const lines = () => [...document.querySelectorAll('.opts .opt-text')].map(e => [...e.children].map(c => c.textContent))

  it.each([['a member', NOOR], ['nobody signed in', null]])('leads %s to the feed', async (_, who) => { if (who) as(who); const steps = history.length, s = await openApp([video('x')], '#admin'); await waitFor(() => expect(location.hash).toBe('#feed')); expect(history.length).toBe(steps); await screen.findByRole('heading', { level: 1, name: 'Feed' }); expect(s.sent('GET', '/api/admin/people')).toEqual([]) })
  it('stands in the side menu, for admins only', async () => { await openPeople([person(ROBIN, 3)]); const link = within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Admin' }); expect(link).toHaveAttribute('aria-current', 'page'); expect(document.title).toBe('Admin - UnTube') })
  it('not for a member', async () => { as(NOOR); await openApp([video('x')], '#feed'); expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull() })
  it('alone: who else watches here, or off again', async () => {
    const s = await openPeople([person(ROBIN, 3)], {}, { phone: true }), reload = await reloads(); expect(lines()[0]).toEqual(['Robin', 'Admin, that is you']); screen.getByRole('heading', { name: 'Who else watches here?' })
    await press('Turn off'); await answer('Cancel'); expect(s.sent('DELETE', '/api/several')).toEqual([]); await press('Turn off'); await answer('Turn off'); await waitFor(() => expect(reload).toHaveBeenCalledTimes(1)); expect([kept(), location.hash]).toEqual([null, '#feed'])
  })
  it.each([true, false])('alone: one\'s own limits can still be changed (phone: %s)', async phone => {
    await openPeople([person(ROBIN, 3, 5)], {}, { phone }); await userEvent.click(await screen.findByRole('link', { name: 'Open' })); expect(location.hash).toBe('#admin/people?at=1'); await screen.findByRole('heading', { level: phone ? 1 : 2, name: 'Robin' })
    expect(titles()).toEqual(['Role', 'Most space', 'Highest quality', 'Your picture, PIN and password']); expect(row('Most space').getByRole('spinbutton')).toHaveValue('5 GB')
  })
  it.each([['the only admin', [person(ROBIN)], 'Nobody else here can give you a new one, but the server can.'], ['with another admin', [person(ROBIN), person({ ...NOOR, role: 'admin' })], 'Another admin can give you a new one, and so can the server.']])('says what to do about a forgotten password: %s', async (_, rows, says) => {
    await openPeople(rows, {}, { phone: true }); const it = row('If you forget your password'); it.getByText(new RegExp(says)); const line = it.getByText('python console.py password "Robin"')
    const written: string[] = []; vi.stubGlobal('navigator', navigatorWith({ clipboard: { writeText: (t: string) => { written.push(t); return Promise.resolve() } } })); await userEvent.click(it.getByRole('button', { name: 'Copy' })); await it.findByRole('button', { name: 'Copied' }); expect(written).toEqual([line.textContent]); vi.unstubAllGlobals()
  })
  it('a name that means something to the server is not put into that line', async () => { as({ ...ROBIN, name: 'Rob$(x)' }); await openApp([video('x')], '#admin/people', { answers: list(person({ ...ROBIN, name: 'Rob$(x)' })) }); (await screen.findByText('python console.py password')).closest('.opt') })
  it('several, on a phone: who they are and how much they use, not what they watch', async () => {
    await openPeople([person(ROBIN, 14.04), person(NOOR, 12.5, 50), person({ ...NOOR, id: 3, name: 'Sam' }, 0, 25)], {}, { phone: true }); expect(lines()).toEqual([['Robin', 'Admin, 14 GB'], ['Noor', 'Member, 12.5 of 50 GB'], ['Sam', 'Member, 0 of 25 GB'], ['Always one admin', 'You are the only one, so your role cannot be taken away.'], ['If you forget your password', expect.stringMatching(/^Nobody else here/)]])
    screen.getByText(/^You cannot see what others watch\./); expect(screen.queryByRole('button', { name: 'Turn off' })).toBeNull(); expect(screen.queryByText('Who else watches here?')).toBeNull(); screen.getByRole('button', { name: 'Add' }); expect(screen.queryByRole('table')).toBeNull()
  })
  const SAM = { ...NOOR, id: 3, name: 'Sam' }, ALL = [person(ROBIN, 14), { ...person(NOOR, 12, 50), quality: '1080', only: 2 * GB, devices: 3, pin: true, last_here: new Date(Date.now() - 5 * 60_000).toISOString() }, { ...person(SAM, 0, 25), devices: 0 }]
  /** A server that keeps what is changed. */
  const household = (rows: object[] = ALL) => { let now = rows as { id: number }[]; const one = (id: number) => now.find(p => p.id === id)!; return { rows: () => now, answers: {
    'GET /api/admin/people': () => now, 'PUT /api/admin/people/1': c => { now = now.map(p => p.id === 1 ? { ...p, ...c.body as object } : p); return one(1) },
    'PUT /api/admin/people/2': c => { const { space_gb, ...rest } = c.body as { space_gb?: number }; now = now.map(p => p.id === 2 ? { ...p, ...rest, ...(space_gb !== undefined && { space: { used: 12 * GB, most: space_gb } }) } : p); return one(2) },
    'DELETE /api/admin/people/2/pin': () => { now = now.map(p => p.id === 2 ? { ...p, pin: false } : p); return { ok: true } }, 'DELETE /api/admin/people/2/devices': () => ({ ok: true }), 'DELETE /api/admin/people/2': () => { now = now.filter(p => p.id !== 2); return { ok: true } },
    'POST /api/admin/people/2/password': () => ({ ok: true, person: 2, name: 'Noor', password: 'kettle-harbour-52-moss' }) } as Record<string, Answer> } }
  const openOne = async (id: number, { phone = false, rows = ALL, more = {} }: { phone?: boolean; rows?: object[]; more?: Record<string, Answer> } = {}) => { as(ROBIN); const h = household(rows), s = await openApp([video('x')], `#admin/people?at=${id}`, { phone, answers: { ...h.answers, ...more } }); return { s, ...h } }
  const row = (title: string) => within(screen.getByText(title, { selector: '.opt strong' }).closest<HTMLElement>('.opt')!), titles = () => [...document.querySelectorAll('.person .opt strong')].map(e => e.textContent)

  it('several, on a computer: a table, and a click opens one beside it', async () => {
    await openPeople(ALL); const table = screen.getByRole('table', { name: 'People' }); expect([...table.querySelectorAll('tr')].map(tr => [...tr.children].map(c => c.textContent))).toEqual([['Name', 'Role', 'Space', 'Last here'], ['RRobinYou', 'Admin', '14 GB', 'Now'], ['NNoor', 'Member', '12 of 50 GB', '5 min ago'], ['SSam', 'Member', '0 of 25 GB', 'Not yet']])
    expect(table.querySelectorAll('.wave')).toHaveLength(2); await userEvent.click(within(table).getByText('12 of 50 GB')); expect(location.hash).toBe('#admin/people?at=2'); await screen.findByRole('heading', { level: 2, name: 'Noor' }); expect(within(table).getByRole('link', { name: 'Noor' })).toHaveAttribute('aria-current', 'true')
    await userEvent.click(within(table).getByRole('link', { name: 'Sam' })); await screen.findByRole('heading', { level: 2, name: 'Sam' }); expect(screen.queryByRole('heading', { level: 2, name: 'Noor' })).toBeNull(); await userEvent.click(screen.getByRole('button', { name: 'Close' })); expect(location.hash).toBe('#admin/people'); await waitFor(() => expect(screen.queryByRole('heading', { name: 'Sam' })).toBeNull()); expect(within(table).getByRole('link', { name: 'Sam' })).toHaveFocus()
  })
  it('brings the opened person into view where they stand under the table', async () => {
    const shown: string[] = []; Element.prototype.scrollIntoView = function (this: Element, how) { shown.push(`${this.getAttribute('aria-label')} ${JSON.stringify(how)}`) }
    const wide = vi.fn((q: string) => ({ matches: q.includes('1180'), media: q, addEventListener: () => {}, removeEventListener: () => {} })); await openPeople(ALL); vi.stubGlobal('matchMedia', wide); await userEvent.click(screen.getByRole('link', { name: 'Noor' })); await screen.findByRole('heading', { level: 2, name: 'Noor' }); expect(shown).toEqual(['Noor {"block":"nearest"}'])
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView; vi.unstubAllGlobals()
  })
  it('on a phone one person is a page of its own, and back is back', async () => {
    as(ROBIN); await openApp([video('x')], '#admin/people', { phone: true, answers: household().answers }); const steps = history.length; await userEvent.click(await screen.findByRole('link', { name: /Noor/ })); await screen.findByRole('heading', { level: 1, name: 'Noor' }); await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Admin' })).toBeNull())
    expect(titles()).toEqual(['Role', 'Most space', 'Highest quality', 'New channels', 'May look after children', 'PIN', 'Password', 'Devices', 'Remove Noor']); await userEvent.click(screen.getByRole('button', { name: 'Back to People' })); await screen.findByRole('heading', { level: 1, name: 'Admin' }); expect([location.hash, history.length]).toEqual(['#admin/people', steps + 1])
  })
  it('back also works when the page was opened by its address', async () => { await openOne(2, { phone: true }); await userEvent.click(await screen.findByRole('button', { name: 'Back to People' })); await screen.findByRole('heading', { level: 1, name: 'Admin' }); expect(location.hash).toBe('#admin/people') })
  it.each([true, false])('somebody who is not there any more (phone: %s)', async phone => { await openOne(9, { phone }); if (phone) await screen.findByText('This person is not here any more'); else { await screen.findByRole('table'); expect(document.querySelector('.person')).toBeNull() } })
  it('what an admin decides is saved, also when it goes fast', async () => {
    const { s, rows } = await openOne(2); await screen.findByRole('heading', { level: 2, name: 'Noor' }); const sent = () => s.sent('PUT', '/api/admin/people/2').map(c => c.body)
    const more = row('Most space').getByRole('button', { name: 'Most space: more' }); await userEvent.click(more); await userEvent.click(more); expect(row('Most space').getByRole('spinbutton')).toHaveValue('60 GB'); await userEvent.click(row('New channels').getByRole('radio', { name: 'Ask' })); await userEvent.click(row('Role').getByRole('radio', { name: 'Admin' }))
    await waitFor(() => expect(sent()).toEqual([{ space_gb: 55 }, { space_gb: 60 }, { asks: true }, { role: 'admin' }])); await waitFor(() => expect(screen.getByRole('table')).toHaveTextContent('NNoorAdmin12 of 60 GB')); expect(titles()).not.toContain('New channels'); expect((rows()[1] as { id: number } & Record<string, unknown>).role).toBe('admin')
    await userEvent.click(row('Highest quality').getByRole('combobox')); await userEvent.click(screen.getByRole('option', { name: 'As the server' })); await waitFor(() => expect(sent().at(-1)).toEqual({ quality: '' }))
  })
  it('the server says no: it is as it was, and why', async () => {
    await openOne(2, { more: { 'PUT /api/admin/people/2': () => refuse(409, { error: 'There is always an admin who can sign in. Make somebody else an admin first.' }) } }); await screen.findByRole('heading', { level: 2, name: 'Noor' }); await userEvent.click(row('Role').getByRole('radio', { name: 'Admin' }))
    await toast('Not saved: There is always an admin who can sign in. Make somebody else an admin first.'); expect(row('Role').getByRole('radio', { name: 'Member' })).toBeChecked()
  })
  it('a new password: asks, then shows it once', async () => {
    const { s } = await openOne(2); await screen.findByRole('heading', { level: 2, name: 'Noor' }); await userEvent.click(row('Password').getByRole('button', { name: 'Give a new one' })); (await dialog('Give Noor a new password?')).getByText(/signed out everywhere/); await answer('Cancel'); expect(s.sent('POST', '/api/admin/people/2/password')).toEqual([])
    await userEvent.click(row('Password').getByRole('button')); await answer('Give a new one'); const once = await dialog('Noor can sign in now'); once.getByText('kettle-harbour-52-moss'); await userEvent.click(once.getByRole('button', { name: 'Done' })); expect(screen.queryByText('kettle-harbour-52-moss')).toBeNull(); expect(s.sent('POST', '/api/admin/people/2/password')).toHaveLength(1)
  })
  it('a phone that is turned while the password shows keeps it', async () => {
    await openOne(2, { phone: true }); await screen.findByRole('heading', { level: 1, name: 'Noor' }); await userEvent.click(row('Password').getByRole('button')); await answer('Give a new one'); await dialog('Noor can sign in now')
    const { phone } = await import('../src/lib/screen'); phone.value = false; await screen.findByRole('table'); (await dialog('Noor can sign in now')).getByText('kettle-harbour-52-moss')
  })
  it('takes the PIN away, and signs out everywhere after a question', async () => {
    const { s } = await openOne(2); await screen.findByRole('heading', { level: 2, name: 'Noor' }); row('PIN').getByText('Set by Noor'); await userEvent.click(row('PIN').getByRole('button', { name: 'Take away' })); await toast('Noor has no PIN any more'); await waitFor(() => expect(titles()).not.toContain('PIN')); expect(s.sent('DELETE', '/api/admin/people/2/pin')).toHaveLength(1)
    row('Devices').getByText('3, the last one 5 min ago'); await userEvent.click(row('Devices').getByRole('button', { name: 'Sign out all' })); await dialog('Sign Noor out everywhere?'); await answer('Sign out all'); await toast('Noor is signed out everywhere'); expect(s.sent('DELETE', '/api/admin/people/2/devices')).toHaveLength(1)
  })
  it('nobody signed in: nothing to sign out', async () => { await openOne(3); await screen.findByRole('heading', { level: 2, name: 'Sam' }); row('Devices').getByText('Signed in nowhere'); expect(row('Devices').getByRole('button')).toBeDisabled(); expect(titles()).not.toContain('PIN') })
  it.each([[2, 7, /2 GB that nobody else has goes to the bin and stays there for 7 days\./], [2, 0, /2 GB that nobody else has is deleted\./], [3, 7, /No video is deleted\./]])('removing %s says what becomes of the videos (bin: %s days)', async (id, bin_days, says) => {
    await openOne(id); const name = id === 2 ? 'Noor' : 'Sam'; await screen.findByRole('heading', { level: 2, name }); const { settings } = await import('../src/data/library'); settings.value = { ...settings.value, bin_days }; await userEvent.click(row(`Remove ${name}`).getByRole('button', { name: 'Remove' })); (await dialog(`Remove ${name}?`)).getByText(says)
  })
  it.each([true, false])('removes somebody, and goes back to the others (phone: %s)', async phone => {
    const { s } = await openOne(2, { phone }); await screen.findByRole('heading', { level: phone ? 1 : 2, name: 'Noor' }); await userEvent.click(row('Remove Noor').getByRole('button')); await answer('Cancel'); expect(s.sent('DELETE', '/api/admin/people/2')).toEqual([]); await userEvent.click(row('Remove Noor').getByRole('button')); await answer('Remove')
    await toast('Noor is removed'); await screen.findByRole('heading', { level: 1, name: 'Admin' }); expect(location.hash).toBe('#admin/people'); await waitFor(() => expect(screen.queryByText('Noor')).toBeNull())
  })
  it('of oneself: no removing, and one\'s own things are under You', async () => {
    await openOne(1); await screen.findByRole('heading', { level: 2, name: 'Robin' }); expect(titles()).toEqual(['Role', 'Most space', 'Highest quality', 'Your picture, PIN and password']); row('Role').getByText('You are the first admin, so you cannot make yourself a member.'); expect(row('Role').queryByRole('radio')).toBeNull(); expect(row('Your picture, PIN and password').getByRole('link')).toHaveAttribute('href', '#settings/you')
  })
  it('the first admin stays one, also with others', async () => {
    await openOne(1, { rows: [person(ROBIN), person({ ...NOOR, role: 'admin' })] }); await screen.findByRole('heading', { level: 2, name: 'Robin' }); row('Role').getByText('You are the first admin, so you cannot make yourself a member.'); expect(row('Role').queryByRole('radio')).toBeNull()
  })
  it('giving up one\'s own role asks first', async () => {
    const { s } = await openOne(1, { rows: [{ ...person(ROBIN), first: false }, { ...person({ ...NOOR, role: 'admin' }), first: true }] }); await screen.findByRole('heading', { level: 2, name: 'Robin' }); expect(screen.queryByText('Always one admin')).toBeNull(); await userEvent.click(row('Role').getByRole('radio', { name: 'Member' })); await dialog('Give up your role?'); await answer('Cancel'); expect(s.sent('PUT', '/api/admin/people/1')).toEqual([])
    await userEvent.click(row('Role').getByRole('radio', { name: 'Member' })); await answer('Give up'); await waitFor(() => expect(s.sent('PUT', '/api/admin/people/1').map(c => c.body)).toEqual([{ role: 'member' }]))
  })
  describe('with authentik', () => {
    const [ROW1, NOOR1, SAM1] = ALL as [object, object, object], there = (as: string | null, group: string | null = null) => ({ outside: { name: 'authentik', as, group }, password: true }), with_ = (noor: object) => [{ ...ROW1, ...there('robin') }, { ...NOOR1, ...noor }, { ...SAM1, ...there(null) }]
    const said = (title: string) => row(title).getByText(title).parentElement!.textContent!.slice(title.length)
    it.each([[there('noor', 'untube-members'), 'Member, because of the group untube-members in authentik.'], [there('noor', ''), 'Member, as everyone in authentik who is in none of the groups.']])('a role that follows a group is not chosen here: %j', async (more, says) => { await openOne(2, { rows: with_(more) }); await screen.findByRole('heading', { level: 2, name: 'Noor' }); expect(said('Role')).toBe(says); expect(row('Role').queryByRole('radio')).toBeNull() })
    it('another one is', async () => { await openOne(2, { rows: with_(there('noor')) }); await screen.findByRole('heading', { level: 2, name: 'Noor' }); expect(row('Role').getAllByRole('radio')).toHaveLength(2) })
    it('says who is connected, and disconnects them after a question', async () => {
      const { s } = await openOne(2, { rows: with_(there('noor')), more: { 'DELETE /api/admin/people/2/outside': () => ({ ok: true }) } }); await screen.findByRole('heading', { level: 2, name: 'Noor' }); expect(titles().slice(5, 8)).toEqual(['authentik', 'PIN', 'Password']); expect(said('authentik')).toBe('Connected as noor')
      await userEvent.click(row('authentik').getByRole('button', { name: 'Disconnect' })); const d = await dialog('Disconnect Noor from authentik?'); d.getByText('Devices where Noor came in with authentik are signed out. Noor can connect again with a name and password of UnTube.'); await answer('Disconnect'); await toast('Noor is disconnected'); expect(s.sent('DELETE', '/api/admin/people/2/outside')).toHaveLength(1)
    })
    it('not without a password', async () => {
      await openOne(2, { rows: with_({ ...there('noor'), password: false }) }); await screen.findByRole('heading', { level: 2, name: 'Noor' }); expect(said('authentik')).toBe('Connected as noor. To disconnect, first give Noor a password.'); expect(row('authentik').getByRole('button', { name: 'Disconnect' })).toBeDisabled(); expect(said('Password')).toBe('Noor has none yet.')
      await userEvent.click(row('Password').getByRole('button', { name: 'Give one' })); const d = await dialog('Give Noor a password?'); d.getByText('Noor is signed out everywhere.')
    })
    it('who is not connected', async () => { await openOne(3, { rows: with_({}) }); await screen.findByRole('heading', { level: 2, name: 'Sam' }); expect(said('authentik')).toBe('Not connected yet'); expect(row('authentik').queryByRole('button')).toBeNull(); expect(said('Password')).toBe('') })
  })
  it('hears of a change somebody else made', async () => {
    const h = household(), s = await openPeople([], h.answers); await screen.findByRole('table'); const { topics } = await import('../src/data/library'), n = s.sent('GET', '/api/admin/people').length; topics.value = { ...topics.value, me: 'another' }; await waitFor(() => expect(s.sent('GET', '/api/admin/people').length).toBe(n + 1))
  })
  it('the answer gets lost: the list shows whether somebody was added', async () => { const s = await openPeople([person(ROBIN)], { 'POST /api/admin/people': () => refuse(502, {}) }); await press('Add a person'); await add('Sam'); const n = s.sent('GET', '/api/admin/people').length; await userEvent.keyboard('{Enter}'); await screen.findByRole('alert'); await waitFor(() => expect(s.sent('GET', '/api/admin/people').length).toBe(n + 1)) })
  const add = async (name: string) => { const d = await dialog('Add a person'); await userEvent.type(d.getByLabelText('Name'), name); return d }
  it('adds somebody, and shows the password once', async () => {
    const rows = [person(ROBIN)], s = await openPeople([], { 'GET /api/admin/people': () => [...rows], 'POST /api/admin/people': () => { rows.push(person({ ...NOOR, name: 'Sam' }, 0, 50)); return { ok: true, person: 2, name: 'Sam', password: 'kettle-harbour-52-moss' } } }); await press('Add a person'); const d = await add('Sam')
    await userEvent.click(d.getByRole('radio', { name: 'Ask me first' })); await userEvent.click(d.getByRole('button', { name: 'Most space: less' })); await userEvent.click(d.getByRole('button', { name: 'Add Sam' })); const once = await dialog('Sam can sign in now'); once.getByText('kettle-harbour-52-moss')
    expect(s.sent('POST', '/api/admin/people').map(c => c.body)).toEqual([{ name: 'Sam', role: 'member', asks: true, space_gb: 45 }]); fireEvent.click(screen.getByRole('dialog')); expect(screen.queryByText('kettle-harbour-52-moss')).toBeTruthy() // a tap beside it closes other dialogs
    await userEvent.click(once.getByRole('button', { name: 'Done' })); expect(screen.queryByText('kettle-harbour-52-moss')).toBeNull(); await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('link').map(a => a.textContent)).toEqual(['Robin', 'Sam']))
  })
  it('says what the password is for where everybody signs in with authentik', async () => {
    await openPeople([person(ROBIN)], { 'POST /api/admin/people': () => ({ ok: true, person: 2, name: 'Sam', password: 'x', service: 'authentik' }) }); await press('Add a person'); await add('Sam'); await userEvent.keyboard('{Enter}'); (await dialog('Sam can sign in now')).getByText('Give Sam this password. It is shown only now. Here everybody signs in with authentik: the first time, Sam connects the two with this name and password.')
  })
  it('an admin never asks first', async () => { const s = await openPeople([person(ROBIN)], { 'POST /api/admin/people': () => ({ ok: true, person: 2, name: 'Sam', password: 'x' }) }); await press('Add a person'); const d = await add('Sam'); await userEvent.click(d.getByRole('radio', { name: 'Ask me first' })); await userEvent.click(d.getByRole('radio', { name: 'Admin' })); expect(d.queryByRole('radio', { name: 'Ask me first' })).toBeNull(); await userEvent.click(d.getByRole('button', { name: 'Add Sam' })); await dialog('Sam can sign in now'); expect(s.sent('POST', '/api/admin/people').map(c => c.body)).toEqual([{ name: 'Sam', role: 'admin', asks: false, space_gb: 50 }]) })
  it('a name that is there already: says so and stays', async () => { await openPeople([person(ROBIN)], { 'POST /api/admin/people': () => refuse(400, { error: 'There is somebody with this name already.' }) }); await press('Add a person'); const d = await add('Robin'); await userEvent.keyboard('{Enter}'); expect(await d.findByRole('alert')).toHaveTextContent('There is somebody with this name already.'); expect(d.getByLabelText('Name')).toHaveValue('Robin') })
  it('adds once, however often one presses, and can try again after a no', async () => {
    let say!: (a: unknown) => void; const s = await openPeople([person(ROBIN)], { 'POST /api/admin/people': () => new Promise(r => { say = r }) }); await press('Add a person'); const d = await add('Sam'); await userEvent.keyboard('{Enter}{Enter}'); expect(d.getByRole('button', { name: 'Add Sam' })).toBeDisabled(); expect(s.sent('POST', '/api/admin/people')).toHaveLength(1)
    say(refuse(400, { error: 'No.' })); await d.findByRole('alert'); expect(d.getByRole('button', { name: 'Add Sam' })).toBeEnabled()
  })
  it.each([['says no', () => false], ['throws', () => { throw new Error('no') }]])('a browser that does not copy (%s): says so', async (_, exec) => {
    vi.stubGlobal('navigator', navigatorWith({ clipboard: undefined })); document.execCommand = exec; await openPeople([person(ROBIN)], { 'POST /api/admin/people': () => ({ ok: true, person: 2, name: 'Sam', password: 'x' }) }); await press('Add a person'); await add('Sam'); await userEvent.keyboard('{Enter}'); const d = await dialog('Sam can sign in now')
    expect(d.queryByRole('alert')).toBeNull(); await userEvent.click(d.getByRole('button', { name: 'Copy name and password' })); expect(await d.findByRole('alert')).toHaveTextContent('This browser does not let UnTube copy.'); d.getByRole('button', { name: 'Copy name and password' }); vi.unstubAllGlobals()
  })
  it('no name yet: the button waits', async () => { await openPeople([person(ROBIN)]); await press('Add a person'); const d = await add(' '); expect(d.getByRole('button', { name: 'Add' })).toBeDisabled() })
  it.each([['over https', true], ['over plain http, where there is no clipboard', false]])('copies name and password: %s', async (_, secure) => {
    const write = vi.fn(async () => {}); vi.stubGlobal('navigator', navigatorWith({ clipboard: secure ? { writeText: write } : undefined })); let copied = ''; document.execCommand = vi.fn(() => { copied = (document.activeElement as HTMLTextAreaElement).value; return true })
    await openPeople([person(ROBIN)], { 'POST /api/admin/people': () => ({ ok: true, person: 2, name: 'Sam', password: 'kettle-harbour-52-moss' }) }); await press('Add a person'); await add('Sam'); await userEvent.keyboard('{Enter}'); await userEvent.click((await dialog('Sam can sign in now')).getByRole('button', { name: 'Copy name and password' }))
    await screen.findByRole('button', { name: 'Copied' }); expect(secure ? write.mock.calls : [[copied]]).toEqual([['Name: Sam\nPassword: kettle-harbour-52-moss']]); expect(document.querySelector('textarea')).toBeNull(); vi.unstubAllGlobals()
  })
  it('whoever closes the question for the password can ask for it again', async () => {
    let sure = false; await openPeople([], { 'GET /api/admin/people': () => sure ? [person(ROBIN)] : refuse(403, { error: 'x', ask: 'password' }), 'POST /api/door/prove': () => { sure = true; return { ok: true } } }).catch(() => {}); await userEvent.click((await dialog('It’s you, Robin?')).getByRole('button', { name: 'Cancel' }))
    await screen.findByText('People could not be loaded.'); await press('Try again'); const d = await dialog('It’s you, Robin?'); await userEvent.type(d.getByLabelText('Password'), 'the password{Enter}'); await screen.findByText('Who else watches here?')
  })
})
