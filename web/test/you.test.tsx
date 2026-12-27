/** Settings, You: name and picture, space, devices and data. */
import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refuse, type Answer } from './library'
import { answer, inRow, openSettings, press, row } from './settingsServer'

const GB = 1024 ** 3
const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0 }, SAM = { ...ROBIN, id: 3, name: 'Sam', role: 'member' }
const NOOR = { ...ROBIN, id: 2, name: 'Noor', role: 'member', pin: 0, asks: false, password_at: '2026-11-03T10:00:00+00:00', shared: false, others: [ROBIN, SAM] as object[] }
const AT = new Date(Date.now() - 86400000); AT.setHours(21, 40, 0, 0)
const DEVICES = [{ id: 5, name: 'Mac', kind: 'computer', used: AT.toISOString(), shared: false, this: false }, { id: 4, name: 'iPhone', kind: 'phone', used: new Date().toISOString(), shared: false, this: true }, { id: 6, name: 'iPad', kind: 'tablet', used: AT.toISOString(), shared: true, this: false }]
const BIG = [{ id: 'one', title: 'A long film', channel_name: 'Slow Rails', part: 3 * GB }, { id: 'two', title: 'A short one', channel_name: 'Tidewatch', part: 200 * 1024 ** 2 }]
let who: typeof NOOR
/** Keeps what is sent, as the server does. */
const server = (more: Record<string, Answer> = {}): Record<string, Answer> => ({
  'GET /api/me': () => who, 'PUT /api/me': c => (who = { ...who, ...c.body as object }), 'PUT /api/me/photo': () => (who = { ...who, photo: who.photo + 7 }), 'DELETE /api/me/photo': () => (who = { ...who, photo: 0 }),
  'GET /api/me/devices': () => DEVICES, 'GET /api/me/space': () => ({ used: 12 * GB, most: 50, full: false, videos: BIG }), ...more,
})
const open = async (me: Partial<typeof NOOR> = {}, answers: Record<string, Answer> = {}) => { who = { ...NOOR, ...me }; localStorage.setItem('untube_me', JSON.stringify(who)); return openSettings('you', {}, server(answers)) }
const dialog = async (name: string) => within(await screen.findByRole('dialog', { name }))
const toast = (text: string | RegExp) => screen.findByText(text, { selector: '.toast span' })
const head = () => row('picture'), face = (at: ParentNode = head()) => at.querySelector<HTMLElement>('.av')!
const section = (name: string) => within(row(name))
const lines = (name: string) => [...row(name).querySelectorAll('.opt-text')].map(e => [...e.children].map(c => c.textContent))
const edit = async () => { await press('Edit'); return dialog('Name and picture') }
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); vi.doUnmock('../src/lib/photo'); URL.createObjectURL = () => 'blob:chosen'; URL.revokeObjectURL = vi.fn() })

describe('who I am', () => {
  it('stands on top, with everything of mine below it', async () => {
    await open(); expect(head()).toHaveTextContent('NNoorMemberEdit'); expect(face().style.width).toBe('76px')
    expect(within(screen.getByRole('main')).getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Signing in', 'Your space', 'Your devices', 'Messages', 'Privacy', 'Your data'])
  })
  it('another name and another picture', async () => {
    const s = await open(), d = await edit(); expect(d.getByLabelText('Name')).toHaveValue('Noor'); expect(d.getAllByRole('radio')).toHaveLength(16); expect(d.getAllByRole('radio', { checked: true }).map(r => r.getAttribute('aria-label'))).toEqual(['Clover', 'Teal'])
    await userEvent.clear(d.getByLabelText('Name')); expect(d.getByRole('button', { name: 'Save' })).toBeDisabled(); await userEvent.type(d.getByLabelText('Name'), ' Noortje '); await userEvent.click(d.getByRole('radio', { name: 'Sun' })); await userEvent.click(d.getByRole('radio', { name: 'Pink' }))
    expect([face(document.querySelector('.me-edit')!).dataset.tint, face().dataset.tint]).toEqual(['7', '6']) // shown in the dialog, not kept yet
    await userEvent.click(d.getByRole('button', { name: 'Save' })); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); expect(s.sent('PUT', '/api/me').map(c => c.body)).toEqual([{ name: 'Noortje', shape: 'sun', tint: 7 }])
    expect(head()).toHaveTextContent('NNoortjeMember'); expect([face().dataset.tint, face().style.clipPath]).toEqual(['7', 'var(--x-sun)']); screen.getByRole('button', { name: 'Noortje, your menu' })
  })
  it('sends only what changed, and nothing for nothing', async () => {
    const s = await open(); let d = await edit(); await userEvent.click(d.getByRole('button', { name: 'Save' })); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); expect(s.sent('PUT', '/api/me')).toEqual([])
    d = await edit(); await userEvent.type(d.getByLabelText('Name'), 'a{Enter}'); await waitFor(() => expect(s.sent('PUT', '/api/me').map(c => c.body)).toEqual([{ name: 'Noora' }]))
  })
  it('a name that somebody has: says so and stays', async () => {
    await open({}, { 'PUT /api/me': () => refuse(400, { error: 'There is somebody with this name already.' }) }); const d = await edit(); await userEvent.clear(d.getByLabelText('Name')); await userEvent.type(d.getByLabelText('Name'), 'Robin{Enter}')
    expect(await d.findByRole('alert')).toHaveTextContent('There is somebody with this name already.'); expect(d.getByRole('button', { name: 'Save' })).toBeEnabled(); expect(head()).toHaveTextContent('Noor')
  })
  it.each([['glass', ['Colour']], ['dot', []]])('in %s only what can be seen there', async (skin, groups) => {
    localStorage.setItem('untube_theme', JSON.stringify({ theme: 'dark', accent: 'blue', hex: '', vars: null, skin })); await open(); await (await import('../src/theme/theme')).setSkin(skin as 'glass'); const d = await edit(); expect(d.queryAllByRole('radiogroup').map(g => g.getAttribute('aria-label'))).toEqual(groups)
  })
  it('cancel keeps everything as it was', async () => { const s = await open(), d = await edit(); await userEvent.click(d.getByRole('radio', { name: 'Sun' })); await userEvent.click(d.getByRole('button', { name: 'Cancel' })); expect(s.sent('PUT', '/api/me')).toEqual([]); expect(face().style.clipPath).toBe('var(--x-clover)') })
})

describe('a photo', () => {
  const file = new File(['x'], 'IMG_1.HEIC', { type: 'image/heic' }), cut = new Blob(['cut'], { type: 'image/jpeg' })
  const choose = (d: Awaited<ReturnType<typeof dialog>>) => userEvent.upload(d.getByLabelText(/^Use (a|another) photo$/), file, { applyAccept: false })
  it('is cut in the browser, shown, and kept with Save', async () => {
    const square = vi.fn(async () => cut); vi.doMock('../src/lib/photo', () => ({ square })); const s = await open(), d = await edit(); await choose(d)
    await waitFor(() => expect(face(document.querySelector('.me-edit')!).querySelector('img')).toHaveAttribute('src', 'blob:chosen')); expect(square).toHaveBeenCalledWith(file); expect(s.sent('PUT', '/api/me/photo')).toEqual([]); expect(d.queryByRole('radiogroup', { name: 'Colour' })).toBeNull(); d.getByRole('radiogroup', { name: 'Shape' })
    await userEvent.click(d.getByRole('button', { name: 'Save' })); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); expect((s.sent('PUT', '/api/me/photo')[0]!.body as { file: File }).file.type).toBe('image/jpeg'); expect(s.sent('PUT', '/api/me')).toEqual([])
    expect(face().querySelector('img')).toHaveAttribute('src', '/api/people/2/face?7'); expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:chosen')
  })
  it('that this device cannot read: says so and stays', async () => { vi.doMock('../src/lib/photo', () => ({ square: async () => { throw new Error('This device cannot read this picture.') } })); await open(); const d = await edit(); await choose(d); expect(await d.findByRole('alert')).toHaveTextContent('This device cannot read this picture.'); expect(face(document.querySelector('.me-edit')!).querySelector('img')).toBeNull(); expect(d.getByRole('button', { name: 'Save' })).toBeEnabled() })
  it('that the server refuses: the name is kept, the photo can be tried again', async () => {
    vi.doMock('../src/lib/photo', () => ({ square: async () => cut })); const s = await open({}, { 'PUT /api/me/photo': () => refuse(400, { error: 'UnTube cannot read this picture.' }) }), d = await edit(); await userEvent.type(d.getByLabelText('Name'), 'a'); await choose(d); await userEvent.click(d.getByRole('button', { name: 'Save' }))
    expect(await d.findByRole('alert')).toHaveTextContent('UnTube cannot read this picture.'); expect(head()).toHaveTextContent('Noora'); await userEvent.click(d.getByRole('button', { name: 'Save' })); await waitFor(() => expect(s.sent('PUT', '/api/me/photo')).toHaveLength(2)); expect(s.sent('PUT', '/api/me')).toHaveLength(1)
  })
  it('can go again', async () => {
    const s = await open({ photo: 3 }); expect(face().querySelector('img')).toHaveAttribute('src', '/api/people/2/face?3'); const d = await edit(); d.getByLabelText('Use another photo'); expect(d.queryByRole('radiogroup', { name: 'Colour' })).toBeNull(); await userEvent.click(d.getByRole('button', { name: 'Remove the photo' })); d.getByRole('radiogroup', { name: 'Colour' }); d.getByLabelText('Use a photo')
    expect(s.sent('DELETE', '/api/me/photo')).toEqual([]); await userEvent.click(d.getByRole('button', { name: 'Save' })); await waitFor(() => expect(face().querySelector('img')).toBeNull()); expect(s.sent('DELETE', '/api/me/photo')).toHaveLength(1)
  })
  it('the middle of it is taken', async () => { const { middle } = await import('../src/lib/photo'); expect([middle(400, 300), middle(300, 400), middle(7, 7)]).toEqual([{ x: 50, y: 0, side: 300 }, { x: 0, y: 50, side: 300 }, { x: 0, y: 0, side: 7 }]) })
})

describe('my space', () => {
  const wave = () => screen.queryByRole('progressbar', { name: 'Your space in use' })
  it('says how much of it I use', async () => { await open(); expect(lines('your_space')).toEqual([['12 of 50 GB', 'A video that others have too counts only for your part.'], ['What takes most', 'Your 50 biggest videos.']]); expect(wave()).toHaveAttribute('aria-valuenow', '24') })
  it('without a limit there is no bar', async () => { await open({}, { 'GET /api/me/space': () => ({ used: 12 * GB, most: 0, full: false, videos: [] }) }); expect(lines('your_space')[0]![0]).toBe('12 GB'); expect(wave()).toBeNull(); expect(section('your_space').getByRole('button', { name: 'Show' })).toBeDisabled() })
  it('full: says what that means', async () => { await open({}, { 'GET /api/me/space': () => ({ used: 51 * GB, most: 50, full: true, videos: BIG }) }); expect(row('your_space')).toHaveTextContent('Your space is full. New downloads wait until there is room.') })
  it('what takes most can be removed there', async () => {
    let left = BIG; const s = await open({}, { 'GET /api/me/space': () => ({ used: 12 * GB, most: 50, full: false, videos: left }), 'GET /api/videos/one/kept': () => ({ others: false, days: 7 }), 'DELETE /api/videos/one': () => { left = BIG.slice(1); return { ok: true } } }); await press('Show', 'your_space'); const d = await dialog('What takes most')
    const items = () => d.queryAllByRole('listitem').map(li => li.querySelector('.what')!.textContent); expect(items()).toEqual(['A long film Slow Rails, 3 GB', 'A short one Tidewatch, 200 MB'])
    const go = () => userEvent.click(d.getByRole('button', { name: 'Remove A long film' })); await go(); const q = await dialog('Remove from your videos?'); q.getByText(/^Nobody else has this video\. Its file goes to the bin/); await userEvent.click(q.getByRole('button', { name: 'Cancel' })); expect(s.sent('DELETE', '/api/videos/one')).toEqual([])
    await go(); await userEvent.click((await dialog('Remove from your videos?')).getByRole('button', { name: 'Remove' })); await toast('Video removed'); await waitFor(() => expect(items()).toEqual(['A short one Tidewatch, 200 MB']))
  })
  it('an address from elsewhere opens it', async () => { await open(); location.hash = '#settings/you?at=biggest'; await waitFor(() => expect(row('biggest')).toHaveFocus()) })
})

describe('my devices', () => {
  it('each with when it was used, this one first', async () => {
    await open(); expect(lines('your_devices')).toEqual([['iPhone', 'This one'], ['Mac', 'Yesterday at 21:40'], ['iPad', 'Yesterday at 21:40, shared'], ['Always sign in with this profile', 'On this device. When it is off, UnTube opens with “Who’s watching?”, also after 30 minutes without use. “Switch person” turns it off.']])
    expect(section('your_devices').getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual(['Sign out on Mac', 'Sign out on iPad'])
  })
  it('signs out on another one', async () => {
    let all = DEVICES; const s = await open({}, { 'GET /api/me/devices': () => all, 'DELETE /api/me/devices/5': () => { all = DEVICES.slice(1); return { ok: true } } }); await press('Sign out on Mac'); const q = await dialog('Sign out on Mac?'); q.getByText('To come back there you need your name and password.'); await userEvent.click(q.getByRole('button', { name: 'Cancel' })); expect(s.sent('DELETE', '/api/me/devices/5')).toEqual([])
    await press('Sign out on Mac'); await answer('Sign out'); await toast('Signed out on Mac'); await waitFor(() => expect(lines('your_devices').map(l => l[0])).toEqual(['iPhone', 'iPad', 'Always sign in with this profile']))
  })
  it('one that was signed out there meanwhile goes from the list', async () => {
    let all = DEVICES; await open({}, { 'GET /api/me/devices': () => all, 'DELETE /api/me/devices/5': () => { all = DEVICES.slice(1); return refuse(404, { error: 'You are not signed in there any more.' }) } }); await press('Sign out on Mac'); await answer('Sign out'); await toast('Not signed out: You are not signed in there any more.'); await waitFor(() => expect(lines('your_devices').map(l => l[0])).not.toContain('Mac'))
  })
  const ALWAYS = 'Always sign in with this profile', always = () => inRow('always_me').getByRole('switch', { name: ALWAYS })
  it('one is always in on it, until it is turned off', async () => {
    const s = await open(); expect(always()).toBeChecked(); await userEvent.click(always()); await waitFor(() => expect(always()).not.toBeChecked()); expect(s.sent('PUT', '/api/me').map(c => c.body)).toEqual([{ shared: true }]); expect(JSON.parse(localStorage.getItem('untube_me')!).shared).toBe(true)
  })
  it('and on, also where several people signed in', async () => {
    sessionStorage.setItem('untube_here', '1'); const s = await open({ shared: true }, { 'PUT /api/me': () => { const now = JSON.parse(localStorage.getItem('untube_me')!); return { ...now, shared: true, always: now.id } } }); expect(always()).not.toBeChecked(); await userEvent.click(always()); await waitFor(() => expect(always()).toBeChecked()); expect(s.sent('PUT', '/api/me').map(c => c.body)).toEqual([{ shared: false }])
  })
  it('it is off where a child is always in', async () => { sessionStorage.setItem('untube_here', '1'); await open({ always: 4 } as object); expect(always()).not.toBeChecked() })
  it('what is not saved stays as it was', async () => { sessionStorage.setItem('untube_here', '1'); await open({ shared: true }, { 'PUT /api/me': () => refuse(400, { error: 'This is no device.' }) }); await userEvent.click(always()); await toast('Not saved: This is no device.'); expect(always()).not.toBeChecked() })
})

describe('the login screen', () => {
  it('can move less, on this device only', async () => {
    localStorage.setItem('untube_me', JSON.stringify(NOOR)); who = NOOR; const s = await openSettings('appearance', {}, server({})), less = await screen.findByRole('switch', { name: 'Reduce login screen motion' }); expect(less).not.toBeChecked(); expect(row('door_calm')).toHaveTextContent('Only on this device')
    await userEvent.click(less); expect(less).toBeChecked(); expect(localStorage.getItem('untube_calm')).toBe('true'); expect(s.sent('PUT', '/api/settings')).toEqual([]); await userEvent.click(less); expect(localStorage.getItem('untube_calm')).toBe('false')
  })
  it('there is none while nobody signs in', async () => { await openSettings('appearance'); await waitFor(() => row('accent')); expect(document.querySelector('[data-at=door_calm]')).toBeNull() })
})

describe('the rest', () => {
  it('my data in one file', async () => {
    const s = await open(), clicked: string[] = [], click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicked.push(this.getAttribute('href')!, String(this.hasAttribute('download'))) }); const before = s.sent('GET', '/api/me').length
    await press('Download', 'my_data'); await waitFor(() => expect(clicked).toEqual(['/api/me/data', 'true'])); expect(s.sent('GET', '/api/me').length).toBeGreaterThan(before); click.mockRestore() // so nobody who was signed out meanwhile gets a file with an error in it
  })
  it.each([['one', [ROBIN, SAM], 'Robin looks after downloads, storage and the server.'], ['two', [ROBIN, { ...SAM, role: 'admin' }], 'Robin and Sam look after downloads, storage and the server.']])('says who looks after the server: %s', async (_, others, text) => { await open({ others: others as object[] }); screen.getByText(text) })
  it('an admin knows', async () => { await open({ role: 'admin', others: [ROBIN] }); expect(screen.queryByText(/looks? after/)).toBeNull() })
  it('the search finds it', async () => { await open(); const q = screen.getByRole('textbox', { name: 'Find a setting' }); for (const [text, name] of [['photo', /Name and picture/], ['sign out devices', /Your devices/], ['export', /Take it along/], ['biggest', /What takes most/]] as const) { await userEvent.clear(q); await userEvent.type(q, text); await screen.findByRole('link', { name }) } })
})

describe('signing in with a service', () => {
  const NOT = { name: 'authentik', as: null, since: null }, IS = { name: 'authentik', as: 'noor', since: new Date().toISOString() }, PATH = '/api/me/outside'
  const mine = async (outside: object | undefined, answers: Record<string, Answer> = {}, more: object = {}) => open({ ...more, ...(outside && { outside }) } as object, { [`GET ${PATH}`]: () => ({ back: false, bad: '' }), ...answers })
  /** The app has its own copy of this, so it is asked for once it runs. */
  const gone = async () => { const { page } = await import('../src/data/update'); return page.leave = vi.fn() }
  it('is nowhere while there is none', async () => { const s = await mine(undefined); expect(lines('signing_in').map(l => l[0])).toEqual(['PIN', 'Password']); expect(s.sent('GET', PATH)).toHaveLength(0) })
  it('connects', async () => {
    const s = await mine(NOT, { [`POST ${PATH}`]: () => ({ to: 'https://auth.example.com/authorize' }) }), leave = await gone()
    expect(lines('signing_in')[0]).toEqual(['authentik', 'Sign in with your account there. Everything you have here stays.']); await press('Connect'); await waitFor(() => expect(leave).toHaveBeenCalledWith('https://auth.example.com/authorize')); expect(s.sent('POST', PATH)).toHaveLength(1)
    expect(section('signing_in').getByRole('button', { name: 'Connect' })).toHaveAttribute('aria-busy', 'true')
  })
  it('says that it does not answer', async () => {
    await mine(NOT, { [`POST ${PATH}`]: () => refuse(502, { error: 'authentik does not answer.' }) }); await press('Connect'); await toast('Not connected: authentik does not answer.'); expect(section('signing_in').getByRole('button', { name: 'Connect' })).toBeEnabled()
  })
  it('says how it went, once one is back', async () => {
    await mine(IS, { [`GET ${PATH}`]: () => ({ back: true, bad: '' }) }); await toast('authentik is connected'); expect(lines('signing_in')[0]).toEqual(['authentik', 'Connected as noor since today'])
  })
  it('says why it did not go, until one tries again', async () => {
    await mine(NOT, { [`GET ${PATH}`]: () => ({ back: true, bad: 'tess has no access to UnTube in authentik.' }), [`POST ${PATH}`]: () => ({ to: 'https://auth.example.com/' }) }); const leave = await gone()
    await section('signing_in').findByText('tess has no access to UnTube in authentik.'); await press('Connect'); await waitFor(() => expect(leave).toHaveBeenCalled()); expect(section('signing_in').queryByText(/no access/)).toBeNull()
  })
  it('hears it too on a page that stayed', async () => {
    const now = { back: false, bad: '' }; await mine(NOT, { [`GET ${PATH}`]: () => ({ ...now }), [`POST ${PATH}`]: () => ({ to: 'https://auth.example.com/' }) }); const leave = await gone(); await press('Connect'); await waitFor(() => expect(leave).toHaveBeenCalled())
    now.back = true; who = { ...who, outside: IS } as typeof who; document.dispatchEvent(new Event('visibilitychange')); await toast('authentik is connected'); await waitFor(() => expect(section('signing_in').getByRole('button', { name: 'Disconnect' })).toBeEnabled())
  })
  it('where it is the only way in it stays', async () => {
    await mine({ ...IS, only: true }); expect(lines('signing_in').map(l => l[1])).toEqual(['Connected as noor since today. Here everybody signs in with it.', 'For “Who’s watching?” on shared devices.', 'Only for the way out of the Kids look. Here everybody signs in with authentik.']); expect(section('signing_in').queryByRole('button', { name: 'Disconnect' })).toBeNull()
  })
  it('somebody new begins with a PIN, once', async () => {
    await mine(IS, {}, { password_at: '' }); location.hash = '#settings/playback'; await waitFor(() => expect(document.querySelector('[data-at=pin]')).toBeNull()); sessionStorage.setItem('untube_first_pin', '1'); location.hash = '#settings/you?at=pin'; await screen.findByRole('heading', { name: 'Choose a PIN' }); screen.getByText('4 to 6 digits. For shared devices, and to leave the Kids look.'); expect(sessionStorage.getItem('untube_first_pin')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Not now' })); expect(screen.queryByRole('heading', { name: 'Choose a PIN' })).toBeNull(); await press('Set'); screen.getByText('4 to 6 digits. You type it once more after this.'); screen.getByRole('button', { name: 'Cancel' })
  })
  it('disconnects, after a question', async () => {
    const s = await mine(IS, { [`DELETE ${PATH}`]: () => { who = { ...who, outside: NOT } as typeof who; return { ok: true } } }); await press('Disconnect'); let d = await dialog('Disconnect authentik?')
    d.getByText('From then on you sign in with your name and your password of UnTube. Devices where you came in with authentik are signed out, except this one.'); await userEvent.click(d.getByRole('button', { name: 'Cancel' })); expect(s.sent('DELETE', PATH)).toHaveLength(0)
    await press('Disconnect'); d = await dialog('Disconnect authentik?'); await userEvent.click(d.getByRole('button', { name: 'Disconnect' })); await toast('authentik is disconnected'); await waitFor(() => expect(section('signing_in').getByRole('button', { name: 'Connect' })).toBeEnabled()); expect(s.sent('DELETE', PATH)).toHaveLength(1)
  })
  it('first asks for a password where there is none', async () => {
    const s = await mine(IS, { 'PUT /api/me/password': () => ({ ok: true }) }, { password_at: '' }); expect(section('signing_in').getByRole('button', { name: 'Disconnect' })).toBeDisabled()
    expect(lines('signing_in').map(l => l[1])).toEqual(['Connected as noor since today. To disconnect, choose a password first.', 'For “Who’s watching?” on shared devices.', 'You have none yet. With one you can also get in when authentik does not answer.'])
    await userEvent.click(within(row('password')).getByRole('button', { name: 'Choose' })); const d = await dialog('Choose a password'); await userEvent.type(d.getByLabelText('New password'), 'a password of my own'); await userEvent.click(d.getByRole('button', { name: 'Choose' })); await toast('Your password is kept'); expect(s.sent('PUT', '/api/me/password')).toHaveLength(1)
  })
})
