/** A channel somebody only has for a child stays out of their own feed. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Download } from '../src/data/types'
import { openFinn } from './finn'
import { video, type Answer } from './library'
import { channel, openApp } from './open'
import { openSettings } from './settingsServer'

const CHANNEL = { id: 'b', name: 'Tide Pool', url: '', thumbnail: '', enabled: true }
const save: Record<string, Answer> = { 'PUT /api/channels/b': ({ body }) => ({ ...CHANNEL, ...(body as object) }) }
const toAdd = async () => { const { adding } = await import('../src/add/AddButton'); act(() => { adding.value = 'channel' }) }
const open = (hash: string, more: Record<string, Answer> = {}) => openApp([video('a'), video('b', { channel_id: 'b' })], hash, { answers: { ...save, ...more } })
const out = async (s: Awaited<ReturnType<typeof open>>, in_feed = false) => { await act(async () => { s.lib.channels.value = s.lib.channels.value.map(c => c.id === 'b' ? { ...c, in_feed } : c) }) }

describe('a channel out of the feed', () => {
  it('is one button on its page, which says so, and brings it back', async () => {
    const s = await open('#feed/b'); await userEvent.click(await screen.findByRole('button', { name: 'Hide from my feed' })); await waitFor(() => expect(s.sent('PUT', '/api/channels/b').map(c => c.body)).toEqual([{ in_feed: false }]))
    expect(screen.getByText('1 video, not in your feed')).toBeInTheDocument(); expect(await screen.findByText(/stays out of your feed/)).toBeInTheDocument(); await userEvent.click(screen.getByRole('button', { name: 'Show in my feed' })); await waitFor(() => expect(s.sent('PUT', '/api/channels/b')).toHaveLength(2)); expect(screen.getByText('1 video')).toBeInTheDocument()
  })
  it('the feed itself has no such button', async () => { await open('#feed'); await screen.findByRole('heading', { name: 'Feed' }); expect(screen.queryByRole('button', { name: 'Hide from my feed' })).toBeNull() })
  it('what is on its way for it is not in the feed either, only on its page', async () => {
    const s = await open('#feed'); await out(s); await act(async () => { s.lib.downloads.value = [{ id: 'd1', title: 'Coming for a child', channel_id: 'b', status: 'downloading', progress: 5 } as Download] }); expect(screen.queryByText('Coming for a child')).toBeNull()
    act(() => { location.hash = '#feed/b' }); expect(await screen.findByText('Coming for a child')).toBeInTheDocument()
  })
  it('is a row with its settings, and in its menu', async () => {
    const s = await openSettings('channels', {}, save); await act(async () => { s.lib.channels.value = [channel('a', 'Slow Rails'), channel('b', 'Tide Pool', { in_feed: false })] }); const row = () => document.querySelector<HTMLElement>('[data-at=b]')!; expect(row()).toHaveTextContent('Not in your feed')
    await userEvent.click(within(row()).getByRole('button', { name: /^Options for/ })); await userEvent.click(await screen.findByRole('menuitem', { name: 'Show in my feed' })); await waitFor(() => expect(s.sent('PUT', '/api/channels/b').map(c => c.body)).toEqual([{ in_feed: true }]))
    await userEvent.click(row().querySelector('.chan-head')!); const flip = await within(row()).findByRole('switch', { name: 'In my feed' }); expect(flip).toBeChecked(); await userEvent.click(flip); await waitFor(() => expect(s.sent('PUT', '/api/channels/b')).toHaveLength(2))
  })
  it('can be chosen while adding one, by who looks after a child', async () => {
    const add = { 'POST /api/channels': () => ({ ...CHANNEL, id: 'n', name: 'Tide Pool' }) }, s = await openFinn({ answers: add }); await toAdd(); await userEvent.type(await screen.findByLabelText('Link to the channel'), 'https://www.youtube.com/@tidepool')
    const flip = screen.getByRole('switch', { name: 'In my feed' }); expect(flip).toBeChecked(); await userEvent.click(flip); await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add' })); await waitFor(() => expect(s.sent('POST', '/api/channels').map(c => c.body)).toEqual([expect.objectContaining({ in_feed: false })]))
  })
  it('and nobody else is asked', async () => { await open('#feed'); await toAdd(); await screen.findByLabelText('Link to the channel'); expect(screen.queryByRole('switch')).toBeNull() })
})
