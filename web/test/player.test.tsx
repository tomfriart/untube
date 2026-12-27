import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { video } from './library'
import { settle, watch } from './watching'
import type { Channel, Playlist } from '../src/data/types'

const press = (key: string, more = {}) => fireEvent.keyDown(document.body, { key, ...more })
/** Some are there twice, in the middle for fingers and below for a mouse; styles show one. */
const button = (name: string | RegExp) => screen.getAllByRole('button', { name })[0]!
const pick = async (menu: string | RegExp, item: string) => { await userEvent.click(button(menu)); await userEvent.click(within(screen.getByRole('menu')).getByText(item)) }
const list = { list: '#watch/x?list=p1', playlists: [{ id: 'p1', name: 'Trains', video_count: 3 }] as Playlist[] }
afterEach(() => { vi.restoreAllMocks() })

describe('playing', () => {
  it('starts by itself, with the file name written safely', async () => {
    const { media } = await watch(); expect(media.el().getAttribute('src')).toBe('/media/Slow%20Rails/x%20%231.mp4'); media.ready(); await screen.findAllByRole('button', { name: 'Pause' })
    await userEvent.click(button('Pause')); expect(media.el().paused).toBe(true); await userEvent.click(button('Play')); expect(media.el().paused).toBe(false)
  })
  it('carries the pass, on the file and on the stream', async () => {
    HTMLMediaElement.prototype.canPlayType = () => 'maybe'; const { media, sent } = await watch({ more: { pass: '1.2.3.ab-c' } }); expect(media.el().getAttribute('src')).toBe('/media/Slow%20Rails/x%20%231.mp4?pass=1.2.3.ab-c'); media.ready()
    await pick('Quality: 1080p', '480p'); await waitFor(() => expect(media.el().getAttribute('src')).toBe('/api/hls/x/480/index.m3u8?pass=1.2.3.ab-c'))
    location.hash = '#rejected'; await waitFor(() => expect(sent('POST', '/api/hls/x/480/stop')).toHaveLength(1))
  })
  it('does not start again for a new pass alone', async () => {
    HTMLMediaElement.prototype.canPlayType = () => 'maybe'; const s = await watch({ more: { pass: 'old' } }); s.media.ready(); s.media.run(20); const el = s.media.el(), load = vi.mocked(el.load), before = load.mock.calls.length
    await act(async () => { s.list.watching.value = { ...s.list.watching.value!, pass: 'new' } }); await settle()
    expect([el.getAttribute('src'), load.mock.calls.length, el.currentTime]).toEqual(['/media/Slow%20Rails/x%20%231.mp4?pass=old', before, 20])
    await userEvent.click(button('Quality: 1080p')); await userEvent.click(within(screen.getByRole('menu')).getByText('480p')); await waitFor(() => expect(el.getAttribute('src')).toBe('/api/hls/x/480/index.m3u8?pass=new'))
  })
  it('waits when autoplay is off', async () => { const { media } = await watch({ settings: { autoplay: false } }); media.ready(); await settle(); expect(media.el().paused).toBe(true); expect(screen.queryByText('Loading the video')).toBeNull() })
  it('stays paused when the browser refuses to start with sound', async () => { const { media } = await watch(); media.el().play = async () => { throw new DOMException('', 'NotAllowedError') }; media.ready(); await waitFor(() => expect(screen.queryByText('Loading the video')).toBeNull()); expect(button('Play')).toBeInTheDocument() })
  it.each([[200, 200], [1.5, 0], [590, 0]])('was left at %s: starts at %s', async (time, start) => { const { media } = await watch({ videos: [video('x', { time })] }); media.ready(); expect(media.el().currentTime).toBe(start) })
  it('is that of UnTube as long as nobody chose', async () => { const { media } = await watch({ settings: { player_mode: undefined as never } }); expect(media.el().controls).toBe(false); expect(screen.getByRole('slider', { name: 'Position' })).toBeInTheDocument(); })
  it('uses the browser\'s own player when that is chosen', async () => {
    const { media } = await watch({ settings: { player_mode: 'default' } }); expect(media.el().controls).toBe(true); expect(screen.queryByRole('slider', { name: 'Position' })).toBeNull(); expect(button('Quality: 1080p')).toBeInTheDocument(); press('k'); expect(media.el().play).not.toHaveBeenCalled()
  })
})

describe('position', () => {
  it('is saved while playing, on pause and on leaving, once each', async () => {
    const s = await watch(), now = vi.spyOn(Date, 'now'), t0 = Date.now(); s.media.ready(); s.media.run(4); expect(s.saved()).toEqual([])
    now.mockReturnValue(t0 + 11_000); s.media.run(1); expect(s.saved()).toEqual([4.3]); s.media.run(3); act(() => s.media.el().pause()); expect(s.saved()).toEqual([4.3, 8])
    location.hash = '#rejected'; await screen.findByRole('heading', { level: 1, name: 'Rejected' }); expect(s.saved()).toEqual([4.3, 8])
  })
  it('is saved when leaving in the middle, and shown in lists', async () => {
    const s = await watch(); s.media.ready(); s.media.run(30); const feed = s.list.listFor({}); await feed.reload(); location.hash = '#feed'; await waitFor(() => expect(s.saved()).toEqual([30])); expect(feed.videos.value[0]!.time).toBe(30); expect(document.querySelector('video')).toBeNull()
  })
  it('is saved when the tab is closed or hidden', async () => { const s = await watch(); s.media.ready(); s.media.run(5); dispatchEvent(new Event('pagehide')); expect(s.saved()).toEqual([5]) })
  it('is not touched by leaving before the video has loaded', async () => { const s = await watch({ videos: [video('x', { time: 200 })] }); location.hash = '#rejected'; await screen.findByRole('heading', { level: 1, name: 'Rejected' }); expect(s.saved()).toEqual([]) })
  it('is the full length at the end', async () => { const s = await watch(); s.media.ready(); act(() => s.media.end()); expect(s.saved()).toEqual([600]); expect(s.list.watching.value!.watched).toBe(true) })
  it('counts the time watched, without jumps', async () => {
    const s = await watch(); s.media.ready(); s.media.run(11); s.media.el().currentTime = 400; s.media.run(4); act(() => s.media.el().pause()); expect(s.sent('POST', '/api/watch-stats').map(c => c.body)).toEqual([{ seconds: 10 }, { seconds: 5 }])
  })
  it('leaves no trace in incognito', async () => {
    const s = await watch({ settings: { incognito: true } }); s.media.ready(); s.media.run(15); act(() => s.media.el().pause()); act(() => s.media.end()); location.hash = '#rejected'; await screen.findByRole('heading', { level: 1, name: 'Rejected' }); expect(s.calls.filter(c => c.method !== 'GET')).toEqual([])
  })
})

describe('keys', () => {
  it('do what they did in version 1', async () => {
    const { media } = await watch(); media.ready(); await settle(); const el = media.el(); el.currentTime = 100
    const after = (k: string, more = {}) => { press(k, more); return el.currentTime }
    expect([after('ArrowRight'), after('ArrowLeft'), after('l'), after('J'), after('5'), after('0')]).toEqual([105, 100, 110, 100, 300, 0])
    press('k'); expect(el.paused).toBe(true); press(' '); expect(el.paused).toBe(false); press('m'); expect(el.muted).toBe(true); press('m'); press('ArrowDown'); expect(el.volume).toBeCloseTo(0.95); press('ArrowUp'); press('ArrowUp'); expect(el.volume).toBe(1)
    press('>'); expect(el.playbackRate).toBe(1.25); press('<'); expect(el.playbackRate).toBe(1); const full = Element.prototype.requestFullscreen = vi.fn(async () => {}); press('f'); expect(full).toHaveBeenCalled()
  })
  it('do nothing while typing or with a menu', async () => { const { media } = await watch(); media.ready(); await settle(); await userEvent.click(button('Speed: Normal')); fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' }); expect(media.el().volume).toBe(1); expect(document.activeElement).toHaveTextContent('1.25×') })
  it('move the position from the seek bar', async () => {
    const { media } = await watch(); media.ready(); await settle(); const bar = screen.getByRole('slider', { name: 'Position' }), key = (k: string) => { fireEvent.keyDown(bar, { key: k }); return media.el().currentTime }
    expect([key('End'), key('PageDown'), key('ArrowLeft'), key('Home'), key('ArrowUp')]).toEqual([600, 540, 535, 0, 5]); await waitFor(() => expect(bar).toHaveAttribute('aria-valuetext', '5 seconds of 10 minutes'))
  })
})

describe('seek bar', () => {
  const drag = () => { const bar = screen.getByRole('slider', { name: 'Position' }); vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 600, width: 600 } as DOMRect); return (type: string, x: number) => fireEvent(bar, Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX: x, button: 0, pointerId: 1, pointerType: 'touch' })) }
  it('follows the finger and shows where it goes', async () => {
    const { media } = await watch({ more: { description: '0:00 Start\n1:00 Snow' } }); media.ready(); await settle(); const at = drag(); at('pointerdown', 50); at('pointermove', 90); expect(media.el().currentTime).toBe(90); at('pointermove', 100); expect(media.el().currentTime).toBe(90)
    await waitFor(() => expect(document.querySelector('.tip')).toHaveTextContent('1:40Snow')); at('pointerup', 100); expect(media.el().currentTime).toBe(100); await waitFor(() => expect(document.querySelector('.tip')).toBeNull())
  })
  it('shows a picture of the moment once there are some', async () => {
    const { media } = await watch({ answers: { 'GET /api/videos/x/storyboard': () => ({ url: '/s.jpg', cols: 5, tile_w: 160, tile_h: 90, interval: 10, count: 60 }) } }); media.ready(); await settle(); drag()('pointerdown', 125); await waitFor(() => expect(document.querySelector<HTMLElement>('.frame')!.style.backgroundPosition).toBe('-320px -180px'))
  })
  it('changes nothing when the touch is broken off', async () => { const { media } = await watch(); media.ready(); await settle(); const at = drag(); at('pointerdown', 50); at('pointercancel', 50); expect(media.el().currentTime).toBe(0) })
})

describe('taps', () => {
  const tap = (x: number) => fireEvent(document.querySelector('video')!, Object.assign(new Event('touchend', { bubbles: true, cancelable: true }), { changedTouches: [{ clientX: x }] }))
  it('two on a side jump, and more jump on', async () => {
    const { media } = await watch(); media.ready(); await settle(); vi.spyOn(document.querySelector('.player')!, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 300, width: 300 } as DOMRect); media.el().currentTime = 100
    tap(280); expect(media.el().currentTime).toBe(100); tap(280); expect(media.el().currentTime).toBe(110); tap(280); expect(media.el().currentTime).toBe(120); await waitFor(() => expect(document.querySelector('.tapped')).toHaveTextContent('20 s')); expect(media.el().paused).toBe(false)
  })
  it('one hides or shows the controls', async () => { const { media } = await watch(); media.ready(); await settle(); tap(150); await waitFor(() => expect(document.querySelector('.player')).toHaveClass('idle')); await settle(320); tap(150); await waitFor(() => expect(document.querySelector('.player')).not.toHaveClass('idle')) })
})

describe('choices', () => {
  it('remembers the speed for all channels', async () => { const s = await watch(); s.media.ready(); await settle(); await pick('Speed: Normal', '1.5×'); expect(s.media.el().playbackRate).toBe(1.5); await waitFor(() => expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ playback_rate: 1.5 }])) })
  it('uses and changes the speed of a channel that has its own', async () => {
    const s = await watch(); act(() => { s.lib.channels.value = [{ id: 'a', name: 'Slow Rails', playback_speed: 1.25 } as Channel] }); s.media.ready(); expect(s.media.el().playbackRate).toBe(1.25); await pick('Speed: 1.25×', 'Normal'); expect(s.media.el().playbackRate).toBe(1)
    await waitFor(() => expect(s.sent('PUT', '/api/channels/a/speed')[0]!.body).toEqual({ speed: 1 })); expect(s.sent('PUT', '/api/settings')).toEqual([])
  })
  it('remembers the volume once it stays the same', async () => { const s = await watch({ settings: { volume: 0.5 } }); expect(s.media.el().volume).toBe(0.5); s.media.ready(); s.media.el().volume = 0.6; s.media.el().volume = 0.8; await waitFor(() => expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ volume: 0.8 }]), { timeout: 1500 }) })
  it('goes on at the same second in another quality, and ends the conversion', async () => {
    HTMLMediaElement.prototype.canPlayType = () => 'maybe'; const s = await watch(); s.media.ready(); s.media.run(50); await pick('Quality: 1080p', '480p')
    await waitFor(() => expect(s.media.el().getAttribute('src')).toBe('/api/hls/x/480/index.m3u8')); s.media.ready(); expect(s.media.el().currentTime).toBe(50); expect(s.media.el().paused).toBe(false)
    location.hash = '#rejected'; await waitFor(() => expect(s.sent('POST', '/api/hls/x/480/stop')).toHaveLength(1))
  })
  it('goes back to the file when converting does not work', async () => { HTMLMediaElement.prototype.canPlayType = () => ''; const s = await watch({ settings: { playback_quality: '480' }, videos: [video('x', { time: 90 })] }); expect(await screen.findByText(/This quality could not be played/)).toBeInTheDocument(); expect(s.media.el().getAttribute('src')).toMatch(/^\/media/); s.media.ready(); expect(s.media.el().currentTime).toBe(90) })
  it('turns subtitles on and off, and remembers the language', async () => {
    const s = await watch({ answers: { 'GET /api/videos/x/subtitles': () => [{ lang: 'nl', url: '/nl.vtt' }, { lang: 'en', url: '/en.vtt', default: true }] } }); await waitFor(() => expect(document.querySelectorAll('track')).toHaveLength(2)); expect(button('Subtitles')).toHaveAttribute('aria-pressed', 'false')
    await pick('Subtitles', 'Dutch'); await waitFor(() => expect(button('Subtitles')).toHaveAttribute('aria-pressed', 'true')); press('c'); await waitFor(() => expect(button('Subtitles')).toHaveAttribute('aria-pressed', 'false')); await waitFor(() => expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ show_subtitles: true, subtitle_lang: 'nl' }, { show_subtitles: false }]))
  })
  it('has everything in one menu where the player is small', async () => {
    const { media } = await watch({ more: { description: '0:00 Start\n1:00 Snow' } }); media.ready(); await settle(); await userEvent.click(button('Video options')); expect(within(screen.getByRole('menu')).getAllByRole('menuitem').map(i => i.textContent)).toEqual(['SpeedNormal', 'Quality1080p', 'Chapters'])
    await userEvent.click(screen.getByRole('menuitem', { name: /^Speed/ })); expect(screen.getByRole('menuitemradio', { name: 'Normal' })).toHaveFocus(); await userEvent.click(screen.getByRole('menuitem', { name: 'Back from speed' })); await userEvent.click(screen.getByRole('menuitem', { name: 'Chapters' })); await userEvent.click(screen.getByText('1:00 Snow')); expect(media.el().currentTime).toBe(60); expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('sponsor segments', () => {
  const some = (settings = {}) => watch({ settings: { sponsorblock_enabled: true, ...settings }, answers: { 'GET /api/sponsorblock/x': () => [{ category: 'sponsor', segment: [10, 40] }, { category: 'intro', segment: [50, 60] }, { category: 'sponsor', segment: [70, 80], actionType: 'mute' }] } })
  it('are skipped, which can be undone', async () => {
    const s = await some({ sponsorblock_categories: 'sponsor' }); s.media.ready(); await screen.findByText('1 segment to skip, 30 s'); s.media.run(10); expect(s.media.el().currentTime).toBe(40); expect(await screen.findByText('Skipped: sponsor')).toBeInTheDocument(); expect(screen.getByText('1 of 1 skipped, saving 30 s')).toBeInTheDocument()
    await userEvent.click(button('Undo')); expect(s.media.el().currentTime).toBe(10); s.media.run(5); expect(s.media.el().currentTime).toBe(15); s.media.el().currentTime = 49.9; s.media.run(1); expect(s.media.el().currentTime).toBeCloseTo(50.9)
  })
  it('can be switched off and listed', async () => {
    const s = await some(); s.media.ready(); await userEvent.click(await screen.findByRole('button', { name: 'Show list' })); await userEvent.click(button('0:10 to 0:40')); expect(s.media.el().currentTime).toBe(10); await userEvent.click(button('Skipping is on')); expect(await screen.findByText('3 segments, not skipped')).toBeInTheDocument(); expect(s.sent('PUT', '/api/settings')[0]!.body).toEqual({ sponsorblock_enabled: false })
  })
  it('are not asked for when switched off', async () => { const s = await watch(); s.media.ready(); await settle(); expect(s.sent('GET', '/api/sponsorblock/x')).toEqual([]) })
})

describe('playing a playlist', () => {
  const start = (settings = {}) => watch({ hash: list.list, playlists: list.playlists, settings, videos: [video('x'), video('g', { ghost: true }), video('y')] })
  it('goes to the next video, over deleted ones, with the same element', async () => {
    const s = await start(); s.media.ready(); s.media.run(20); const before = s.media.el(); await userEvent.click(await screen.findByRole('button', { name: 'Next video' })); expect(location.hash).toBe('#watch/y?list=p1'); await waitFor(() => expect(s.media.el().getAttribute('src')).toContain('/y%20')); expect(s.media.el()).toBe(before); expect(s.saved()).toEqual([20])
    expect(screen.queryByRole('button', { name: 'Next video' })).toBeNull(); await userEvent.click(button('Previous video')); expect(location.hash).toBe('#watch/x?list=p1')
  })
  it('goes on with Shift and arrow right', async () => { const s = await start(); s.media.ready(); await screen.findByRole('button', { name: 'Next video' }); press('ArrowRight', { shiftKey: true }); expect(location.hash).toBe('#watch/y?list=p1') })
  it('counts down at the end, which can be stopped', async () => {
    const s = await start({ playlist_countdown: 2 }); s.media.ready(); await screen.findByRole('button', { name: 'Next video' }); act(() => s.media.end()); expect(await screen.findByRole('alertdialog')).toHaveTextContent('2Next: Title of y'); await userEvent.click(button('Cancel')); expect(screen.queryByRole('alertdialog')).toBeNull(); await settle(50); expect(location.hash).toBe('#watch/x?list=p1')
    act(() => s.media.end()); await waitFor(() => expect(location.hash).toBe('#watch/y?list=p1'), { timeout: 3000 })
  })
  it('goes on at once without countdown', async () => { const s = await start({ playlist_countdown: 0 }); s.media.ready(); await screen.findByRole('button', { name: 'Next video' }); act(() => s.media.end()); await waitFor(() => expect(location.hash).toBe('#watch/y?list=p1')) })
})

describe('lock screen', () => {
  const session = () => { const does: Record<string, ((d: object) => void) | null> = {}, s = { metadata: null as { title: string; artist: string; artwork: { src: string }[] } | null, playbackState: 'none', does, setActionHandler: (n: string, f: never) => { does[n] = f }, setPositionState: vi.fn() }; Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: s }); vi.stubGlobal('MediaMetadata', class { constructor(init: object) { Object.assign(this, init) } }); return s }
  afterEach(() => { delete (navigator as { mediaSession?: unknown }).mediaSession })
  it('shows and controls the video, and is cleared afterwards', async () => {
    const m = session(), s = await watch(); s.media.ready(); await waitFor(() => expect(m.playbackState).toBe('playing')); expect(m.metadata).toMatchObject({ title: 'Title of x', artist: 'Slow Rails' }); expect(m.metadata!.artwork[0]!.src).toMatch(/^http.*\/api\/videos\/x\/thumb$/)
    const at = (n: string, d = {}) => { m.does[n]!(d); return s.media.el().currentTime }; expect([at('seekforward'), at('seekbackward', { seekOffset: 4 }), at('seekto', { seekTime: 9999 })]).toEqual([10, 6, 600]); expect(m.setPositionState).toHaveBeenLastCalledWith({ duration: 600, playbackRate: 1, position: 600 }); expect(m.does.nexttrack).toBeNull()
    act(() => m.does.pause!({})); expect(m.playbackState).toBe('paused'); location.hash = '#rejected'; await waitFor(() => expect(m.metadata).toBeNull()); expect(m.playbackState).toBe('none')
  })
  /** A picture as the server gives it: this kind, this large. */
  const picture = (type: string, width: number, height: number) => { vi.stubGlobal('createImageBitmap', () => Promise.resolve({ width, height, close: () => {} })); return { answers: { 'GET /api/videos/x/thumb': () => new Response('x', { headers: { 'Content-Type': type } }) } } }
  type Art = { src: string; sizes?: string; type?: string }
  it('says how large the picture is and of which kind: without that a phone may leave it out', async () => {
    const m = session(), s = await watch(picture('image/jpeg', 640, 360)); s.media.ready()
    await waitFor(() => expect((m.metadata!.artwork[0] as Art).sizes).toBe('640x360')); const art = m.metadata!.artwork[0] as Art; expect(art.type).toBe('image/jpeg'); expect(art.src).toMatch(/\/api\/videos\/x\/thumb$/)
  })
  it('makes a JPEG of a kind that not every phone shows', async () => {
    const m = session(), drawn = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: drawn } as never); vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,eA==')
    const s = await watch(picture('image/webp', 1280, 720)); s.media.ready(); await waitFor(() => expect(m.metadata!.artwork[0]).toEqual({ src: 'data:image/jpeg;base64,eA==', sizes: '640x360', type: 'image/jpeg' })); expect(drawn.mock.calls[0]!.slice(1)).toEqual([0, 0, 640, 360])
  })
  it('tells it again when it begins to play, and does not wipe it when the next video becomes known', async () => {
    const m = session(), told: (object | null)[] = []; let is: object | null = null; Object.defineProperty(m, 'metadata', { configurable: true, get: () => is, set: v => { is = v; told.push(v) } })
    const s = await watch(); const before = told.length; expect(before).toBeGreaterThan(0); s.media.ready(); await waitFor(() => expect(m.playbackState).toBe('playing')); expect(told.length).toBeGreaterThan(before); expect(told).not.toContain(null)
  })
})
