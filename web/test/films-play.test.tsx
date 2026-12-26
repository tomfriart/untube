/** A film from a folder of the server, in the player. */
import { act, render, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { film } from './film'
import { fakeMedia } from './media'
import type { Can, Film } from '../src/films/source'

const button = (name: string | RegExp) => screen.getAllByRole('button', { name })[0]!
const pick = async (menu: string | RegExp, item: string) => { await userEvent.click(button(menu)); await userEvent.click(within(screen.getByRole('menu')).getByText(item)) }
const AAC = [{ n: 0, codec: 'aac', channels: 2, lang: 'en', title: '', says: 'mp4a.40.2' }], TWO = [...AAC, { ...AAC[0]!, n: 1, lang: 'nl' }]
let asked: [string, string][] = [], subtitles: (() => Response)[] = []
beforeEach(() => {
  vi.resetModules(); localStorage.clear(); asked = []; subtitles = []
  HTMLMediaElement.prototype.canPlayType = () => 'maybe'
  vi.stubGlobal('fetch', async (url: string, how: RequestInit = {}) => { asked.push([how.method ?? 'GET', url]); return url.includes('/subtitles/') ? subtitles.shift()?.() ?? new Response('', { status: 404 }) : new Response(String(how.body ?? '{}')) })
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })

async function play(f: Film, can: Partial<Can> = {}) {
  const media = fakeMedia(5400), { Player } = await import('../src/player/Player'), { Playback } = await import('../src/player/playback'), { asVideo, filmSource } = await import('../src/films/source'), { settings } = await import('../src/data/library')
  settings.value = { player_mode: 'custom', autoplay: true, playback_quality: '480', sponsorblock_enabled: true }
  const p = new Playback(), source = filmSource(f, 'tab123', { file: () => true, stream: () => true, hdr: false, ...can }), stop = vi.spyOn(source, 'stop')
  const shown = render(<Player p={p} video={asVideo(f, source)} />); await waitFor(() => expect(media.el().getAttribute('src')).toBeTruthy())
  return { media, p, stop, shown, src: () => media.el().getAttribute('src'), settings }
}

describe('a film', () => {
  it('the file itself, and nothing asked that belongs to a video of YouTube', async () => {
    const s = await play(film({ box: 'mp4', sounds: AAC })); expect(s.src()).toBe('/api/films/f1/file'); s.media.ready(); s.media.run(30); act(() => s.media.el().pause()); s.shown.unmount()
    expect(asked.filter(([, url]) => !url.includes('/films/'))).toEqual([])
  })
  it('in pieces, and the server hears when nobody watches any more', async () => {
    const s = await play(film()); expect(s.src()).toBe('/api/films/f1/tab123/0-0/index.m3u8?from=0'); s.media.ready(); expect(s.stop).not.toHaveBeenCalled(); s.shown.unmount(); expect(s.stop).toHaveBeenCalled()
  })
  it('another size goes on at the same moment, and changes nothing for videos', async () => {
    const s = await play(film()); s.media.ready(); s.media.run(61); await pick('Quality: 1080p, original', '720p'); await waitFor(() => expect(s.src()).toBe('/api/films/f1/tab123/720-0/index.m3u8?from=61')); s.media.ready(); expect(s.media.el().currentTime).toBe(61)
    expect(s.settings.value.playback_quality).toBe('480'); expect(button('Quality: 720p')).toBeInTheDocument()
  })
  it('another sound goes on at the same moment', async () => {
    const s = await play(film({ box: 'mp4', sounds: TWO })); s.media.ready(); s.media.run(61); await pick('Sound: English', 'Dutch'); await waitFor(() => expect(s.src()).toBe('/api/films/f1/tab123/0-1/index.m3u8?from=61')); expect(button('Sound: Dutch')).toBeInTheDocument()
  })
  it('one sound: nothing to choose', async () => { await play(film()); expect(screen.queryByRole('button', { name: /^Sound/ })).toBeNull() })
  it('where the player is small the sound stands in the one menu', async () => {
    await play(film({ sounds: TWO })); await userEvent.click(button('Video options')); await userEvent.click(within(screen.getByRole('menu')).getByText('Sound')); within(screen.getByRole('menu')).getByText('Dutch')
  })
  it('a file that does not play after all: in pieces, then converted, then it says so', async () => {
    const s = await play(film({ box: 'mp4', sounds: AAC, sizes: [480] })); s.media.fail(); await waitFor(() => expect(s.src()).toContain('/0-0/')); s.media.fail(); await waitFor(() => expect(s.src()).toContain('/480-0/')); expect(screen.queryByRole('alert')).toBeNull()
    s.media.fail(); expect(await screen.findByRole('alert')).toHaveTextContent('This film could not be played.'); expect(within(screen.getByRole('alert')).queryByRole('button', { name: /Convert/ })).toBeNull(); await userEvent.click(button('Try again')); expect(screen.queryByRole('alert')).toBeNull()
  })
  it('its own chapters', async () => { const s = await play(film({ chapters: [{ time: 0, label: 'Cast off' }, { time: 600, label: 'Open water' }] })); s.media.ready(); await pick('Chapters', '10:00 Open water'); expect(s.media.el().currentTime).toBe(600) })
})

describe('subtitles of a film', () => {
  const sub = (key: string, lang: string) => ({ key, lang, title: '', kind: '' }), text = () => new Response('WEBVTT\n\n00:01.000 --> 00:02.000\nHallo\n')
  it('those beside it', async () => { const s = await play(film({ subtitles: [sub('b1', 'nl')] })); expect(s.media.el().querySelector('track')!.getAttribute('src')).toBe('/api/films/f1/subtitles/b1.vtt') })
  it('those inside it: only when somebody wants them, and as long as the server needs', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:text', revokeObjectURL: vi.fn() })); vi.useFakeTimers({ shouldAdvanceTime: true })
    subtitles = [() => new Response('', { status: 503 }), text]; const s = await play(film({ subtitles: [sub('i0', 'nl')] })), track = () => s.media.el().querySelector('track'), wanted = () => asked.filter(([, u]) => u.includes('/subtitles/')).length
    s.media.ready(); expect(track()).toBeNull(); expect(wanted()).toBe(0)
    act(() => { s.p.setSubtitles('nl') }); await waitFor(() => expect(wanted()).toBe(1)); expect(track()).toBeNull(); await act(async () => { await vi.advanceTimersByTimeAsync(5200) }); await waitFor(() => expect(track()?.getAttribute('src')).toBe('blob:text')); expect(wanted()).toBe(2)
  })
  it('those that can not be taken out are not asked for again and again', async () => {
    const s = await play(film({ subtitles: [sub('i0', 'nl')] })); act(() => { s.p.setSubtitles('nl') }); await waitFor(() => expect(asked.filter(([, u]) => u.includes('/subtitles/'))).toHaveLength(1)); await new Promise(r => setTimeout(r, 60)); expect(asked.filter(([, u]) => u.includes('/subtitles/'))).toHaveLength(1)
  })
})
