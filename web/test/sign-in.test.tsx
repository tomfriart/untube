/** Admin, Sign-in: the service people can sign in with. */
import { cleanup, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { choose } from './choose'
import { refuse, video, type Answer } from './library'
import { openApp } from './open'
import { ANSWERS, DEFAULTS, inRow, row, settle } from './settingsServer'
import type { Settings } from '../src/data/types'
import { navigatorWith } from './setup'

const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [] }, PATH = '/api/admin/sign-in'
const EMPTY = { on: false, issuer: '', client: '', secret: false, name: 'authentik', groups: [{ name: 'untube-admins', role: 'admin' }, { name: 'untube-members', role: 'member' }], others: '', new: true, address: '', heard: '', passwords: true, keeper: '', unconnected: ['Robin', 'Noor', 'Sam'] }
const FILLED = { ...EMPTY, issuer: 'https://auth.example.com/application/o/untube/', client: 'untube', secret: true }
const open = async (is: object = FILLED, answers: Record<string, Answer> = {}, hash = '#admin/sign-in') => {
  let now = is; localStorage.setItem('untube_me', JSON.stringify(ROBIN))
  const s = await openApp([video('x')], hash, { settings: DEFAULTS as Partial<Settings>, answers: { ...ANSWERS, 'GET /api/me': () => ROBIN, 'GET /api/admin/settings': () => DEFAULTS, [`GET ${PATH}`]: () => now, [`PUT ${PATH}`]: c => now = { ...now, ...c.body as object, ...('secret' in (c.body as object) && { secret: true }) }, ...answers } })
  await settle(); return { ...s, saved: () => s.sent('PUT', PATH).map(c => c.body) }
}
const headings = () => within(document.querySelector<HTMLElement>('.two-main')!).getAllByRole('heading', { level: 2 }).map(h => h.textContent), field = (name: string) => screen.getByLabelText<HTMLInputElement>(name)
const type = async (name: string, text: string) => { await userEvent.clear(field(name)); await userEvent.type(field(name), text + '{Enter}') }, press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const list = (name: string) => screen.getByRole('combobox', { name })
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

describe('Admin, Sign-in', () => {
  it('stands between downloads and the system', async () => {
    await open(); expect(within(screen.getByRole('navigation', { name: 'Admin' })).getAllByRole('link').map(a => a.textContent)).toEqual(['People', 'Requests', 'Storage', 'Cinema', 'Downloads', 'Sign-in', 'System'])
    await waitFor(() => expect(headings()).toHaveLength(7)); expect(headings()).toEqual(['Ways to sign in', 'When nobody uses it', 'Login screen', 'Copy this into authentik', 'authentik', 'Who becomes what', 'New people']); screen.getByText('Kids profiles stay out of this')
    expect(within(screen.getByRole('navigation', { name: 'On this page' })).getAllByRole('link').map(a => a.textContent)).toEqual(headings())
  })
  it('is there without authentik, with the look of the login screen', async () => {
    const s = await open(EMPTY, { 'GET /api/admin/settings': () => DEFAULTS, 'PUT /api/admin/settings': c => ({ ...DEFAULTS, ...c.body as object }) }); await waitFor(() => expect(headings()).toContain('Login screen')); expect(inRow('outside_on').getByRole('switch')).not.toBeChecked()
    await userEvent.click(inRow('door_skin').getByRole('radio', { name: 'Glass' })); await waitFor(() => expect(s.sent('PUT', '/api/admin/settings').map(c => c.body)).toEqual([{ door_skin: 'glass', door_accent: 'violet' }]))
  })
  it('keeps that look when what is known of authentik does not come', async () => {
    await open(EMPTY, { [`GET ${PATH}`]: () => refuse(500, { error: 'Broken' }), 'GET /api/admin/settings': () => DEFAULTS }); await waitFor(() => expect(headings()).toContain('Login screen')); expect(inRow('door_skin').getByRole('radio', { name: 'Per device' })).toBeChecked(); expect(headings()).not.toContain('authentik')
  })
  describe('when nobody uses it', () => {
    const times = (now = { who: 30, password: 15 }): Record<string, Answer> => ({ 'GET /api/admin/idle': () => now, 'PUT /api/admin/idle': c => now = { ...now, ...c.body as object } }), said = (s: Awaited<ReturnType<typeof open>>) => s.sent('PUT', '/api/admin/idle').map(c => c.body)
    it('after how long the device asks who is watching', async () => {
      const s = await open(FILLED, times()), box = () => inRow('idle_who').getByRole('combobox'); expect(box()).toHaveTextContent('30 minutes'); await choose(box(), '4 hours'); await waitFor(() => expect(box()).toHaveTextContent('4 hours')); expect(said(s)).toEqual([{ who: 240 }])
      await choose(box(), 'Never'); await waitFor(() => expect(said(s)).toHaveLength(2)); expect(said(s)[1]).toEqual({ who: 0 })
    })
    it('after how long an admin is asked for the password again', async () => {
      const s = await open(FILLED, times()), box = () => inRow('idle_password').getByRole('combobox'); inRow('idle_password').getByText(/A PIN is not enough/); await choose(box(), '1 hour'); await waitFor(() => expect(box()).toHaveTextContent('1 hour')); expect(said(s)).toEqual([{ password: 60 }]); expect(screen.queryByRole('dialog')).toBeNull()
    })
    it('never asking is asked about first', async () => {
      const s = await open(FILLED, times()), box = () => inRow('idle_password').getByRole('combobox'); await choose(box(), 'Never'); await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' })); expect(said(s)).toEqual([]); expect(box()).toHaveTextContent('15 minutes')
      await choose(box(), 'Never'); await userEvent.click(within(await screen.findByRole('dialog', { name: 'Never ask for the password?' })).getByRole('button', { name: 'Never ask' })); await waitFor(() => expect(box()).toHaveTextContent('Never')); expect(said(s)).toEqual([{ password: 0 }]); inRow('idle_password').getByText(/A PIN is enough/)
    })
  })
  it('is turned on once there is something to turn on', async () => {
    const s = await open(EMPTY), sw = () => inRow('outside_on').getByRole('switch', { name: 'authentik' }); expect(sw()).toBeDisabled(); inRow('outside_on').getByText('Fill in the address of authentik and the client ID below first.')
    await type('Address of authentik', FILLED.issuer); await type('Client ID', 'untube'); await waitFor(() => expect(sw()).toBeEnabled()); await userEvent.click(sw())
    await waitFor(() => expect(sw()).toBeChecked()); expect(s.saved()).toEqual([{ issuer: FILLED.issuer }, { client: 'untube' }, { on: true }])
  })
  it('says why it could not be turned on, until one tries again', async () => {
    let fine = false; const s = await open(FILLED, { [`PUT ${PATH}`]: () => fine ? { ...FILLED, on: true } : refuse(502, { error: 'It signs without a key pair.' }) }), sw = () => inRow('outside_on').getByRole('switch')
    await userEvent.click(sw()); await inRow('outside_on').findByText('It signs without a key pair.'); expect(sw()).not.toBeChecked(); expect(document.querySelector('.toast')).toBeNull()
    fine = true; await userEvent.click(sw()); await waitFor(() => expect(sw()).toBeChecked()); expect(inRow('outside_on').queryByText('It signs without a key pair.')).toBeNull(); expect(s.saved()).toHaveLength(2)
  })
  it('gives the addresses to copy, for the one it is open at', async () => {
    const write = vi.fn(() => Promise.resolve()); vi.stubGlobal('navigator', navigatorWith({ clipboard: { writeText: write } })); await open()
    expect(['Redirect URI', 'Logout URI'].map(n => field(n).value)).toEqual([location.origin + '/signed-in', location.origin + '/signed-out']); expect(field('Redirect URI').readOnly).toBe(true); expect([field('Address for signing in').value, field('Address for signing in').placeholder]).toEqual(['', location.origin])
    screen.getByText('For the address you have open now. Add one for every address you use.'); await press('Copy the redirect URI'); expect(write).toHaveBeenCalledWith(location.origin + '/signed-in'); await screen.findByRole('button', { name: 'Copied' })
    await press('Copy the logout URI'); expect(write).toHaveBeenLastCalledWith(location.origin + '/signed-out'); vi.unstubAllGlobals()
  })
  it('gives those of the one that was chosen', async () => {
    const s = await open(); await type('Address for signing in', 'https://untube.example.com'); await waitFor(() => expect(field('Redirect URI').value).toBe('https://untube.example.com/signed-in')); expect(field('Logout URI').value).toBe('https://untube.example.com/signed-out')
    expect(s.saved()).toEqual([{ address: 'https://untube.example.com' }]); expect(screen.queryByText(/For the address you have open now/)).toBeNull()
  })
  it('says when the service was heard last', async () => {
    const at = () => within(field('Logout URI').closest<HTMLElement>('.opt')!); await open(); at().getByText(/^Nothing heard from authentik yet\. /); cleanup()
    await open({ ...FILLED, heard: new Date(Date.now() - 3 * 60000).toISOString() }); at().getByText('Last heard from authentik 3 min ago')
    screen.getByText('If you fill in the Logout URI too, signing out in authentik also signs out here. The same happens when a session there runs out. Leave the Logout Method on Back-channel.')
  })
  it('keeps the secret to itself', async () => {
    const s = await open(EMPTY); expect([field('Client secret').type, field('Client secret').value, field('Client secret').placeholder, field('Client secret').autocomplete]).toEqual(['password', '', '', 'new-password'])
    await type('Client secret', 'made up'); await waitFor(() => expect(field('Client secret').placeholder).toBe('Saved. Type a new one to change it')); expect(field('Client secret').value).toBe(''); expect(s.saved()).toEqual([{ secret: 'made up' }])
    await userEvent.click(field('Client secret')); await userEvent.tab(); expect(s.saved()).toHaveLength(1)
  })
  it('says what cannot be', async () => {
    await open(EMPTY, { [`PUT ${PATH}`]: () => refuse(400, { error: 'The address starts with https://' }) }); await type('Address of authentik', 'auth.example.com'); await screen.findByText('Not saved: The address starts with https://', { selector: '.toast span' }); expect(field('Address of authentik').value).toBe('')
  })
  it('names the button', async () => { const s = await open(); within(row('outside_name')).getByText('“Continue with authentik”'); await type('Name on the button', 'Family'); await within(row('outside_name')).findByText('“Continue with Family”'); expect(s.saved()).toEqual([{ name: 'Family' }]) })
  it('chooses who becomes what', async () => {
    const s = await open(), [admins, members] = EMPTY.groups; await choose(list('untube-members becomes'), 'Admin'); await waitFor(() => expect(s.saved()).toEqual([{ groups: [admins, { ...members, role: 'admin' }] }]))
    await choose(list('Everyone else becomes'), 'Member'); await waitFor(() => expect(s.saved()[1]).toEqual({ others: 'member' })); await press('Remove untube-admins'); await waitFor(() => expect(s.saved()[2]).toEqual({ groups: [{ ...members, role: 'admin' }] }))
    screen.getByText('Looked at each time somebody signs in; the highest one counts. A group never makes a Kids profile.')
  })
  it('adds a group', async () => {
    const s = await open(); await userEvent.click(inRow('who_is_what').getByRole('button', { name: 'Add' })); const d = within(await screen.findByRole('dialog', { name: 'Add a group' })); expect(d.getByRole('button', { name: 'Add' })).toBeDisabled()
    await userEvent.type(d.getByLabelText('Name of the group'), ' family '); expect(d.getByRole('radio', { name: 'Member' })).toBeChecked(); await userEvent.click(d.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(s.saved()).toEqual([{ groups: [...EMPTY.groups, { name: 'family', role: 'member' }] }])); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
  it('saves one thing after the other', async () => {
    let let_go = () => {}; const waits = new Promise<void>(r => { let_go = r }), s = await open(FILLED, { [`PUT ${PATH}`]: async c => { if ('client' in (c.body as object)) await waits; return { ...FILLED, ...c.body as object } } })
    await userEvent.clear(field('Client ID')); await userEvent.type(field('Client ID'), 'another'); await userEvent.click(inRow('outside_on').getByRole('switch')); await press('Remove untube-admins'); expect(s.saved()).toEqual([{ client: 'another' }])
    let_go(); await waitFor(() => expect(s.saved()).toEqual([{ client: 'another' }, { on: true }, { groups: [EMPTY.groups[1]] }]))
  })
  it('makes accounts by itself, or not', async () => { const s = await open(); await userEvent.click(inRow('outside_new').getByRole('switch')); await waitFor(() => expect(s.saved()).toEqual([{ new: false }])) })
  const HOW = 'GET /api/me/outside', TRY = `POST ${PATH}/try`, tried = () => row('outside_try').querySelector('.opt-text')!.textContent
  it('tries it, also before it is on', async () => {
    let how: object = { back: false, bad: '' }; await open(FILLED, { [HOW]: () => how, [TRY]: () => ({ to: 'https://auth.example.com/' }) }); const { page } = await import('../src/data/update'), leave = page.leave = vi.fn(); expect(tried()).toBe('Try itSigns you in there and shows what comes back. Nothing changes here.')
    await press('Try'); await waitFor(() => expect(leave).toHaveBeenCalledWith('https://auth.example.com/')); how = { back: true, bad: '', as: 'robin', groups: ['untube-admins', 'family'], role: 'admin' }; document.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(tried()).toBe('Try itIt works. authentik knows you as robin, in the groups untube-admins and family. That makes an admin.')); screen.getByRole('button', { name: 'Try again' })
  })
  it.each([
    [{ as: 'noor', groups: ['untube-members'], role: 'member' }, 'It works. authentik knows you as noor, in the group untube-members. That makes a member.'], [{ as: 'tess', groups: ['friends'], role: '' }, 'It works, but this account gets no access. authentik knows you as tess, in the group friends.'],
    [{ as: 'tess', groups: [], role: '' }, 'It works, but this account gets no access. authentik knows you as tess, in no group.'], [{ as: 'tess', groups: [...'abcdefghij'], role: '' }, 'It works, but this account gets no access. authentik knows you as tess, in the groups a, b, c, d, e, f, g, h, and 2 more.'],
  ])('says what came back: %j', async (how, said) => { await open(FILLED, { [HOW]: () => ({ back: true, bad: '', ...how }) }); await waitFor(() => expect(tried()).toBe('Try it' + said)) })
  it('says why it did not go', async () => {
    await open(FILLED, { [HOW]: () => ({ back: true, bad: 'It does not accept the client ID and the client secret.' }), [TRY]: () => refuse(502, { error: 'There is no such service at this address (404).' }) }); await waitFor(() => expect(tried()).toBe('Try itIt does not accept the client ID and the client secret.'))
    await press('Try again'); await waitFor(() => expect(tried()).toBe('Try itThere is no such service at this address (404).')); cleanup(); await open(EMPTY); expect(screen.getByRole('button', { name: 'Try' })).toBeDisabled(); expect(tried()).toBe('Try itFill in the address of authentik and the client ID first.')
  })
  const words = () => inRow('passwords_on'), theirs = () => words().getByRole('switch', { name: 'Name and password' })
  it('a name and password are for everybody until the service is on', async () => { await open(); expect(theirs()).toBeChecked(); expect(theirs()).toBeDisabled(); words().getByText('For everybody who has one. You can switch it off once authentik is on.') })
  it('switches name and password off, for everybody but who does that', async () => {
    const s = await open({ ...FILLED, on: true, unconnected: ['Noor', 'Sam'] }, { [`PUT ${PATH}`]: c => ({ ...FILLED, on: true, ...c.body as object, keeper: 'Robin', unconnected: ['Noor', 'Sam'] }) }); words().getByText('For everybody who has one. Switched off, only you keep yours, for when authentik does not answer.'); await userEvent.click(theirs())
    const d = within(await screen.findByRole('dialog', { name: 'Only with authentik?' })); d.getByText('Everybody but you signs in with authentik from then on. Devices that are signed in stay so. Noor and Sam are not connected yet: their first time with authentik still takes their name and password.'); await userEvent.click(d.getByRole('button', { name: 'Cancel' })); expect(s.saved()).toEqual([]); expect(theirs()).toBeChecked()
    await userEvent.click(theirs()); await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Switch off' })); await waitFor(() => expect(theirs()).not.toBeChecked()); expect(s.saved()).toEqual([{ passwords: false }]); words().getByText('Only you still get in with them, for when authentik does not answer.')
  })
  it('and on again, without a question', async () => { const s = await open({ ...FILLED, on: true, passwords: false, keeper: 'Noor', unconnected: [] }); words().getByText('Only Noor still gets in with them, for when authentik does not answer.'); await userEvent.click(theirs()); await waitFor(() => expect(s.saved()).toEqual([{ passwords: true }])) })
  it('says what is needed first', async () => {
    await open({ ...FILLED, on: true, unconnected: [] }, { [`PUT ${PATH}`]: () => refuse(400, { error: 'Connect your own account first, under Settings, You.' }) }); await userEvent.click(theirs()); const d = within(await screen.findByRole('dialog')); d.getByText('Everybody but you signs in with authentik from then on. Devices that are signed in stay so.'); await userEvent.click(d.getByRole('button', { name: 'Switch off' })); await words().findByText('Connect your own account first, under Settings, You.'); expect(theirs()).toBeChecked()
  })
  it('is found, and not by a member', async () => {
    const { search } = await import('../src/pages/settings/catalog'), find = (q: string, admin: boolean) => search(q, { several: true, admin }, []).map(h => `${h.where}: ${h.title}`)
    expect(find('authentik', true)).toContain('Admin, Sign-in: Client secret'); expect(find('oidc', true)).toContain('Admin, Sign-in: Ways to sign in'); expect(find('authentik', false)).toEqual(['You: authentik'])
  })
})
