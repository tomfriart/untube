/** The door with authentik: going there, coming back, the first time, and what goes wrong. */
import { act, render, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refuse, server, type Answer } from './library'
import { fakeDevice } from './setup'

const card = (id: number, name: string, pin = 0, more: object = {}) => ({ id, name, role: 'member', shape: '', tint: 0, photo: 0, pin, outside: false, password: true, ...more })
const LOOK = { theme: 'dark', accent: 'teal', accent_custom: '', skin: 'expressive', glass_tint: 55, glass_colours: true, glass_strength: 60, dot_accent: 'none', dot_mono: false }
const inside = (person: number) => ({ ok: true, person, look: LOOK }), TO = 'https://auth.example.com/application/o/authorize/?state=x', FIRST = { what: 'first', as: 'noor', name: 'Noor', new: true }
const AWAY = 'POST /api/door/away', DEVICE = { name: expect.any(String), kind: 'computer' }

interface Setup { people?: object[]; arrived?: object | undefined; answers?: Record<string, Answer>; outside?: object | null; at?: string; me?: object; always?: number }
async function knock({ people = [], arrived, answers = {}, outside = { name: 'authentik' }, at, me, always }: Setup = {}) {
  vi.resetModules(); fakeDevice(true, true); history.replaceState(null, '', '#watch/x')
  if (me) localStorage.setItem('untube_me', JSON.stringify(me)); localStorage.setItem('untube_door', JSON.stringify('sign-in'))
  const now = { arrived }, s = server([], { 'GET /api/door': () => ({ on: true, at: at ?? (people.length ? 'who' : 'sign-in'), shared: people.length > 1, always: always ?? null, people, admin: people.length ? 'Robin' : '', ...(outside && { outside }), ...(now.arrived && { arrived: now.arrived }) }), 'DELETE /api/door/arrived': () => { now.arrived = undefined; return { ok: true } }, [AWAY]: () => ({ to: TO }), ...answers })
  const { page } = await import('../src/data/update'), { App } = await import('../src/app'); page.reload = vi.fn(); page.leave = vi.fn(); render(<App />)
  return Object.assign(s, { page, now })
}
const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name }), press = async (name: string) => userEvent.click(await screen.findByRole('button', { name })), buttons = () => screen.getAllByRole('button').map(b => b.textContent || b.ariaLabel)
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

describe('signing in', () => {
  it('the button first, name and password behind it', async () => {
    await knock(); await heading('Sign in to UnTube'); expect(buttons()).toEqual(['Continue with authentik', 'Name and password instead']); expect(screen.queryByLabelText('Password')).toBeNull(); expect(screen.getByRole('checkbox', { name: 'Stay signed in on this device' })).toBeChecked()
    await press('Name and password instead'); expect(await heading('Sign in to UnTube')).toHaveFocus(); screen.getByLabelText('Password'); expect(screen.queryByRole('button', { name: /authentik/ })).toBeNull(); await press('Back'); await screen.findByRole('button', { name: 'Continue with authentik' })
  })
  it('nothing of it while it is off', async () => { await knock({ outside: null }); await heading('Sign in to UnTube'); screen.getByLabelText('Password'); expect(buttons()).toEqual(['Show the password', 'Sign in']) })
  it('a name and password work as before', async () => {
    const s = await knock({ answers: { 'POST /api/door/sign-in': () => inside(2) } }); await press('Name and password instead'); await userEvent.type(screen.getByLabelText('Name'), 'Noor'); await userEvent.type(screen.getByLabelText('Password'), 'made up{Enter}')
    await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); expect(s.sent('POST', '/api/door/sign-in')).toHaveLength(1)
  })
  it('goes there, once', async () => {
    const s = await knock(); await userEvent.click(await screen.findByRole('checkbox')); await press('Continue with authentik'); await waitFor(() => expect(s.page.leave).toHaveBeenCalledWith(TO)); expect(s.sent('POST', '/api/door/away').map(c => c.body)).toEqual([{ stays: false, device: DEVICE }])
    expect(screen.getByRole('button', { name: 'Continue with authentik' })).toBeDisabled(); expect(localStorage.getItem('untube_door')).toBe('"sign-in"')
  })
  it('can be pressed again after coming back without an answer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true }); await knock(); await press('Continue with authentik'); await act(async () => { await vi.advanceTimersByTimeAsync(5000) }); expect(screen.getByRole('button', { name: 'Continue with authentik' })).toBeEnabled(); vi.useRealTimers()
  })
  it('looks how it went when one is back on a page that stayed', async () => {
    const s = await knock(); await press('Continue with authentik'); await waitFor(() => expect(s.page.leave).toHaveBeenCalled()); s.now.arrived = FIRST; document.dispatchEvent(new Event('visibilitychange')); await heading('Welcome, Noor')
  })
  it('but only then', async () => { const s = await knock(); await press('Name and password instead'); document.dispatchEvent(new Event('visibilitychange')); await new Promise(r => setTimeout(r, 30)); expect(s.sent('GET', '/api/door')).toHaveLength(1) })
  it('does not answer', async () => {
    let down = true; const s = await knock({ answers: { [AWAY]: () => down ? refuse(502, { error: 'authentik does not answer.' }) : { to: TO } } }); await press('Continue with authentik'); expect(await heading('authentik does not answer')).toHaveFocus()
    screen.getByText('Devices that are signed in stay so. With a name and password you can still get in.'); expect(buttons()).toEqual(['Back', 'Try again', 'Name and password instead']); down = false; await press('Try again'); await waitFor(() => expect(s.page.leave).toHaveBeenCalledWith(TO))
  })
  it('switched off meanwhile: asks again', async () => { const s = await knock({ answers: { [AWAY]: () => refuse(409, { error: 'Nobody signs in here like that.' }) } }); await press('Continue with authentik'); await waitFor(() => expect(s.sent('GET', '/api/door')).toHaveLength(2)) })
  it('no connection: says so', async () => { const s = await knock(); await screen.findByRole('checkbox'); s.down = true; await press('Continue with authentik'); expect(await screen.findByRole('alert')).toHaveTextContent('No connection to UnTube.') })
})

describe('coming back', () => {
  const ME = { id: 1, name: 'Robin', role: 'admin', shared: true, others: [] }
  it('in: takes that person’s look, and nothing of the last one', async () => {
    const s = await knock({ at: 'in', arrived: { what: 'in', person: 2, look: LOOK } }); await waitFor(() => expect(s.page.reload).toHaveBeenCalledTimes(1)); expect(JSON.parse(localStorage.getItem('untube_theme')!).accent).toBe('teal'); expect(localStorage.getItem('untube_door')).toBeNull()
  })
  it('in: a shared device does not ask again who is watching', async () => {
    localStorage.removeItem('untube_door'); const s = await knock({ at: 'in', people: [card(1, 'Robin', 4), card(2, 'Noor')], me: ME, arrived: { what: 'in', person: 2, look: LOOK } }); await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); expect(screen.queryByText('Who’s watching?')).toBeNull()
  })
  it('a device that opens for a child waits for who came back', async () => {
    const finn = card(4, 'Finn', 0, { role: 'child' }), s = await knock({ people: [card(1, 'Robin', 4), finn], me: { ...ME, always: 4 }, always: 4, arrived: FIRST }); await heading('Welcome, Noor'); expect(s.sent('POST', '/api/door/open')).toHaveLength(0)
  })
  it('no access', async () => {
    const s = await knock({ arrived: { what: 'no-access', as: 'tess' } }); await heading('No access yet'); screen.getByText('authentik knows you as tess, but you are in none of the groups that may use this UnTube. An admin can change that.')
    await press('Use another account'); await waitFor(() => expect(s.page.leave).toHaveBeenCalled()); expect(s.sent('POST', '/api/door/away').map(c => c.body)).toEqual([{ stays: true, device: DEVICE, other: true }])
  })
  it.each([['lost', /came back in another browser, or it took too long/], ['refused', /authentik said no.*Admin, System, Log/], ['wrong', /did not hold.*Admin, System, Log/], ['again', /authentik let you through without asking who you are\. Sign out there/]])('failed: %s', async (why, text) => {
    const s = await knock({ arrived: { what: 'failed', why } }); await heading('That did not work'); screen.getByText(text); await press('Back'); await screen.findByRole('checkbox'); expect(s.sent('DELETE', '/api/door/arrived')).toHaveLength(1); await press('Continue with authentik')
  })
  it('its answer did not come', async () => { await knock({ arrived: { what: 'down' } }); await heading('authentik does not answer') })
})

describe('the first time', () => {
  it('connects with the name and password of here', async () => {
    let left = 4; const s = await knock({ arrived: FIRST, answers: { 'POST /api/door/connect': c => (c.body as { password: string }).password === 'right' ? inside(2) : refuse(403, { error: 'That name and password do not belong together.', left: left-- }) } })
    expect(await heading('Welcome, Noor')).toHaveFocus(); screen.getByText('This is your first time here with authentik. Do you already have a name and password for this UnTube?'); expect(buttons()).toEqual(['Back', 'Yes, connect the two', 'No, I’m new here'])
    await press('Yes, connect the two'); await heading('Which one is yours?'); screen.getByText('You do this once. Your channels, videos and playlists stay as they are.'); expect(screen.getByLabelText('Name')).toHaveValue('Noor'); expect(screen.queryByRole('checkbox')).toBeNull(); expect(screen.queryByText(/Forgot/)).toBeNull()
    await userEvent.type(screen.getByLabelText('Password'), 'wrong{Enter}'); expect(await screen.findByRole('alert')).toHaveTextContent('4 more tries'); await userEvent.clear(screen.getByLabelText('Password')); await userEvent.type(screen.getByLabelText('Password'), 'right'); await press('Connect')
    await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); expect(s.sent('POST', '/api/door/connect').at(-1)!.body).toEqual({ name: 'Noor', password: 'right' })
  })
  it('goes back a step, and then away from it', async () => { const s = await knock({ arrived: FIRST }); await press('Yes, connect the two'); await press('Back'); await heading('Welcome, Noor'); expect(s.sent('DELETE', '/api/door/arrived')).toHaveLength(0); await press('Back'); await heading('Sign in to UnTube'); expect(s.sent('DELETE', '/api/door/arrived')).toHaveLength(1) })
  it('makes somebody new', async () => { const s = await knock({ arrived: FIRST, answers: { 'POST /api/door/new': () => inside(5) } }); await press('No, I’m new here'); await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); expect(s.sent('POST', '/api/door/new')).toHaveLength(1) })
  it('asks once more when somebody here has the same name', async () => {
    const s = await knock({ arrived: { ...FIRST, name: 'Noor B.', same: 'Noor' }, answers: { 'POST /api/door/new': () => inside(5) } }); await press('No, I’m new here'); expect(await heading('Is that you?')).toHaveFocus(); expect(s.sent('POST', '/api/door/new')).toHaveLength(0)
    screen.getByText('There is already a Noor here. If that is you, connect the two: a new account begins without your channels and videos.'); expect(buttons()).toEqual(['Back', 'Yes, connect the two', 'No, make a new account'])
    await press('Back'); await heading('Welcome, Noor B.'); await press('No, I’m new here'); await press('Yes, connect the two'); await heading('Which one is yours?'); expect(screen.getByLabelText('Name')).toHaveValue('Noor'); await press('Back'); await press('No, I’m new here')
    await press('No, make a new account'); await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); expect(s.sent('POST', '/api/door/new')).toHaveLength(1)
  })
  it('only connects where an admin adds people', async () => { await knock({ arrived: { ...FIRST, new: false } }); await heading('Welcome, Noor'); screen.getByText(/Connect it with the name and password you have for this UnTube.*An admin can add you/); expect(buttons()).toEqual(['Back', 'Connect the two']) })
  it('took too long', async () => { await knock({ arrived: FIRST, answers: { 'POST /api/door/new': () => refuse(409, { error: 'This took too long. Begin again.' }) } }); await press('No, I’m new here'); expect(await screen.findByRole('alert')).toHaveTextContent('Begin again.') })
})

describe('who is watching', () => {
  const NOOR = card(2, 'Noor', 0, { outside: true }), TESS = card(5, 'Tess', 0, { outside: true, password: false }), ROBIN = card(1, 'Robin', 4, { outside: true }), people = [ROBIN, NOOR, card(3, 'Sam'), TESS], NOTE = 'authentik asks you to sign in again. Choose a PIN under Settings, You, and this goes faster.'
  it('without a PIN: authentik, or the password of here', async () => {
    const s = await knock({ people }); await press('Noor'); await heading('Noor'); screen.getByText(NOTE); expect(buttons()).toEqual(['Back to who’s watching', 'Continue with authentik', 'Password instead']); await press('Password instead'); screen.getByLabelText('Password'); await press('Back'); await press('Continue with authentik')
    await waitFor(() => expect(s.page.leave).toHaveBeenCalled()); expect(s.sent('POST', '/api/door/away').map(c => c.body)).toEqual([{ stays: true, device: DEVICE }])
  })
  it('somebody without a password has only authentik', async () => { await knock({ people }); await press('Tess'); await heading('Tess'); expect(buttons()).toEqual(['Back to who’s watching', 'Continue with authentik']) })
  it('who is not connected types a password', async () => { await knock({ people }); await press('Sam'); await heading('Sam'); screen.getByLabelText('Password'); expect(buttons()).toEqual(['Back to who’s watching', 'Show the password', 'Open']) })
  it('a PIN comes first, authentik behind it', async () => {
    await knock({ people }); await press('Robin'); await heading('Robin'); await press('Another way'); await screen.findByRole('button', { name: 'Continue with authentik' }); screen.getByText('authentik asks you to sign in again.'); await press('Password instead'); screen.getByLabelText('Password'); await press('Back'); await press('Back to the PIN'); screen.getByRole('img', { name: '0 of 4 digits' })
  })
  it('someone else: the button too, and back', async () => { await knock({ people }); await press('Someone else'); await heading('Sign in to UnTube'); await screen.findByRole('button', { name: 'Continue with authentik' }); await press('Name and password instead'); await press('Back'); await press('Back to who’s watching'); await heading('Who’s watching?') })
})

describe('somebody new', () => {
  it.each([['at once', { ...FIRST, name: 'Tess' }, ['No, I’m new here']], ['after one more question', { ...FIRST, same: 'Noor' }, ['No, I’m new here', 'No, make a new account']]])('chooses a PIN next, under Settings, You: %s', async (_, arrived, presses) => {
    const s = await knock({ arrived, answers: { 'POST /api/door/new': () => inside(7) } }); for (const p of presses) await press(p); await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); expect([location.hash, sessionStorage.getItem('untube_first_pin')]).toEqual(['#settings/you', '1'])
  })
  it('who connects what they have does not', async () => {
    const s = await knock({ arrived: FIRST, answers: { 'POST /api/door/connect': () => inside(2) } }); await press('Yes, connect the two'); await userEvent.type(await screen.findByLabelText('Password'), 'made up{Enter}'); await waitFor(() => expect(s.page.reload).toHaveBeenCalled()); expect(sessionStorage.getItem('untube_first_pin')).toBeNull()
  })
})

describe('where a name and password open nothing any more', () => {
  const ONLY = { name: 'authentik', only: true }
  it('says for whom they are', async () => { await knock({ outside: ONLY }); await heading('Sign in to UnTube'); expect(buttons()).toEqual(['Continue with authentik', 'Name and password, for an admin']); await press('Name and password, for an admin'); await screen.findByLabelText('Password'); expect(screen.queryByText(/Forgot your password/)).toBeNull() })
  it('also when it does not answer', async () => { await knock({ outside: ONLY, answers: { [AWAY]: () => refuse(502, { error: 'x' }) } }); await press('Continue with authentik'); await heading('authentik does not answer'); screen.getByText('Devices that are signed in stay so. One admin can still get in with a name and password.') })
  it('who is not connected yet goes there too', async () => { await knock({ outside: ONLY, people: [card(3, 'Sam', 0, { password: false })] }); await press('Sam'); await heading('Sam'); expect(buttons()).toEqual(['Back to who’s watching', 'Continue with authentik']) })
  it('a PIN goes on working', async () => { await knock({ outside: ONLY, people: [card(3, 'Sam', 4, { password: false })] }); await press('Sam'); await press('Another way'); await screen.findByRole('button', { name: 'Continue with authentik' }); expect(screen.queryByRole('button', { name: 'Password instead' })).toBeNull() })
})
