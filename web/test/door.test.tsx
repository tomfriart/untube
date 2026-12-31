import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refuse, server, type Answer } from './library'
import { fakeDevice } from './setup'
import { colour, offIOS, onIOS } from './ios'

const card = (id: number, name: string, pin = 0) => ({ id, name, role: 'member', shape: '', tint: 0, photo: 0, pin })
const PEOPLE = [card(1, 'Robin', 4), card(2, 'Noor', 6), card(3, 'Sam')]
const LOOK = { theme: 'dark', accent: 'teal', accent_custom: '', skin: 'expressive', glass_tint: 55, glass_colours: true, glass_strength: 60, dot_accent: 'none', dot_mono: false }
const inside = (person: number) => ({ ok: true, person, look: LOOK })

async function knock({ people = PEOPLE, at = 'who', answers = {}, admin = 'Robin' }: { people?: object[]; at?: 'who' | 'sign-in' | 'in'; answers?: Record<string, Answer>; admin?: string } = {}) {
  vi.resetModules(); fakeDevice(true, true); history.replaceState(null, '', '#watch/x')
  const s = server([], { 'GET /api/door': () => ({ on: true, at, shared: people.length > 1, people, admin }), ...answers })
  const who = await import('../src/data/me'), { page } = await import('../src/data/update'), { App } = await import('../src/app'); page.reload = vi.fn()
  who.knock(at === 'in' ? 'who' : at); render(<App />)
  return Object.assign(s, { who, page })
}
const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name })
const press = async (...names: string[]) => { for (const n of names) await userEvent.click(screen.getByRole('button', { name: n })) }
const press2 = async (name: string) => { await userEvent.click(await screen.findByRole('button', { name })) }
const dots = () => screen.getByRole('img', { name: /digits/ }).getAttribute('aria-label')
const pinOf = async (name: string) => { await userEvent.click(await screen.findByRole('button', { name })); await heading(name) }
const later = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms) }
beforeEach(() => { sessionStorage.clear() })

describe('who is watching', () => {
  it('shows who signed in on this device, and nothing of the app', async () => {
    await knock(); const h = await heading('Who’s watching?'); expect(h).toHaveFocus()
    expect(screen.getAllByRole('button').map(b => b.textContent!.slice(1))).toEqual(['Robin', 'Noor', 'Sam', 'omeone else']); expect(screen.queryByRole('navigation')).toBeNull(); expect(document.title).toBe('UnTube')
  })
  it('nothing is asked but the door itself', async () => { const s = await knock(); await heading('Who’s watching?'); expect(s.calls.map(c => c.path)).toEqual(['/api/door']) })
  it('somebody else, and back', async () => {
    await knock(); await userEvent.click(await screen.findByRole('button', { name: 'Someone else' })); expect(await heading('Sign in to UnTube')).toHaveFocus(); expect(screen.getByText(/Forgot your password/)).toHaveTextContent('Robin can give you a new one.')
    await press('Back to who’s watching'); await heading('Who’s watching?')
  })
  it('a server that does not answer: says so and tries again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true }); let down = true; await knock({ answers: { 'GET /api/door': () => down ? refuse(502, {}) : { on: true, at: 'who', shared: true, people: PEOPLE, admin: 'Robin' } } })
    await heading('UnTube does not answer'); down = false; await act(() => later(6000)); await heading('Who’s watching?')
  })
  it.each([['nobody has to sign in any more', { on: false, at: 'in' }], ['another tab opened it already', { on: true, at: 'in' }]])('%s: starts over', async (_, door) => { const s = await knock({ answers: { 'GET /api/door': () => ({ people: PEOPLE, shared: true, admin: '', ...door }) } }); await waitFor(() => expect(s.page.reload).toHaveBeenCalledTimes(1)) })
  it('opened anew on a shared device: asks, also while somebody is in', async () => {
    localStorage.setItem('untube_me', JSON.stringify({ ...card(2, 'Noor', 6), shared: true, others: [] })); vi.resetModules(); fakeDevice(true, true)
    const s = server([], { 'GET /api/door': () => ({ on: true, at: 'in', shared: true, people: PEOPLE, admin: 'Robin' }) }), { App } = await import('../src/app'); render(<App />); await heading('Who’s watching?'); expect(s.calls.map(c => c.path)).toEqual(['/api/door'])
  })
})

describe('the PIN', () => {
  it('opens by itself after the last digit, in the look of that person', async () => {
    const s = await knock({ answers: { 'POST /api/door/open': () => inside(1) } }); await pinOf('Robin'); expect(dots()).toBe('0 of 4 digits'); await press('1', '2', '3'); expect([dots(), s.sent('POST', '/api/door/open').length]).toEqual(['3 of 4 digits', 0]); await press('4')
    await waitFor(() => expect(s.page.reload).toHaveBeenCalledTimes(1)); expect(s.sent('POST', '/api/door/open').map(c => c.body)).toEqual([{ person: 1, pin: '1234' }])
    expect([JSON.parse(localStorage.getItem('untube_theme')!).accent, JSON.parse(localStorage.getItem('untube_me')!).name]).toEqual(['teal', 'Robin'])
  })
  it('as many digits as the person has', async () => { await knock(); await pinOf('Noor'); expect(dots()).toBe('0 of 6 digits') })
  it('works with a keyboard', async () => {
    const s = await knock({ answers: { 'POST /api/door/open': () => inside(1) } }); await pinOf('Robin'); await userEvent.keyboard('9{Backspace}12'); expect(dots()).toBe('2 of 4 digits'); await userEvent.keyboard('x{Control>}5{/Control}34')
    await waitFor(() => expect(s.sent('POST', '/api/door/open').map(c => c.body)).toEqual([{ person: 1, pin: '1234' }]))
  })
  it('Escape and the arrow go back', async () => { await knock(); await pinOf('Robin'); await userEvent.keyboard('{Escape}'); await heading('Who’s watching?'); await pinOf('Noor'); await press('Back to who’s watching'); await heading('Who’s watching?') })
  it('wrong: says how many tries are left, and starts again', async () => {
    let left = 4; await knock({ answers: { 'POST /api/door/open': () => refuse(403, { error: 'Wrong PIN.', left: left-- }) } }); await pinOf('Robin'); await userEvent.keyboard('1111'); expect(await screen.findByRole('alert')).toHaveTextContent('Wrong PIN. 4 more tries.')
    await userEvent.keyboard('2'); expect(dots()).toBe('1 of 4 digits'); expect(screen.queryByRole('alert')).toBeNull(); left = 1; await userEvent.keyboard('222'); expect(await screen.findByRole('alert')).toHaveTextContent('Wrong PIN. 1 more try.')
  })
  it('too many wrong tries: the keys are off while the seconds count down', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true }); const s = await knock({ answers: { 'POST /api/door/open': () => refuse(429, { error: 'Too many wrong tries.', wait: 30 }) } }); await pinOf('Robin'); await userEvent.keyboard('1111')
    const note = await screen.findByRole('alert'); expect(note).toHaveTextContent('Too many wrong tries. You can try again in 30 seconds.'); await act(() => later(6000)); expect(document.querySelector('.door-note')).toHaveTextContent(/in 2[34] seconds/); expect(note).toHaveTextContent('in 30 seconds') // read out once, not every second
    expect(screen.getByRole('button', { name: '5' })).toBeDisabled(); await userEvent.keyboard('1'); expect(dots()).toBe('0 of 4 digits'); expect(screen.getByRole('button', { name: 'Password instead' })).toBeEnabled()
    await act(() => later(25_000)); expect(screen.getByRole('button', { name: '5' })).toBeEnabled(); expect(s.sent('POST', '/api/door/open')).toHaveLength(1)
  })
  it('the connection drops while typing: stays, says so, and signs nobody out', async () => {
    const s = await knock({ answers: { 'POST /api/door/open': () => inside(1) } }); await pinOf('Robin'); s.down = true; await userEvent.keyboard('1234'); expect(await screen.findByRole('alert')).toHaveTextContent('No connection to UnTube.'); expect([dots(), s.who.door.value]).toEqual(['0 of 4 digits', 'who'])
    s.down = false; await userEvent.keyboard('1234'); await waitFor(() => expect(s.page.reload).toHaveBeenCalled())
  })
  it('one answer at a time', async () => { let give = (_: unknown) => {}; const s = await knock({ answers: { 'POST /api/door/open': () => new Promise(r => { give = r }) } }); await pinOf('Robin'); await userEvent.keyboard('123456789'); expect(s.sent('POST', '/api/door/open')).toHaveLength(1); await act(async () => give(inside(1))); await waitFor(() => expect(s.page.reload).toHaveBeenCalledTimes(1)) })
  it('this device was signed out meanwhile: signing in', async () => {
    let at = 'who'; await knock({ answers: { 'GET /api/door': () => ({ on: true, at, shared: true, people: at === 'who' ? PEOPLE : [], admin: '' }), 'POST /api/door/open': () => { at = 'sign-in'; return refuse(401, { error: 'Sign in first.', door: 'sign-in' }) } } })
    await pinOf('Robin'); await userEvent.keyboard('1234'); await heading('Sign in to UnTube'); expect(screen.queryByRole('button', { name: /Back/ })).toBeNull(); expect(screen.getByText(/Forgot/)).toHaveTextContent('Forgot your password? An admin can give you a new one.')
  })
})

describe('the password', () => {
  it('for whoever has no PIN', async () => {
    const s = await knock({ answers: { 'POST /api/door/open': () => inside(3) } }); await pinOf('Sam'); expect(screen.getByText(/goes faster/)).toBeInTheDocument(); const field = screen.getByLabelText('Password'); expect([field.getAttribute('type'), field.getAttribute('autocomplete')]).toEqual(['password', 'current-password'])
    await press('Show the password'); expect(field).toHaveAttribute('type', 'text'); await press('Hide the password'); await userEvent.type(field, 'the password of Sam{Enter}'); await waitFor(() => expect(s.sent('POST', '/api/door/open').map(c => c.body)).toEqual([{ person: 3, password: 'the password of Sam' }])); await waitFor(() => expect(s.page.reload).toHaveBeenCalled())
  })
  it('instead of the PIN, and back to it', async () => { await knock(); await pinOf('Robin'); await press('Password instead'); expect(screen.getByLabelText('Password')).toBeInTheDocument(); expect(screen.queryByText(/goes faster/)).toBeNull(); await press('Back to the PIN'); expect(dots()).toBe('0 of 4 digits') })
  it('typing goes into the field', async () => { await knock(); await pinOf('Sam'); await userEvent.keyboard('abc'); expect(screen.getByLabelText('Password')).toHaveValue('abc') })
  it('wrong', async () => { await knock({ answers: { 'POST /api/door/open': () => refuse(403, { error: 'Wrong password.', left: 2 }) } }); await pinOf('Sam'); await userEvent.type(screen.getByLabelText('Password'), 'x{Enter}'); expect(await screen.findByRole('alert')).toHaveTextContent('Wrong password. 2 more tries.'); expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(/Wrong password/) })
})

describe('signing in', () => {
  const fill = async (name = 'Noor', password = 'the password of Noor') => { await userEvent.type(await screen.findByLabelText('Name'), name); await userEvent.type(screen.getByLabelText('Password'), password) }
  it('on a new device', async () => {
    const s = await knock({ at: 'sign-in', people: [], admin: '', answers: { 'POST /api/door/sign-in': () => inside(2) } }); await heading('Sign in to UnTube'); expect(screen.queryByRole('button', { name: /Back/ })).toBeNull(); expect(screen.getByRole('checkbox', { name: 'Stay signed in on this device' })).toBeChecked()
    expect([screen.getByLabelText('Name'), screen.getByLabelText('Password')].map(e => [e.id, e.getAttribute('autocomplete')])).toEqual([['username', 'username'], ['current-password', 'current-password']])
    await fill(); await press('Sign in'); await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); expect(s.sent('POST', '/api/door/sign-in')[0]!.body).toMatchObject({ name: 'Noor', password: 'the password of Noor', stays: true, device: { kind: expect.stringMatching(/phone|tablet|computer/), name: expect.any(String) } }); expect(location.hash).toBe('#watch/x')
  })
  it('only for now', async () => { const s = await knock({ at: 'sign-in', people: [], answers: { 'POST /api/door/sign-in': () => inside(2) } }); await fill(); await userEvent.click(screen.getByRole('checkbox')); await press('Sign in'); await waitFor(() => expect(s.sent('POST', '/api/door/sign-in')[0]!.body).toMatchObject({ stays: false })) })
  it('nothing filled in: nothing sent', async () => { const s = await knock({ at: 'sign-in', people: [] }); await heading('Sign in to UnTube'); await press('Sign in'); await userEvent.type(screen.getByLabelText('Name'), 'Noor'); await press('Sign in'); expect(s.sent('POST', '/api/door/sign-in')).toHaveLength(0) })
  it('wrong, waiting, and again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true }); let say = refuse(403, { error: 'That name and password do not belong together.', left: 1 }); await knock({ at: 'sign-in', people: [], answers: { 'POST /api/door/sign-in': () => say } }); await fill(); await press('Sign in')
    expect(await screen.findByRole('alert')).toHaveTextContent('That name and password do not belong together. 1 more try.'); say = refuse(429, { error: 'Too many wrong tries.', wait: 900 }); await press('Sign in'); await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Too many wrong tries. You can try again in 15 minutes.'))
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled(); await act(() => later(901_000)); expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled(); expect(screen.getByLabelText('Name')).toHaveValue('Noor')
  })
})

describe('a device that always opens for one child', () => {
  const FINN = { ...card(4, 'Finn'), role: 'child' }, HOUSE = [...PEOPLE, FINN]
  /** Opened anew, or after somebody left with a PIN. */
  const come = async (anew: boolean, answers: Record<string, Answer> = {}, later = false) => {
    localStorage.setItem('untube_me', JSON.stringify({ ...card(1, 'Robin', 4), role: 'admin', shared: true, always: 4, others: [] })); if (!anew) { sessionStorage.setItem('untube_here', '1'); localStorage.setItem('untube_door', '"who"') } if (later) { sessionStorage.clear(); localStorage.setItem('untube_me', JSON.stringify({ ...FINN, shared: true, always: 4, others: [] })) }
    vi.resetModules(); fakeDevice(true, true); history.replaceState(null, '', '#feed'); const s = server([], { 'GET /api/door': () => ({ on: true, at: anew ? 'in' : 'who', shared: true, always: 4, people: HOUSE, admin: 'Robin' }), 'POST /api/door/open': () => inside(4), ...answers })
    const { page } = await import('../src/data/update'), { App } = await import('../src/app'); page.reload = vi.fn(); render(<App />); return Object.assign(s, { page })
  }
  it('is open when UnTube is opened anew, without a question', async () => { const s = await come(true); await waitFor(() => expect(s.page.reload).toHaveBeenCalledTimes(1)); expect(s.sent('POST', '/api/door/open').map(c => c.body)).toEqual([{ person: 4 }]); expect(screen.queryByText('Who’s watching?')).toBeNull(); expect(JSON.parse(localStorage.getItem('untube_me')!)).toMatchObject({ id: 4, role: 'child', always: 4, shared: true }) })
  it('left with a PIN, closed and opened anew: the child again', async () => { const s = await come(false, {}, true); await waitFor(() => expect(s.sent('POST', '/api/door/open').map(c => c.body)).toEqual([{ person: 4 }])) })
  it('who left it with a PIN chooses', async () => { const s = await come(false); await heading('Who’s watching?'); expect(s.sent('POST', '/api/door/open')).toHaveLength(0) })
  it('a child brings everything its figure has, however it comes in', async () => {
    const WORN = { ...FINN, shape: 'sun', tint: 5, wears: 'crown/tongue/wand' }, kept = () => JSON.parse(localStorage.getItem('untube_me')!), door = (at: string) => ({ 'GET /api/door': () => ({ on: true, at, shared: true, always: 4, people: [...PEOPLE, WORN], admin: 'Robin' }) })
    const a = await come(true, door('in')); await waitFor(() => expect(a.page.reload).toHaveBeenCalledTimes(1)); expect(kept()).toMatchObject({ id: 4, shape: 'sun', tint: 5, wears: 'crown/tongue/wand' })
    cleanup(); const b = await come(false, door('who')); await heading('Who’s watching?'); await press2('Finn'); await waitFor(() => expect(b.page.reload).toHaveBeenCalledTimes(1)); expect(kept()).toMatchObject({ id: 4, shape: 'sun', tint: 5, wears: 'crown/tongue/wand' })
  })
  it('it does not open: then one chooses', async () => { await come(true, { 'POST /api/door/open': () => refuse(404, { error: 'Nobody like that signed in on this device.' }) }); await heading('Who’s watching?') })
})

describe('the look an admin chose for this page', () => {
  const root = document.documentElement, FIXED = { skin: 'expressive', theme: 'light', accent: 'teal' }
  it('is worn before anybody is shown, and the person brings their own', async () => {
    const s = await knock({ answers: { 'GET /api/door': () => ({ on: true, at: 'who', shared: true, people: PEOPLE, admin: 'Robin', look: FIXED }), 'POST /api/door/open': () => inside(1) } }); await heading('Who’s watching?'); expect([root.dataset.skin, root.dataset.theme, root.dataset.accent]).toEqual(['expressive', 'light', 'teal']); expect(localStorage.getItem('untube_theme')).toBeNull()
    await pinOf('Robin'); await userEvent.keyboard('1234'); await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); expect(JSON.parse(localStorage.getItem('untube_theme')!)).toMatchObject({ theme: 'dark', accent: 'teal' })
  })
  it('a child takes nothing of it along', async () => {
    const s = await knock({ people: [{ ...card(4, 'Finn'), role: 'child' }], answers: { 'GET /api/door': () => ({ on: true, at: 'who', shared: true, people: [{ ...card(4, 'Finn'), role: 'child' }], admin: 'Robin', look: FIXED }), 'POST /api/door/open': () => ({ ok: true }) } }); await press2('Finn'); await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); expect(localStorage.getItem('untube_theme')).toBeNull()
  })
})

describe('it asks for the password again', () => {
  const settings = async (answers: Record<string, Answer>) => {
    localStorage.setItem('untube_me', JSON.stringify({ ...card(1, 'Robin', 4), role: 'admin', shared: false, others: [] })); vi.resetModules(); fakeDevice(true); history.replaceState(null, '', '#library')
    const s = server([], answers), { App } = await import('../src/app'), { api } = await import('../src/lib/api'); (await import('../src/data/library')).loaded.value = true; render(<App />); await screen.findByRole('heading', { level: 1 }); return { s, api }
  }
  it('over the page, and goes on with what was asked', async () => {
    let proved = false; const { s, api } = await settings({ 'GET /api/secret': () => proved ? { ok: 1 } : refuse(403, { error: 'This asks for your password.', ask: 'password' }), 'POST /api/door/prove': c => { proved = (c.body as { password: string }).password === 'right'; return proved ? { ok: true } : refuse(403, { error: 'Wrong password.', left: 4 }) } })
    let got: unknown; act(() => { void api('/api/secret').then(x => { got = x }) }); const box = await screen.findByRole('dialog', { name: 'It’s you, Robin?' }), field = within(box).getByLabelText('Password'); expect(field).toHaveFocus()
    await userEvent.type(field, 'wrong{Enter}'); expect(await within(box).findByRole('alert')).toHaveTextContent('Wrong password. 4 more tries.'); await userEvent.clear(field); await userEvent.type(field, 'right{Enter}'); await waitFor(() => expect(got).toEqual({ ok: 1 })); expect(screen.queryByRole('dialog')).toBeNull(); expect(s.sent('GET', '/api/secret')).toHaveLength(2)
  })
  it('or not', async () => {
    const { api } = await settings({ 'GET /api/secret': () => refuse(403, { error: 'This asks for your password.', ask: 'password' }) }); let said = ''; act(() => { void api('/api/secret').catch(e => { said = (e as Error).message }) }); await screen.findByRole('dialog'); await press('Cancel'); await waitFor(() => expect(said).toBe('This asks for your password.')); expect(screen.queryByRole('dialog')).toBeNull()
  })
})
it('alone nothing of the door is loaded', async () => { const loaded = vi.fn(); vi.resetModules(); vi.doMock('../src/door/Door', () => { loaded(); return { Door: () => null } }); fakeDevice(true); server([]); const { App } = await import('../src/app'); render(<App />); await screen.findByRole('heading', { level: 1 }); fireEvent.keyDown(document.body, { key: 'a' }); expect(loaded).not.toHaveBeenCalled(); vi.doUnmock('../src/door/Door') })

describe('the coloured page of the Expressive theme', () => {
  const door = () => document.querySelector<HTMLElement>('main.door')!
  const look = async (theme: string, accent: string, skin: string) => { await knock(); await heading('Who’s watching?'); const { adoptSettings } = await import('../src/theme/theme'); await act(() => adoptSettings({ ...LOOK, theme, accent, skin })) }
  it('has the colour of the theme, and things lie on it', async () => {
    await look('dark', 'violet', 'expressive'); expect(door()).toHaveClass('coat'); expect(door().style.getPropertyValue('--sf')).toBe('#2c1c66')
    const things = document.querySelector('.scatter')!; expect(things).toHaveAttribute('aria-hidden', 'true'); expect(things.children.length).toBeGreaterThanOrEqual(3)
  })
  it('moves on the page, or as pictures where that was chosen', async () => {
    await look('dark', 'violet', 'expressive'); expect(document.querySelector('.scatter svg')).toBeInTheDocument(); expect(document.querySelector('.scatter img')).toBeNull(); const { calm, setCalm } = await import('../src/theme/calm')
    act(() => setCalm(true)); expect(document.querySelector('.scatter img')).toBeInTheDocument(); expect(document.querySelector('.scatter svg')).toBeNull(); expect(localStorage.getItem('untube_calm')).toBe('true'); act(() => setCalm(false)); expect(calm.value).toBe(false)
  })
  it('light, and blue', async () => { await look('light', 'blue', 'expressive'); expect(door().style.getPropertyValue('--sf')).toBe('#b5ccff') })
  it('the strip behind the clock of an iPhone has it too', async () => { onIOS(); try { await look('dark', 'violet', 'expressive'); expect(colour()).toBe('#2c1c66') } finally { offIOS() } })
  it('Glass and Dot keep their own', async () => { await look('dark', 'violet', 'dot'); expect(document.documentElement.dataset.skin).toBe('dot'); expect(door()).not.toHaveClass('coat'); expect(door().style.length).toBe(0); expect(document.querySelector('.scatter')).toBeNull() })
})

describe('it asks who one is, with the service', () => {
  const HOW = 'GET /api/me/outside', THERE = 'POST /api/door/prove/away', TO = 'https://auth.example.com/authorize'
  const begin = async (more: object, answers: Record<string, Answer> = {}, hash = '#library') => {
    localStorage.setItem('untube_me', JSON.stringify({ ...card(1, 'Robin', 4), role: 'admin', shared: false, others: [], password_at: '2026-11-03T10:00:00+00:00', outside: { name: 'authentik', as: 'robin', since: '2026-12-25T10:00:00+00:00' }, ...more })); vi.resetModules(); fakeDevice(true); history.replaceState(null, '', hash)
    const now = { sure: false, how: { back: false, bad: '' } as object }, s = server([], { 'GET /api/secret': () => now.sure ? { ok: 1 } : refuse(403, { error: 'This asks for your password.', ask: 'password' }), [THERE]: () => ({ to: TO }), [HOW]: () => now.how, ...answers }), { page } = await import('../src/data/update'), { App } = await import('../src/app'), { api } = await import('../src/lib/api')
    page.leave = vi.fn(); (await import('../src/data/library')).loaded.value = true; render(<App />); await screen.findByRole('heading', { level: 1 }); return { s, api, page, now }
  }
  const ask = async (api: (path: string) => Promise<unknown>) => { const got = { is: undefined as unknown }; act(() => { void api('/api/secret').then(x => { got.is = x }, () => {}) }); return { got, box: within(await screen.findByRole('dialog', { name: 'It’s you, Robin?' })) } }
  const buttons = (box: ReturnType<typeof within>) => box.getAllByRole('button').map((b: HTMLElement) => b.textContent || b.ariaLabel)
  it('beside the password, and comes back to the same page', async () => {
    const { s, api, page } = await begin({}), { box } = await ask(api); expect(buttons(box)).toEqual(['Show the password', 'With authentik instead', 'Cancel', 'Continue']); await userEvent.click(box.getByRole('button', { name: 'With authentik instead' }))
    await waitFor(() => expect(page.leave).toHaveBeenCalledWith(TO)); expect(s.sent('POST', '/api/door/prove/away').map(c => c.body)).toEqual([{ at: '#library' }])
  })
  it.each([['who has no password', { password_at: '' }], ['who may not use it any more', { outside: { name: 'authentik', as: 'robin', since: '', only: true } }]])('without a field for %s', async (_, more) => {
    const { api } = await begin(more), { box } = await ask(api); expect(box.queryByLabelText('Password')).toBeNull(); expect(buttons(box)).toEqual(['Cancel', 'Continue with authentik']); box.getByText('This asks you to sign in with authentik, and again after 15 minutes without use. A PIN is not enough here.')
  })
  it('only the password for who is not connected', async () => { const { s, api } = await begin({ outside: { name: 'authentik', as: null, since: null, only: true } }), { box } = await ask(api); expect(buttons(box)).toEqual(['Show the password', 'Cancel', 'Continue']); expect(s.sent('GET', '/api/me/outside')).toHaveLength(0) })
  it('goes on with what was asked, on a page that stayed', async () => {
    const { api, page, now } = await begin({}), { got, box } = await ask(api); await userEvent.click(box.getByRole('button', { name: 'With authentik instead' })); await waitFor(() => expect(page.leave).toHaveBeenCalled())
    now.sure = true; now.how = { back: true, bad: '' }; document.dispatchEvent(new Event('visibilitychange')); await waitFor(() => expect(got.is).toEqual({ ok: 1 })); expect(screen.queryByRole('dialog')).toBeNull(); expect(sessionStorage.getItem('untube_proving')).toBeNull()
  })
  it('says why it did not go', async () => {
    const { api, now } = await begin({}); now.how = { back: true, bad: 'You signed in there as noor, and that is another account than yours.' }; const { box } = await ask(api); expect(await box.findByRole('alert')).toHaveTextContent('You signed in there as noor, and that is another account than yours.')
  })
  it('says that it does not answer', async () => {
    const { api } = await begin({}, { [THERE]: () => refuse(502, { error: 'authentik does not answer.' }) }), { box } = await ask(api); await userEvent.click(box.getByRole('button', { name: 'With authentik instead' })); expect(await box.findByRole('alert')).toHaveTextContent('authentik does not answer.'); expect(box.getByRole('button', { name: 'With authentik instead' })).toBeEnabled()
  })
  it('on a page that is loaded anew: says that it can be done again, once', async () => {
    sessionStorage.setItem('untube_proving', '1'); const { s } = await begin({}, { [HOW]: () => ({ back: true, bad: '' }) }); await screen.findByText('It’s you. Now do that once more.', { selector: '.toast span' }); expect(sessionStorage.getItem('untube_proving')).toBeNull(); expect(s.sent('GET', '/api/me/outside')).toHaveLength(1)
  })
})
