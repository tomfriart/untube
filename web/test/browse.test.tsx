import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Download } from '../src/data/types'
import { video, type Answer } from './library'
import { openApp } from './open'

const stub = (id: string, status = 'available') => ({ id, title: `Film ${id}`, duration: 65, thumbnail: `https://i.ytimg.com/vi/${id}/x.jpg`, status })
const LIST = [stub('v1'), stub('v2', 'downloaded'), stub('v3', 'deleted'), stub('v4', 'downloading'), stub('v5')]
const open = (browse: Answer = () => LIST, answers: Record<string, Answer> = {}) => openApp([video('x')], '#browse/a', { answers: { 'GET /api/channels/a/browse': browse, ...answers } })
const box = (name: RegExp) => screen.getByRole('checkbox', { name })
const button = (name: string | RegExp) => screen.getByRole('button', { name })

describe('browsing a channel', () => {
  it('shows what is on YouTube and what is already here', async () => {
    const s = await open(); await screen.findByText('Film v1'); expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Slow Rails'); expect(s.sent('GET', '/api/channels/a/browse').map(c => c.query)).toEqual([{ max: '100' }])
    expect(screen.getAllByRole('checkbox')).toHaveLength(3); expect(screen.getByText('Downloaded')).toBeInTheDocument(); expect(screen.getByText('Deleted')).toBeInTheDocument(); expect(screen.getByText('Downloading')).toBeInTheDocument(); expect(screen.getByText('1 downloaded, 2 available')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Downloaded videos' })).toHaveAttribute('href', '#feed/a'); expect(document.querySelector('.picklist img')).toHaveAttribute('src', expect.stringMatching(/^\/api\/thumb\?/))
  })
  it('downloads what is ticked, five at a time', async () => {
    const s = await open(() => Array.from({ length: 12 }, (_, i) => stub(`n${i}`)), { 'POST /api/videos/download': ({ body }) => ({ ok: true, queued: (body as { video_ids: string[] }).video_ids.length }) }); await screen.findByText('Film n0'); await userEvent.click(button('Select all')); await userEvent.click(box(/Film n3/)); await userEvent.click(button('Download 11 videos'))
    expect(await screen.findByText('11 videos are waiting to be downloaded')).toBeInTheDocument(); const asked = s.sent('POST', '/api/videos/download').map(c => c.body as { video_ids: string[]; channel_id: string }); expect(asked.map(a => a.video_ids.length)).toEqual([5, 5, 1]); expect(asked.flatMap(a => a.video_ids)).not.toContain('n3'); expect(asked[0]!.channel_id).toBe('a')
    expect(screen.getAllByText('Waiting')).toHaveLength(11); expect(screen.getAllByRole('checkbox')).toHaveLength(1); expect(screen.queryByRole('button', { name: /^Download/ })).toBeNull()
  })
  it('"all" leaves out what was deleted, which can still be chosen', async () => { await open(); await screen.findByText('Film v1'); await userEvent.click(button('Select all')); expect(box(/Film v3/)).not.toBeChecked(); expect(button('Download 2 videos')).toBeEnabled(); await userEvent.click(box(/Film v3/)); expect(button('Download 3 videos')).toBeEnabled(); await userEvent.click(button('Select none')); expect(screen.queryByRole('button', { name: /^Download \d/ })).toBeNull() })
  it('stops when one group is refused, and keeps the rest ticked', async () => {
    let n = 0; await open(() => Array.from({ length: 8 }, (_, i) => stub(`n${i}`)), { 'POST /api/videos/download': () => ++n > 1 ? new Error('Disk full') : { ok: true, queued: 5 } }); await screen.findByText('Film n0'); await userEvent.click(button('Select all')); await userEvent.click(button('Download 8 videos'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not all were added: Disk full'); expect(button('Download 3 videos')).toBeEnabled(); expect(screen.getAllByText('Waiting')).toHaveLength(5)
  })
  it('says how many were left out by the settings', async () => { await open(undefined, { 'POST /api/videos/download': () => ({ ok: true, queued: 1 }) }); await screen.findByText('Film v1'); await userEvent.click(button('Select all')); await userEvent.click(button('Download 2 videos')); expect(await screen.findByText('1 video is waiting to be downloaded, 1 was skipped before')).toBeInTheDocument() })
  it('looks further back when there may be more', async () => {
    const s = await open(({ query }) => Array.from({ length: Number(query.max) }, (_, i) => stub(`n${i}`))); await screen.findByText('Film n0'); await userEvent.click(box(/Film n5\b/)); await userEvent.click(button('Look further back')); await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(200)); expect(s.sent('GET', '/api/channels/a/browse').at(-1)!.query).toEqual({ max: '200' }); expect(box(/Film n5\b/)).toBeChecked(); expect(screen.queryByRole('button', { name: 'Look further back' })).toBeNull()
  }, 15000)
  it('asks YouTube once, not again and again, when nothing comes', async () => {
    let down = true; const s = await open(() => { if (down) return new Error('Channel not found'); return LIST }); expect(await screen.findByText('The videos of this channel could not be loaded')).toBeInTheDocument(); await new Promise(r => setTimeout(r, 60)); expect(s.sent('GET', '/api/channels/a/browse')).toHaveLength(1); down = false; await userEvent.click(button('Try again')); expect(await screen.findByText('Film v1')).toBeInTheDocument()
  })
  it('an empty answer can be tried again', async () => { let list: object[] = []; await open(() => list); expect(await screen.findByText('No videos found')).toBeInTheDocument(); list = LIST; await userEvent.click(button('Try again')); expect(await screen.findByText('Film v1')).toBeInTheDocument() })
  it('follows a download that starts now', async () => { const s = await open(); await screen.findByText('Film v1'); await act(async () => { s.lib.downloads.value = [{ id: 'v1' } as Download] }); expect(screen.getAllByText('Downloading')).toHaveLength(2) })
  it('a late answer after leaving lands nowhere', async () => {
    let answer = (_: unknown) => {}; await openApp([video('x')], '#later', { answers: { 'GET /api/channels/a/browse': () => new Promise(ok => { answer = ok }) } }); act(() => { location.hash = '#browse/a' }); await screen.findByText(/Asking YouTube/); act(() => { location.hash = '#library' }); await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Library')); await act(async () => { answer(LIST); await new Promise(r => setTimeout(r, 30)) }); expect(screen.queryByText('Film v1')).toBeNull(); expect(screen.queryByRole('alert')).toBeNull()
  })
  it('goes on adding after leaving, and says when it is done', async () => {
    const next: (() => void)[] = []; const s = await open(() => Array.from({ length: 7 }, (_, i) => stub(`n${i}`)), { 'POST /api/videos/download': ({ body }) => new Promise(ok => next.push(() => ok({ ok: true, queued: (body as { video_ids: string[] }).video_ids.length }))) }); await screen.findByText('Film n0'); await userEvent.click(button('Select all')); await userEvent.click(button('Download 7 videos')); await waitFor(() => expect(next).toHaveLength(1)); expect(button('Adding 5 of 7')).toBeDisabled()
    act(() => { location.hash = '#library' }); next[0]!(); await waitFor(() => expect(next).toHaveLength(2)); next[1]!(); expect(await screen.findByText('7 videos are waiting to be downloaded')).toBeInTheDocument(); expect(s.sent('POST', '/api/videos/download')).toHaveLength(2)
  })
  it('a channel that is gone says so', async () => { const s = await openApp([video('x')], '#browse/zzz', {}); expect(await screen.findByText('This channel is not here')).toBeInTheDocument(); expect(s.sent('GET', '/api/channels/zzz/browse')).toEqual([]) })
})
it('is reached from the channel', async () => { await openApp([video('x')], '#feed/a', { answers: { 'GET /api/channels/a/browse': () => LIST } }); await userEvent.click(within(screen.getByRole('main')).getByRole('link', { name: 'Browse' })); expect(await screen.findByText('Film v1')).toBeInTheDocument() })
