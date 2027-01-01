/** Settings, You: messages on one's own phone. */
import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { refuse, type Answer } from './library'
import { inRow, openSettings, press, row } from './settingsServer'
import { navigatorWith } from './setup'

const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '2026-11-03T10:00:00+00:00', shared: false, others: [] as object[] }, NOOR = { ...ROBIN, id: 2, name: 'Noor', role: 'member' }
const NTFY = 'https://ntfy.sh', OFF = { on: false, own: false, topic: '', server: NTFY, address: '' }, topic = (name: string, server = NTFY) => ({ on: true, own: false, topic: name, server, address: `${server}/${name}` })
let now: object
/** Gives another topic each time, as the server does. */
async function open(who: object, first: object = OFF, answers: Record<string, Answer> = {}, settings: object = {}) {
  localStorage.setItem('untube_me', JSON.stringify(who)); now = first; let given = 0
  const s = await openSettings('you', settings, { 'GET /api/me': () => who, 'GET /api/me/devices': () => [], 'GET /api/me/messages': () => now, 'PUT /api/me/messages': c => (now = (c.body as { on: boolean }).on ? topic(`topic${++given}`) : OFF), 'POST /api/me/messages': () => ({ ok: true }), ...answers })
  await waitFor(() => expect(within(row('my_phone')).queryByRole('switch') ?? row('my_phone').querySelector('.opt-acts')).not.toBeNull()); return s
}
const toggle = () => inRow('my_phone').getByRole('switch', { name: 'On my phone' }), toast = (text: string | RegExp) => screen.findByText(text, { selector: '.toast span' })
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

describe('messages on my phone', () => {
  it('stand between the devices and the data, off at first', async () => {
    await open(NOOR); expect(within(screen.getByRole('main')).getAllByRole('heading', { level: 2 }).map(h => h.textContent)).toEqual(['Signing in', 'Your space', 'Your devices', 'Messages', 'Privacy', 'Your data'])
    expect(toggle()).not.toBeChecked(); expect(row('my_phone')).toHaveTextContent('New videos of the channels where you turn that on.'); expect(row('my_phone')).not.toHaveTextContent('uestions'); expect(document.querySelector('[data-at=topic]')).toBeNull()
  })
  it('on shows the topic, with all that is needed to follow it', async () => {
    const s = await open(NOOR), wrote = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve()); vi.stubGlobal('navigator', navigatorWith({ clipboard: { writeText: wrote } }))
    await userEvent.click(toggle()); await waitFor(() => row('topic')); expect(s.sent('PUT', '/api/me/messages').map(c => c.body)).toEqual([{ on: true }]); expect(toggle()).toBeChecked()
    expect(inRow('topic').getByText('topic1')).toBeInTheDocument(); expect(row('topic')).toHaveTextContent('Install the app ntfy and add this topic there.'); expect(row('topic')).not.toHaveTextContent('ntfy.sh')
    await press('Copy', 'topic'); expect(await inRow('topic').findByRole('button', { name: 'Copied' })).toBeInTheDocument(); expect(wrote).toHaveBeenCalledWith('topic1')
    const link = inRow('topic').getByRole('link', { name: 'Open in ntfy' }); expect(link).toHaveAttribute('href', 'https://ntfy.sh/topic1'); expect(link).toHaveAttribute('target', '_blank'); expect(link).toHaveAttribute('rel', 'noreferrer noopener')
    await press('Try it', 'topic'); await toast('Sent. It should be on your phone now.'); expect(s.sent('POST', '/api/me/messages')).toHaveLength(1); vi.unstubAllGlobals()
  })
  it('names the server when it is another one', async () => { await open(NOOR, topic('abc', 'https://push.example')); expect(row('topic')).toHaveTextContent('Install the app ntfy and add this topic there, with the server https://push.example.') })
  it('off forgets it, and on again gives another', async () => {
    await open(NOOR); await userEvent.click(toggle()); await waitFor(() => row('topic')); await userEvent.click(toggle()); await waitFor(() => expect(document.querySelector('[data-at=topic]')).toBeNull()); expect(toggle()).not.toBeChecked()
    await userEvent.click(toggle()); expect(await inRow('my_phone') && await screen.findByText('topic2')).toBeInTheDocument()
  })
  it('says what went wrong', async () => {
    await open(NOOR, topic('abc'), { 'POST /api/me/messages': () => refuse(502, { error: 'HTTP Error 404: Not Found' }), 'PUT /api/me/messages': () => refuse(500, { error: 'No' }) })
    await press('Try it', 'topic'); await toast('Not sent: HTTP Error 404: Not Found'); await userEvent.click(toggle()); await toast('Not saved: No'); expect(toggle()).toBeChecked()
  })
  it('says that this browser does not copy', async () => {
    vi.stubGlobal('navigator', navigatorWith({ clipboard: undefined })); await open(NOOR, topic('abc')); document.execCommand = () => false
    await press('Copy', 'topic'); expect(await inRow('topic').findByRole('alert')).toHaveTextContent('This browser does not let UnTube copy. Select the topic above.'); vi.unstubAllGlobals()
  })
  it('says so when the last one did not arrive, until one does', async () => {
    const at = new Date().toISOString(); await open(NOOR, { ...topic('topic1'), missed: { to: 'phone', at, why: 'The ntfy server does not answer.' } }); expect(row('my_phone')).toHaveTextContent(/The last message did not arrive \(today at [\d:]+\): The ntfy server does not answer\./)
  })
  it('needs a server', async () => { await open(NOOR, { ...OFF, server: '' }); expect(toggle()).toBeDisabled(); expect(row('my_phone')).toHaveTextContent('An admin has to choose a server for messages first.') })
  it('a member has no address of their own', async () => { await open(NOOR); expect(document.querySelector('[data-at=ntfy_url]')).toBeNull() })
})

describe('for an admin', () => {
  it('also questions and the server', async () => { await open(ROBIN); expect(row('my_phone')).toHaveTextContent('New videos of the channels where you turn that on, questions, and what goes wrong on the server.') })
  it('an address of their own goes before the topic', async () => {
    const own = { on: true, own: true, topic: '', server: NTFY, address: 'https://push.example/robin' }, s = await open(ROBIN, OFF, { 'PUT /api/settings': c => { now = (c.body as { ntfy_url: string }).ntfy_url ? own : OFF; return c.body } })
    await userEvent.type(inRow('ntfy_url').getByRole('textbox', { name: 'My own ntfy address' }), 'https://push.example/robin{Enter}'); await waitFor(() => expect(row('my_phone')).toHaveTextContent('Through your own address below.'))
    expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ ntfy_url: 'https://push.example/robin' }]); expect(inRow('my_phone').queryByRole('switch')).toBeNull(); expect(document.querySelector('[data-at=topic]')).toBeNull()
    await press('Try it', 'my_phone'); await toast('Sent. It should be on your phone now.')
    await userEvent.clear(inRow('ntfy_url').getByRole('textbox')); await userEvent.keyboard('{Enter}'); await waitFor(() => expect(toggle()).not.toBeChecked())
  })
})
