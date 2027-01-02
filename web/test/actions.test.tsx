import { render, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as act from '../src/data/actions'
import { laterCount, playlists, rejectedCount, settings } from '../src/data/library'
import { forgetLists, listFor, type VideoList } from '../src/data/list'
import type { Channel, Playlist, Video } from '../src/data/types'
import { me, type Me } from '../src/data/me'
import { cancelKey, needsKey } from '../src/lib/api'
import { Confirms } from '../src/ui/Confirm'
import { clearToasts, Toasts } from '../src/ui/Toast'
import { PlaylistDialog } from '../src/video/PlaylistDialog'
import { server, video } from './library'

let lists: Record<string, VideoList>
const got = (name: string) => lists[name]!.videos.value.map(v => v.id)
const first = (name = 'feed') => lists[name]!.videos.value[0]!
async function start(videos: Video[], answers = {}) {
  const s = server(videos, answers)
  lists = { feed: listFor({}), later: listFor({ list: 'later' }), unwatched: listFor({ filter: 'Unwatched' }), cont: listFor({ list: 'continue' }), rejected: listFor({ list: 'rejected' }), noghosts: listFor({ ghosts: false }) }
  await Promise.all(Object.values(lists).map(l => l.reload()))
  render(<><Confirms /><PlaylistDialog /><Toasts /></>)
  s.calls.length = 0
  return s
}
const answer = async (button: string) => userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: button }))
const NOOR: Me = { id: 2, name: 'Noor', role: 'member', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [] }
beforeEach(() => { forgetLists(); clearToasts(); me.value = null; laterCount.value = 3; rejectedCount.value = 1; settings.value = {}; playlists.value = [{ id: 'p1', name: 'Trains' }, { id: 'p2', name: 'Boats' }] as Playlist[] })
const refuse = () => new Error('Disk is read-only')

describe('actions on a video', () => {
  it('marks as watched everywhere at once, and out of lists it no longer belongs to', async () => {
    const s = await start([video('a', { time: 60, fresh: true }), video('b')])
    const done = act.setWatched(first(), true)
    expect(first()).toMatchObject({ watched: true, time: 600, fresh: false }); expect(got('unwatched')).toEqual(['b']); expect(got('cont')).toEqual([])
    expect(await done).toBe(true); expect(s.sent('PUT', '/api/progress/a')[0]!.body).toEqual({ time: 600 })
    await act.setWatched(first(), false); expect(first()).toMatchObject({ watched: false, time: 0 }); expect(s.sent('PUT', '/api/progress/a')[1]!.body).toEqual({ time: 0 })
  })
  it('says so when the server refuses, and shows the truth again', async () => {
    await start([video('a')], { 'PUT /api/progress/a': refuse })
    const stop = lists.feed!.follow()
    expect(await act.setWatched(first(), true)).toBe(false)
    expect(screen.getByRole('alert')).toHaveTextContent('Not marked as watched: Disk is read-only')
    await waitFor(() => expect(first().watched).toBe(false)); stop()
  })
  it('adds to Watch Later and can be undone from the message', async () => {
    const s = await start([video('a')])
    await act.setLater(first(), true)
    expect(first().later).toBe(true); expect(laterCount.value).toBe(4); expect(s.sent('POST', '/api/watch-later')[0]!.body).toEqual({ video_id: 'a', bucket: 'today' })
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(s.sent('DELETE', '/api/watch-later/a')).toHaveLength(1)); expect(first().later).toBe(false); expect(laterCount.value).toBe(3)
  })
  it('asks before rejecting, and keeps the video where it is not a feed', async () => {
    const s = await start([video('a', { later: true }), video('b')])
    const no = act.reject(first()); await answer('Cancel'); expect(await no).toBe(false); expect(s.calls).toHaveLength(0)
    const yes = act.reject(first()); expect(await screen.findByRole('dialog', { name: 'Reject video?' })).toHaveTextContent('Title of a'); await answer('Reject'); expect(await yes).toBe(true)
    expect(got('feed')).toEqual(['b']); expect(got('later')).toEqual(['a']); expect(rejectedCount.value).toBe(2); expect(s.sent('POST', '/api/videos/a/archive')).toHaveLength(1)
  })
  it('takes Escape as no', async () => {
    const s = await start([video('a')]), asked = act.remove(first())
    ;(await screen.findByRole('dialog')).dispatchEvent(new Event('cancel', { cancelable: true })); expect(await asked).toBe(false); expect(s.calls).toHaveLength(0)
  })
  it('restores a rejected video', async () => {
    const s = await start([video('rejected1')]); expect(await act.restore(first('rejected'))).toBe(true)
    expect(got('rejected')).toEqual([]); expect(rejectedCount.value).toBe(0); expect(s.sent('POST', '/api/videos/rejected1/restore')).toHaveLength(1)
  })
  it('deletes only after the server did, and leaves a deleted card', async () => {
    const s = await start([video('a', { time: 60 }), video('b')])
    const asked = act.remove(first()); await answer('Delete'); expect(await asked).toBe(true)
    expect(first()).toMatchObject({ id: 'a', ghost: true, time: 0 }); expect(got('noghosts')).toEqual(['b']); expect(got('cont')).toEqual([]); expect(s.sent('DELETE', '/api/videos/a')).toHaveLength(1)
    expect(screen.getByRole('status')).toHaveTextContent('Video deleted')
  })
  it('changes nothing when deleting fails', async () => {
    await start([video('a')], { 'DELETE /api/videos/a': refuse })
    const asked = act.remove(first()); await answer('Delete'); expect(await asked).toBe(false); expect(first().ghost).toBe(false); expect(screen.getByRole('alert')).toHaveTextContent('Could not delete the video: Disk is read-only')
  })
  it.each([
    [{ others: true, days: 7 }, 'Someone else still has this video, so the file stays. You can take it back at any time, without a download.', true],
    [{ others: false, days: 7 }, 'Nobody else has this video. Its file goes to the bin and is deleted after 7 days. Until then you can take it back without a download.', true],
    [{ others: false, days: 1 }, 'Nobody else has this video. Its file goes to the bin and is deleted after 1 day. Until then you can take it back without a download.', true],
    [{ others: false, days: 0 }, 'The video file is deleted from disk.', false],
  ])('once people sign in it says what happens to the file: %o', async (kept, text, there) => {
    me.value = NOOR; const s = await start([video('a'), video('b')], { 'GET /api/videos/a/kept': () => kept }), asked = act.remove(first())
    const d = await screen.findByRole('dialog', { name: 'Remove from your videos?' }); expect([...d.querySelectorAll('p')].map(p => p.textContent)).toEqual(['Title of a', text])
    await answer('Remove'); expect(await asked).toBe(true); expect(s.sent('DELETE', '/api/videos/a')).toHaveLength(1); expect(first()).toMatchObject({ id: 'a', ghost: true, there }); expect(screen.getByRole('status')).toHaveTextContent('Video removed')
  })
  it('alone it asks the server nothing first', async () => { const s = await start([video('a')]), asked = act.remove(first()); await answer('Cancel'); await asked; expect(s.calls).toHaveLength(0) })
  it('does not ask blindly when it cannot be known what happens to the file', async () => {
    me.value = NOOR; const s = await start([video('a')], { 'GET /api/videos/a/kept': refuse }); expect(await act.remove(first())).toBe(false)
    expect(screen.queryByRole('dialog')).toBeNull(); expect(screen.getByRole('alert')).toHaveTextContent('Could not remove the video: Disk is read-only'); expect(s.sent('DELETE', '/api/videos/a')).toHaveLength(0)
  })
  it('takes back what is still there, at once', async () => {
    me.value = NOOR; await start([video('a', { ghost: true, there: true }), video('b')], { 'POST /api/videos/a/restore': () => ({ ok: true, there: true }) })
    expect(await act.redownload(first())).toBe(true); expect(first()).toMatchObject({ id: 'a', ghost: false, there: false }); expect(screen.getByRole('status')).toHaveTextContent('Back in your videos')
  })
  it('removes a deleted video for good', async () => {
    const s = await start([video('a', { ghost: true })]), asked = act.forget(first()); await answer('Remove'); expect(await asked).toBe(true)
    expect(got('feed')).toEqual([]); expect(s.sent('POST', '/api/videos/a/remove')).toHaveLength(1)
  })
  it.each([[{ ok: true }, 'Download started'], [{ already_queued: true }, 'Already downloading'], [{ already_downloaded: true }, 'This video is already in your library']])('downloads again: %o', async (reply, text) => {
    await start([video('a', { ghost: true })], { 'POST /api/videos/a/restore': () => reply }); await act.redownload(first()); expect(screen.getByRole('status')).toHaveTextContent(text)
  })
  it('explains why a video of a removed channel cannot come back', async () => {
    await start([video('a', { ghost: true })], { 'POST /api/videos/a/restore': () => new Error('Channel not found') }); await act.redownload(first()); expect(screen.getByRole('alert')).toHaveTextContent('Its channel was removed')
  })
  it('takes the New badge off opened videos, but not in incognito', async () => {
    const s = await start([video('a', { fresh: true })]); settings.value = { incognito: true }; act.markSeen(first()); expect(first().fresh).toBe(true); expect(s.calls).toHaveLength(0)
    settings.value = {}; act.markSeen(first()); expect(first().fresh).toBe(false); await waitFor(() => expect(s.sent('POST', '/api/seen')[0]!.body).toEqual({ video_id: 'a' }))
  })
  it('asks for the key once for saves nobody asked for', async () => {
    await start([video('a', { fresh: true })]); const plain = globalThis.fetch
    globalThis.fetch = vi.fn(async (u: string, i?: RequestInit) => i?.method === 'POST' ? new Response('{}', { status: 401 }) : plain(u, i)) as typeof fetch
    act.markSeen(first()); await waitFor(() => expect(needsKey.value).toBe('missing')); cancelKey()
    await waitFor(() => expect(needsKey.value).toBe(null)); await new Promise(r => setTimeout(r, 5)); act.markSeen(first()); await new Promise(r => setTimeout(r, 20)); expect(needsKey.value).toBe(null)
  })
})

describe('actions on more than one video', () => {
  it('marks everything that matches as watched, with the same filter', async () => {
    const s = await start([video('a')], { 'POST /api/feed/watched': () => ({ marked: 231 }) }), asked = act.markAllWatched({ filter: 'New', q: 'boat', channel: 'c' }, 231)
    expect(await screen.findByRole('dialog')).toHaveTextContent('231 videos'); await answer('Mark as watched'); await asked
    expect(s.sent('POST', '/api/feed/watched')[0]!.body).toEqual({ filter: 'New', q: 'boat', channel_id: 'c' })
  })
  it('removes a channel, keeping the files when asked', async () => {
    const s = await start([]); const c = { id: 'c1', name: 'Slow Rails' } as Channel
    let asked = act.removeChannel(c); await screen.findByText('This removes the channel from UnTube and deletes its downloaded videos from disk.'); await userEvent.click(await screen.findByLabelText('Keep its videos, under Uncategorized')); await answer('Remove channel'); expect(await asked).toBe(true)
    expect(s.calls[0]).toMatchObject({ method: 'DELETE', path: '/api/channels/c1', query: { keep_files: '1' } })
    asked = act.removeChannel(c); await answer('Remove channel'); await asked; expect(s.sent('DELETE', '/api/channels/c1')[1]!.query).toEqual({})
  })
  it('checks one channel or all', async () => {
    const s = await start([]); await act.checkNow(); await act.checkNow({ id: 'c1', name: 'Slow Rails' } as Channel)
    expect(s.calls.map(c => c.path)).toEqual(['/api/check-now', '/api/channels/c1/check']); expect(act.checking.value).toBe(true)
  })
})

describe('playlist dialog', () => {
  it('shows where the video already is, adds and takes out', async () => {
    const s = await start([video('a')], { 'GET /api/playlists/for-video/a': () => [{ id: 'p2' }] })
    act.addTo(first()); expect(await screen.findByRole('dialog', { name: 'Add to playlist' })).toHaveTextContent('Title of a')
    await waitFor(() => expect(screen.getByLabelText('Boats')).toBeChecked()); expect(screen.getByLabelText('Trains')).not.toBeChecked()
    await userEvent.click(screen.getByLabelText('Trains')); await userEvent.click(screen.getByLabelText('Boats'))
    await waitFor(() => expect(s.sent('POST', '/api/playlists/p1/videos')[0]!.body).toEqual({ video_ids: ['a'] })); expect(s.sent('DELETE', '/api/playlists/p2/videos/a')).toHaveLength(1)
    await answer('Done'); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('creates a playlist with the video in it', async () => {
    const s = await start([video('a')], { 'GET /api/playlists/for-video/a': () => [], 'POST /api/playlists': () => ({ id: 'p3', name: 'Moons' }) })
    act.addTo(first()); await userEvent.type(await screen.findByLabelText('New playlist'), 'Moons'); await userEvent.type(screen.getByLabelText('Description'), 'Small ones'); await userEvent.click(screen.getByRole('button', { name: 'Create and add' }))
    await waitFor(() => expect(screen.getByLabelText('Moons')).toBeChecked()); expect(s.sent('POST', '/api/playlists')[0]!.body).toEqual({ name: 'Moons', description: 'Small ones' }); expect(s.sent('POST', '/api/playlists/p3/videos')).toHaveLength(1)
  })
  it('creates one before it is known where the video is already', async () => {
    let tell!: (lists: { id: string }[]) => void
    const s = await start([video('a')], { 'GET /api/playlists/for-video/a': () => new Promise(r => { tell = r }), 'POST /api/playlists': () => ({ id: 'p3', name: 'Moons' }) })
    act.addTo(first()); await userEvent.type(await screen.findByLabelText('New playlist'), 'Moons{Enter}')
    await waitFor(() => expect(s.sent('POST', '/api/playlists/p3/videos')[0]?.body).toEqual({ video_ids: ['a'] }))
    await waitFor(() => expect(screen.getByLabelText('New playlist')).toHaveValue('')); expect(screen.getByLabelText('Moons')).toBeChecked()
    expect(screen.getByLabelText('Boats')).toBeDisabled(); tell([{ id: 'p2' }])
    await waitFor(() => expect(screen.getByLabelText('Boats')).toBeChecked()); expect(screen.getByLabelText('Boats')).toBeEnabled(); expect(screen.getByLabelText('Moons')).toBeChecked(); expect(screen.getByLabelText('Trains')).not.toBeChecked()
    await userEvent.click(screen.getByLabelText('Moons')); await waitFor(() => expect(s.sent('DELETE', '/api/playlists/p3/videos/a')).toHaveLength(1)); expect(screen.getByLabelText('Moons')).not.toBeChecked()
    await userEvent.type(screen.getByLabelText('New playlist'), 'Ships'); expect(screen.getByRole('button', { name: 'Create and add' })).toBeEnabled()
  })
  it('puts the tick back when it could not be saved', async () => {
    await start([video('a')], { 'GET /api/playlists/for-video/a': () => [], 'POST /api/playlists/p1/videos': refuse })
    act.addTo(first()); const box = await screen.findByLabelText('Trains'); await waitFor(() => expect(box).toBeEnabled()); await userEvent.click(box)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Not added to the playlist')); expect(box).not.toBeChecked()
  })
})
