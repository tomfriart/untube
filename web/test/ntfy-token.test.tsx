/** The access token of an ntfy server with a lock. */
import { act, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { refuse, type Answer } from './library'
import { inRow, openSettings, press, row } from './settingsServer'

const PATH = '/api/admin/ntfy', HOME = 'https://push.example', NEW = `tk_${'madeup'.repeat(4)}token`, NONE = { server: HOME, at: '', set: false }, KEPT = { server: HOME, at: HOME, set: true }
let now: object
async function open(first: object = NONE, answers: Record<string, Answer> = {}, settings: object = {}) {
  now = first
  return openSettings('downloads', { ntfy_url: `${HOME}/robin`, ...settings }, { [`GET ${PATH}`]: () => now, [`PUT ${PATH}`]: c => (now = (c.body as { token: string }).token ? KEPT : NONE), ...answers })
}
const field = () => inRow('ntfy_token').getByLabelText('Access token for ntfy')
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

describe('the access token for ntfy', () => {
  it('is filled in below the address, and never shown again', async () => {
    const s = await open(); await waitFor(field); expect(row('ntfy_url').nextElementSibling).toBe(row('ntfy_token')); expect(row('ntfy_token')).toHaveTextContent('Only when the server asks for one.'); expect(field()).toHaveAttribute('type', 'password'); expect(inRow('ntfy_token').queryByRole('button')).toBeNull()
    await userEvent.type(field(), `${NEW}{Enter}`); await waitFor(() => expect(field()).toHaveAttribute('placeholder', 'Saved. Type a new one to change it')); expect(s.sent('PUT', PATH).map(c => c.body)).toEqual([{ token: NEW }]); expect(field()).toHaveValue(''); expect(document.body.innerHTML).not.toContain(NEW)
  })
  it('is removed', async () => { const s = await open(KEPT); await waitFor(field); await press('Remove', 'ntfy_token'); await waitFor(() => expect(inRow('ntfy_token').queryByRole('button')).toBeNull()); expect(s.sent('PUT', PATH).map(c => c.body)).toEqual([{ token: '' }]) })
  it('says why it is not kept', async () => { await open(NONE, { [`PUT ${PATH}`]: () => refuse(400, { error: 'An access token of ntfy begins with tk_.' }) }); await waitFor(field); await userEvent.type(field(), 'a password{Enter}'); expect(await inRow('ntfy_token').findByText('An access token of ntfy begins with tk_.')).toBeInTheDocument() })
  it('does not move along to another server', async () => {
    const s = await open(KEPT); await waitFor(field); expect(row('ntfy_token')).not.toHaveTextContent('other'); now = { ...KEPT, server: 'https://other.example' }; await act(async () => { s.lib.settings.value = { ...s.lib.settings.value, ntfy_url: 'https://other.example/robin' } })
    await waitFor(() => expect(row('ntfy_token')).toHaveTextContent('This token is for https://push.example. UnTube does not send it to https://other.example: fill in the one for that server.'))
  })
  it('says nothing about another server while there is none', async () => { await open({ ...KEPT, server: '' }, {}, { ntfy_url: '' }); await waitFor(field); expect(row('ntfy_token')).not.toHaveTextContent('This token is for') })
  it('is not asked for while the addresses are hidden', async () => { const s = await open(NONE, {}, { secrets_hidden: true }); expect(row('ntfy_token')).toHaveTextContent('hidden until you enter the API key'); expect(inRow('ntfy_token').queryByLabelText('Access token for ntfy')).toBeNull(); expect(s.sent('GET', PATH)).toEqual([]) })
})

it('the phone needs a login as well then', async () => {
  const NOOR = { id: 2, name: 'Noor', role: 'member', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '2026-11-03T10:00:00+00:00', shared: false, others: [] }; localStorage.setItem('untube_me', JSON.stringify(NOOR)); let login = true
  const phone = () => ({ on: true, own: false, topic: 'untube-abc', server: HOME, address: `${HOME}/untube-abc`, login }), start = () => openSettings('you', {}, { 'GET /api/me': () => NOOR, 'GET /api/me/devices': () => [], 'GET /api/me/messages': phone }), hint = 'This server asks for a login: add your own for it in the settings of the ntfy app.'
  await start(); await waitFor(() => expect(row('topic')).toHaveTextContent(hint)); login = false; const { cleanup } = await import('@testing-library/preact'); cleanup(); await start(); await waitFor(() => row('topic')); await waitFor(() => expect(row('topic')).not.toHaveTextContent(hint)); expect(screen.getByText('untube-abc')).toBeInTheDocument()
})
