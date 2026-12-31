import { fireEvent, render, screen, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { settings } from '../src/data/library'
import { me, type Me } from '../src/data/me'
import { arrived, changeCard } from '../src/data/motion'
import type { Download, Video } from '../src/data/types'
import { Card, type Place } from '../src/video/Card'
import { DownloadCard } from '../src/video/DownloadCard'
import { Grid } from '../src/video/Grid'
import { Row } from '../src/video/Row'
import { server, video } from './library'

const show = (v: Video, place: Place = 'feed') => render(<Grid label="Videos"><Card v={v} place={place} /></Grid>)
const card = () => screen.getByRole('listitem')
const menu = async () => { await userEvent.click(screen.getByRole('button', { name: /^Options for/ })); return screen.getAllByRole('menuitem').map(i => i.textContent) }
const NOOR: Me = { id: 2, name: 'Noor', role: 'member', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [] }
beforeEach(() => { me.value = null; settings.value = {}; server([]) })

describe('card', () => {
  it('is one link that says what it is', () => {
    show(video('a', { fresh: true, view_count: 18400 }))
    expect(screen.getAllByRole('link')).toHaveLength(1); expect(screen.getByRole('link', { name: 'Title of a' })).toHaveAttribute('href', '#watch/a')
    expect(card()).toHaveTextContent('New'); expect(card()).toHaveTextContent('Length 10:00'); expect(card()).toHaveTextContent('Slow Rails'); expect(card()).not.toHaveTextContent('views')
    expect(card().querySelector('.th img')).toHaveAttribute('src', '/api/videos/a/thumb?w=720')
  })
  it('says when, on one line with the channel', () => {
    show(video('a', { view_count: 18400, upload_date: '20200101' })); const by = card().querySelector('.by')!; expect(by.textContent).toMatch(/^Slow Rails, \d+ years ago$/); expect(card().querySelector('.facts')).toBeNull()
  })
  it('shows how far it was watched', () => { show(video('a', { time: 150 })); expect(screen.getByRole('progressbar', { name: 'Watched' })).toHaveAttribute('aria-valuenow', '25') })
  it('marks watched videos in the chosen style', () => {
    show(video('a', { watched: true, time: 600 })); expect(card()).toHaveClass('seen'); expect(card()).toHaveTextContent('Watched'); expect(screen.queryByRole('progressbar')).toBeNull(); expect(screen.getByRole('list')).toHaveClass('seen-dim')
  })
  it('follows the settings for size, spacing and list', () => {
    settings.value = { view_mode: 'list', thumbnail_size: 'large', card_density: 'compact', watched_style: 'strikethrough' }; show(video('a')); expect(screen.getByRole('list')).toHaveClass('rows', 'size-large', 'gap-compact', 'seen-strikethrough')
  })
  it('hides a picture that is missing', () => { show(video('a')); const i = card().querySelector('.th img') as HTMLElement; fireEvent.error(i); expect(i.style.visibility).toBe('hidden') })
  it('offers to bring a deleted video back, and nothing else', () => {
    show(video('a', { ghost: true })); expect(screen.queryByRole('link')).toBeNull(); expect(card()).toHaveTextContent('Deleted')
    expect(screen.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Download again', 'Remove for good: Title of a'])
  })
  it.each([[true, 'Take back'], [false, 'Download again']])('once people sign in it was removed, and comes back at once while its file is there: %s', async (there, button) => {
    me.value = NOOR; show(video('a', { ghost: true, there })); expect(card()).toHaveTextContent('Removed'); expect(card()).not.toHaveTextContent('Deleted')
    expect(screen.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent)).toEqual([button, 'Remove for good: Title of a'])
  })
  it('once people sign in its menu says Remove', async () => { me.value = NOOR; show(video('a')); expect((await menu()).at(-1)).toBe('Remove') })
  it.each<[Place, Partial<Video>, string[]]>([
    ['feed', {}, ['Add to playlist', 'Watch later', 'Mark as watched', 'Reject', 'Delete']], ['later', { later: true, watched: true }, ['Add to playlist', 'Remove from Watch Later', 'Mark as unwatched', 'Delete']],
    ['rejected', {}, ['Add to playlist', 'Mark as watched', 'Restore to feed', 'Delete']], ['feed', { duration: 0 }, ['Add to playlist', 'Watch later', 'Reject', 'Delete']],
  ])('has the right menu in %s %o', async (place, more, items) => { show(video('a', more), place); expect(await menu()).toEqual(items) })
  it('keeps the playlist in the address', () => { render(<ul><Card v={video('a')} place="playlist" playlist="p 1" /></ul>); expect(screen.getByRole('link')).toHaveAttribute('href', '#watch/a?list=p%201') })
})

describe('small row', () => {
  it('marks the one that plays', () => { render(<ul><Row v={video('a')} current playlist="p" /></ul>); expect(screen.getByRole('link')).toHaveAttribute('aria-current', 'true'); expect(screen.getByRole('link')).toHaveAttribute('href', '#watch/a?list=p') })
  it('cannot open a deleted video', () => { render(<ul><Row v={video('a', { ghost: true })} /></ul>); expect(screen.queryByRole('link')).toBeNull(); expect(card()).toHaveTextContent('Deleted') })
  it('says Removed once people sign in', () => { me.value = NOOR; render(<ul><Row v={video('a', { ghost: true })} /></ul>); expect(card()).toHaveTextContent('Removed') })
})

describe('download card', () => {
  const d = (more: Partial<Download>): Download => ({ id: 'd', title: 'Steam', channel_id: 'a', channel_name: 'Slow Rails', thumbnail: 'https://i.ytimg.com/x.jpg', duration: 60, status: 'downloading', progress: 41.7, speed: 11.7e6, eta: 95, ...more })
  it.each<[Partial<Download>, string[]]>([[{}, ['42%', '11.2 MB/s', 'Downloading, 2 min left']], [{ status: 'queued', progress: 0, speed: 0 }, ['Waiting']], [{ status: 'checking', speed: 0 }, ['Checking']], [{ status: 'processing', progress: 0, speed: 0 }, ['100%', 'Finishing up']], [{ eta: 4000 }, ['1 h 7 min left']]])('%o', (more, texts) => {
    render(<ul><DownloadCard d={d(more)} /></ul>); texts.forEach(t => expect(card()).toHaveTextContent(t)); expect(card().querySelector('img')!.getAttribute('src')).toMatch(/^\/api\/thumb/)
  })
  it('can be stopped once', async () => {
    const s = server([]), r = render(<ul><DownloadCard d={d({})} /></ul>); await userEvent.click(screen.getByRole('button', { name: 'Stop the download of Steam' })); expect(s.sent('POST', '/api/downloads/d/cancel')).toHaveLength(1)
    r.rerender(<ul><DownloadCard d={d({ status: 'cancelling' })} /></ul>); expect(screen.queryByRole('button')).toBeNull(); expect(card()).toHaveTextContent('Stopping')
  })
})

describe('motion of cards', () => {
  const played: { on: Element; frames: Keyframe[] }[] = []
  let calm = false
  beforeEach(() => {
    played.length = 0; calm = false
    Element.prototype.animate = function (this: Element, frames: Keyframe[]) { played.push({ on: this, frames }); return { finished: Promise.resolve() } as unknown as Animation } as typeof Element.prototype.animate
    const plain = window.matchMedia; vi.spyOn(window, 'matchMedia').mockImplementation(q => q.includes('reduced-motion') ? { matches: calm } as MediaQueryList : plain(q))
  })
  const two = () => render(<Grid label="Videos"><Card v={video('a')} /><Card v={video('b')} /></Grid>)
  it('lets a card that is gone leave, and takes the copy away after', async () => {
    const r = two(), done = changeCard('a', 'delete', () => r.rerender(<Grid label="Videos"><Card v={video('b')} /></Grid>))
    expect(played.some(p => p.on.getAttribute('aria-hidden') === 'true' && JSON.stringify(p.frames).includes('blur(8px)'))).toBe(true); await done; expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })
  it('only fades when movement is unwanted', async () => {
    calm = true; const r = two(); await changeCard('a', 'reject', () => r.rerender(<Grid label="Videos"><Card v={video('b')} /></Grid>))
    expect(played.length).toBeGreaterThan(0); expect(played.every(p => p.frames.every(f => Object.keys(f).join() === 'opacity'))).toBe(true)
  })
  it('shows a finished download once', () => {
    arrived(['a']); const r = two(); expect(played).toHaveLength(1); expect(JSON.stringify(played[0]!.frames)).toContain('blur(12px)'); r.unmount(); two(); expect(played).toHaveLength(1)
  })
  it('works where nothing can be animated', async () => { delete (Element.prototype as { animate?: unknown }).animate; const r = two(); await changeCard('a', 'delete', () => r.rerender(<Grid label="Videos"><Card v={video('b')} /></Grid>)); expect(screen.getAllByRole('listitem')).toHaveLength(1); within(card()) })
})
