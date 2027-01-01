import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { video } from './library'
import { details, settle, watch } from './watching'
import type { Playlist } from '../src/data/types'

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => userEvent.click(button(name))
const answer = async (name: string) => userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }))
const region = (name: string | RegExp) => screen.getByRole('region', { name })
const p1 = [{ id: 'p1', name: 'Trains', video_count: 3 }] as Playlist[]

describe('video page', () => {
  it('says what plays', async () => {
    await watch({ videos: [video('x', { view_count: 1_200_000, upload_date: '20261221' })], more: { like_count: 5305 } }); expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Title of x'); expect(screen.getByText('1.2M views, 21 December 2026, 5,305 likes').textContent).toBe('1.2M\u00a0views, 21\u00a0December\u00a02026, 5,305\u00a0likes') // a line ends between them, never within one
    expect(screen.getAllByRole('link').some(a => a.getAttribute('href') === '#feed/a' && a.closest('.w-by'))).toBe(true); await waitFor(() => expect(document.title).toBe('Title of x - UnTube')); expect(screen.getByRole('link', { name: 'Open on YouTube' })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=x')
  })
  it('has round corners, or square ones for who wants that', async () => {
    const s = await watch(), stage = () => document.querySelector<HTMLElement>('.stage')!; expect(stage().style.borderRadius).toBe('')
    act(() => { s.lib.settings.value = { ...s.lib.settings.value, player_rounded: false } }); expect(stage().style.borderRadius).toMatch(/^0(px)?$/); expect(stage().style.backgroundImage).toContain('url(')
  })
  it('takes the New badge off', async () => { const s = await watch({ videos: [video('x', { fresh: true })] }); await waitFor(() => expect(s.sent('POST', '/api/seen')[0]!.body).toEqual({ video_id: 'x' })) })
  it('shows a calmer title when that is switched on', async () => { await watch({ settings: { dearrow_enabled: true }, answers: { 'GET /api/dearrow/x': () => ({ title: 'A boat', thumbnail: null }) } }); await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('A boat')) })
  it('shows what was done with the video', async () => {
    const s = await watch(); await press('Later'); expect(button('Later')).toHaveAttribute('aria-pressed', 'true'); expect(s.sent('POST', '/api/watch-later')).toHaveLength(1); await press('Later'); await waitFor(() => expect(button('Later')).toHaveAttribute('aria-pressed', 'false'))
    await press('Playlist'); expect(await screen.findByRole('dialog', { name: 'Add to playlist' })).toBeInTheDocument()
  })
  it('stays marked as watched while it plays on', async () => {
    const s = await watch(); s.media.ready(); s.media.run(5); await press('Watched'); expect(button('Watched')).toHaveAttribute('aria-pressed', 'true'); s.media.run(5); act(() => s.media.el().pause()); location.hash = '#rejected'; await screen.findByRole('heading', { level: 1, name: 'Rejected' }); expect(s.saved()).toEqual([600])
  })
})

describe('leaving', () => {
  it('goes to the feed after deleting, without saving a position', async () => { const s = await watch(); s.media.ready(); s.media.run(5); await press('Delete'); await answer('Delete'); await waitFor(() => expect(location.hash).toBe('#feed')); await screen.findByRole('heading', { level: 1, name: 'Feed' }); expect(s.saved()).toEqual([]) })
  it('goes on with the playlist after rejecting', async () => { const s = await watch({ hash: '#watch/x?list=p1', playlists: p1 }); s.media.ready(); await screen.findByRole('button', { name: 'Next video' }); await press('Reject'); await answer('Reject'); await waitFor(() => expect(location.hash).toBe('#watch/y?list=p1')); expect(s.sent('POST', '/api/videos/x/archive')).toHaveLength(1) })
  it('stays, and keeps saving, when one changes their mind', async () => { const s = await watch(); s.media.ready(); s.media.run(5); await press('Delete'); await answer('Cancel'); act(() => s.media.el().pause()); expect(location.hash).toBe('#watch/x'); expect(s.saved()).toEqual([5]) })
  it('can restore a rejected video', async () => { const s = await watch({ more: { status: 'rejected' } }); await press('Restore'); expect(s.sent('POST', '/api/videos/x/restore')).toHaveLength(1); expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull() })
})

describe('a video that is not there', () => {
  it('was deleted: can be downloaded again', async () => { const s = await watch({ videos: [video('x', { ghost: true })] }); expect(await screen.findByText('This video was deleted')).toBeInTheDocument(); expect(document.querySelector('video')).toBeNull(); await press('Download again'); expect(s.sent('POST', '/api/videos/x/restore')).toHaveLength(1); expect(s.sent('POST', '/api/seen')).toHaveLength(0) })
  it('is unknown', async () => { await watch({ hash: '#watch/nope', videos: [], more: { ghost: true } }); expect(await screen.findByText('This video is not in your library')).toBeInTheDocument() })
  it('is deleted elsewhere while it plays, and comes back', async () => {
    const s = await watch(); s.media.ready(); s.media.run(5); const topics = { videos: '1', progress: '1', later: '1', seen: '1' }; act(() => { s.lib.topics.value = topics }); await settle(); s.videos = [video('x', { ghost: true })]; act(() => { s.lib.topics.value = { ...topics, videos: '2' } }); expect(await screen.findByText('This video was deleted')).toBeInTheDocument()
    s.videos = [video('x')]; act(() => { s.lib.topics.value = { ...topics, videos: '3' } }); await waitFor(() => expect(document.querySelector('video')?.getAttribute('src')).toContain('/x%20'))
  })
  it('could not be loaded: can try again', async () => { let fail = true; await watch({ answers: { 'GET /api/watch/x': () => fail ? new Error('busy') : details(video('x')) }, more: { ghost: true } }); await screen.findByText('This video could not be loaded'); fail = false; await press('Try again'); await waitFor(() => expect(document.querySelector('video')).not.toBeNull()) })
})

describe('description', () => {
  const text = 'About https://a.example/x and 1:05.\n<img src=x onerror=alert(1)>\n0:00 Start\n1:00 Snow\nlast line'
  it('has safe links and times, and is folded', async () => {
    const s = await watch({ more: { description: text } }), about = region('About this video'); s.media.ready(); expect(within(about).getByRole('link', { name: 'https://a.example/x' })).toHaveAttribute('rel', 'noreferrer noopener'); expect(about.querySelector('img')).toBeNull(); expect(about).toHaveTextContent('<img src=x onerror=alert(1)>'); expect(about).not.toHaveTextContent('last line')
    await userEvent.click(within(about).getByRole('button', { name: '1:05' })); expect(s.media.el().currentTime).toBe(65); await press('Show more'); expect(about).toHaveTextContent('last line'); await press('Show less'); expect(about).not.toHaveTextContent('last line')
  })
  it('gives chapters that jump and follow', async () => {
    const s = await watch({ more: { description: text } }); s.media.ready(); const list = region('Chapters'); await userEvent.click(within(list).getByRole('button', { name: /Snow/ })); expect(s.media.el().currentTime).toBe(60); await waitFor(() => expect(within(list).getByRole('button', { name: /Snow/ })).toHaveAttribute('aria-current', 'true')); expect(within(list).getByRole('button', { name: /Start/ })).not.toHaveAttribute('aria-current')
  })
  it('asks for statistics only when they are switched on', async () => {
    const off = await watch(); await settle(); expect(off.sent('GET', '/api/comments/x')).toEqual([]); expect(screen.queryByText('Statistics')).toBeNull()
  })
  it('shows statistics', async () => { await watch({ settings: { comments_enabled: true }, answers: { 'GET /api/comments/x': () => ({ comments: [{ text: '👍 12345 likes · 👎 67 dislikes · 890123 views' }] }) } }); expect(await screen.findByText('12,345 likes, 67 dislikes, 890,123 views')).toBeInTheDocument() })
})

describe('up next', () => {
  it('shows the playlist with the current video', async () => {
    await watch({ hash: '#watch/y?list=p1', playlists: p1 }); const queue = await screen.findByRole('region', { name: 'Trains' }); await waitFor(() => expect(queue).toHaveTextContent('Trains, 2 of 3')); expect(within(queue).getByRole('link', { name: 'Title of y' })).toHaveAttribute('aria-current', 'true'); expect(within(queue).getByRole('link', { name: 'Title of z' })).toHaveAttribute('href', '#watch/z?list=p1')
  })
  it('finds its place in a long playlist', async () => { const s = await watch({ hash: '#watch/v150?list=p1', playlists: p1, videos: Array.from({ length: 180 }, (_, i) => video(`v${i}`)) }); expect(await screen.findByText(/, 151 of 180/)).toBeInTheDocument(); s.media.ready(); await press('Next video'); expect(location.hash).toBe('#watch/v151?list=p1') })
  it('suggests the same few videos for as long as this one is open', async () => {
    const own = Array.from({ length: 20 }, (_, i) => video(`a${i}`)), other = Array.from({ length: 20 }, (_, i) => video(`b${i}`, { channel_id: 'b' })), s = await watch({ videos: [video('x'), video('g', { ghost: true }), ...own, ...other] })
    const names = (r: string | RegExp) => within(region(r)).getAllByRole('link').map(a => a.textContent); await screen.findByRole('region', { name: 'You may like' }); const before = [names(/^More from/), names('You may like')]; expect(before[0]).toHaveLength(6); expect(before[1]).toHaveLength(8); expect(before[0]!.every(n => n!.startsWith('Title of a'))).toBe(true); expect(before[1]!.every(n => n!.startsWith('Title of b'))).toBe(true)
    s.media.ready(); s.media.run(5); act(() => s.media.el().pause()); await settle(); expect([names(/^More from/), names('You may like')]).toEqual(before)
  })
})

describe('on a phone', () => {
  it('has tabs that leave the player alone', async () => {
    const s = await watch({ phone: true, more: { description: '0:00 Start\n1:00 Snow' } }); s.media.ready(); const el = s.media.el(); await screen.findByRole('region', { name: /^More from/ }); expect(screen.queryByRole('region', { name: 'Chapters' })).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: 'Chapters' })); expect(region('Chapters')).toBeInTheDocument(); expect(screen.queryByRole('region', { name: /^More from/ })).toBeNull(); await userEvent.click(screen.getByRole('radio', { name: 'About' })); expect(region('About this video')).toBeInTheDocument(); expect(s.media.el()).toBe(el); expect(el.paused).toBe(false); void vi
  })
  it('keeps what one can do with the video in one menu', async () => {
    const s = await watch({ phone: true }); expect(screen.queryByRole('group', { name: 'This video' })).toBeNull(); await press('More for this video')
    expect(screen.getAllByRole('menuitem').map(i => i.textContent)).toEqual(['Watch later', 'Add to playlist', 'Watch together', 'Mark as watched', 'Reject', 'Delete']); await userEvent.click(screen.getByRole('menuitem', { name: 'Watch later' })); expect(s.sent('POST', '/api/watch-later')).toHaveLength(1)
    await press('More for this video'); expect(screen.getByRole('menuitem', { name: 'Remove from Watch Later' })).toBeInTheDocument()
  })
  it('leaves after deleting without calling the video deleted first', async () => {
    const s = await watch({ phone: true }), seen: string[] = [], see = new MutationObserver(() => seen.push(document.body.textContent!)); s.media.ready(); s.media.run(5); see.observe(document.body, { childList: true, subtree: true, characterData: true })
    await press('More for this video'); await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' })); await answer('Delete'); await waitFor(() => expect(document.querySelector('video')).toBeNull()); see.disconnect(); expect(seen.some(t => t.includes('This video was deleted'))).toBe(false); expect(s.saved()).toEqual([])
  })
  it('plays and jumps from the middle of the picture', async () => {
    const s = await watch({ phone: true }); s.media.ready(); s.media.run(20); const middle = within(document.querySelector<HTMLElement>('.middle')!); await userEvent.click(await middle.findByRole('button', { name: 'Pause' })); expect(s.media.el().paused).toBe(true)
    await userEvent.click(middle.getByRole('button', { name: 'Forward 10 seconds' })); expect(s.media.el().currentTime).toBe(30); await userEvent.click(middle.getByRole('button', { name: 'Back 10 seconds' })); expect(s.media.el().currentTime).toBe(20); await userEvent.click(middle.getByRole('button', { name: 'Play' })); expect(s.media.el().paused).toBe(false)
  })
})
