/** Moving the subtitles of a film by hand while it plays. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { film } from './film'
import { fakeMedia } from './media'
import type { Film } from '../src/films/source'

const button = (name: string | RegExp) => screen.getAllByRole('button', { name })[0]!
const sub = (key: string, lang: string, more: object = {}) => ({ key, lang, title: '', kind: '', by: 0, speed: '' as const, ...more })
interface Line { startTime: number; endTime: number; text: string }
const line = (startTime: number, endTime: number, text: string): Line => ({ startTime, endTime, text })
class Texts extends EventTarget { kind = 'subtitles'; mode = 'disabled'; activeCues = []; cues: Line[] | null = null; constructor(public language: string) { super() } }
let sent: [string, unknown][] = [], refuse = false, texts: Texts[] = []
beforeEach(() => {
  vi.resetModules(); localStorage.clear(); sent = []; refuse = false; HTMLMediaElement.prototype.canPlayType = () => 'maybe'
  texts = [new Texts('nl'), new Texts('en')]; texts[0]!.cues = [line(1, 2, 'Hallo'), line(100, 104, 'Dag')]; texts[1]!.cues = [line(1, 2, 'Hello')]
  Object.defineProperty(HTMLMediaElement.prototype, 'textTracks', { configurable: true, get: () => texts })
  Object.defineProperty(HTMLTrackElement.prototype, 'track', { configurable: true, get(this: HTMLElement) { return texts.find(t => t.language === this.getAttribute('srclang')) } })
  vi.stubGlobal('fetch', async (url: string, how: RequestInit = {}) => { if (how.method === 'PUT' && url.includes('/subtitles/')) { sent.push([url, JSON.parse(String(how.body))]); if (refuse) return new Response('{"error":"No"}', { status: 500 }) } return new Response(url.endsWith('.vtt') ? 'WEBVTT' : String(how.body ?? '{}')) })
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); delete (HTMLMediaElement.prototype as { textTracks?: unknown }).textTracks })

const NL = [sub('b1', 'nl')], BOTH = [...NL, sub('b2', 'en')]
async function play(f: Partial<Film> = {}, more: object = {}) {
  const media = fakeMedia(5400), { Player } = await import('../src/player/Player'), { Playback } = await import('../src/player/playback'), { asVideo, filmSource } = await import('../src/films/source'), { settings } = await import('../src/data/library')
  settings.value = { player_mode: 'custom', autoplay: true, show_subtitles: true, subtitle_lang: 'nl', ...more }
  const it_ = film({ subtitles: BOTH, ...f }), p = new Playback(), shown = render(<Player p={p} video={asVideo(it_, filmSource(it_, 'tab123', { file: () => true, stream: () => true, hdr: false }))} />); await waitFor(() => expect(media.el().getAttribute('src')).toBeTruthy()); media.ready()
  return { media, p, shown, settings }
}
const at = (n = 0) => texts[n]!.cues!.map(c => [c.startTime, c.endTime])
const openPanel = async () => { await userEvent.click(button('Subtitles')); await userEvent.click(within(screen.getByRole('menu')).getByText('Timing')); return screen.findByRole('group', { name: 'Timing of the subtitles' }) }
const tap = async (name: string, n = 1) => { for (let i = 0; i < n; i++) await userEvent.click(button(name)) }

describe('the lines', () => {
  it('later and earlier, always from where they were', async () => {
    const { fitCues } = await import('../src/player/shift'), cues = [line(1, 2, 'a'), line(100, 104, 'b')], now = () => cues.map(c => [c.startTime, c.endTime])
    fitCues(cues, { by: 2.5, speed: '' }); expect(now()).toEqual([[3.5, 4.5], [102.5, 106.5]]); fitCues(cues, { by: 2.5, speed: '' }); expect(now()).toEqual([[3.5, 4.5], [102.5, 106.5]])
    fitCues(cues, { by: 0, speed: 'slower' }); expect(cues[1]!.startTime).toBeCloseTo(100 * 25 / 24); fitCues(cues, { by: 1, speed: 'faster' }); expect(cues[1]!.endTime).toBeCloseTo(104 * 24 / 25 + 1); fitCues(cues, { by: 0, speed: '' }); expect(now()).toEqual([[1, 2], [100, 104]])
  })
  it('one that would come before the beginning is not there', async () => { const { fitCues } = await import('../src/player/shift'), cues = [line(1, 2, 'a'), line(3, 6, 'b')]; fitCues(cues, { by: -4, speed: '' }); expect(cues.map(c => [c.startTime, c.endTime])).toEqual([[0, 0], [0, 2]]) })
  it('come moved already when somebody did that before', async () => { await play({ subtitles: [sub('b1', 'nl', { by: -.5, speed: '' }), sub('b2', 'en')] }); await waitFor(() => expect(at()).toEqual([[.5, 1.5], [99.5, 103.5]])); expect(at(1)).toEqual([[1, 2]]); expect(sent).toEqual([]) })
  it('also when they are read later than the film', async () => {
    const all = texts[0]!.cues; texts[0]!.cues = null; const s = await play({ subtitles: [sub('b1', 'nl', { by: 2 })] }), el = s.media.el().querySelector('track')!; texts[0]!.cues = all; act(() => { el.dispatchEvent(new Event('load')) }); expect(at()).toEqual([[3, 4], [102, 106]])
  })
})

describe('the panel', () => {
  it('moves them while the film plays, and says how far', async () => {
    await play(); const panel = await openPanel(); expect(panel).toHaveTextContent('As they came'); await tap('Later', 6); expect(panel).toHaveTextContent('1.5 s later'); expect(at()).toEqual([[2.5, 3.5], [101.5, 105.5]]); await tap('Earlier', 7); expect(panel).toHaveTextContent('0.25 s earlier'); expect(at(1)).toEqual([[1, 2]])
  })
  it('is saved once, a moment after the last tap', async () => { await play(); await openPanel(); await tap('Later', 4); expect(sent).toEqual([]); await waitFor(() => expect(sent).toEqual([['/api/films/f1/subtitles/b1', { by: 1, speed: '' }]]), { timeout: 2000 }) })
  it('at once when one leaves the film', async () => { const s = await play(); await openPanel(); await tap('Later'); s.shown.unmount(); await waitFor(() => expect(sent).toEqual([['/api/films/f1/subtitles/b1', { by: .25, speed: '' }]])) })
  it('says so when it can not be kept', async () => { const s = await play(); refuse = true; const { messages } = await import('../src/ui/Toast'); await openPanel(); await tap('Later'); await waitFor(() => expect(sent).toHaveLength(1), { timeout: 2000 }); await waitFor(() => expect(messages.value.map(t => t.text)).toContain('The times of the subtitles could not be kept.')); expect(at()[0]).toEqual([1.25, 2.25]); void s })
  it('the speed, and back to how they came', async () => {
    await play(); const panel = await openPanel(); await userEvent.click(within(panel).getByRole('button', { name: 'Speed of the subtitles: normal' })); await userEvent.click(within(panel).getByText('4% slower')); expect(at()[1]![0]).toBeCloseTo(100 * 25 / 24); await tap('Later')
    await userEvent.click(within(panel).getByRole('button', { name: 'As they came' })); expect(at()).toEqual([[1, 2], [100, 104]]); expect(panel).toHaveTextContent('As they came'); await waitFor(() => expect(sent.at(-1)![1]).toEqual({ by: 0, speed: '' }), { timeout: 2000 })
  })
  it('holding goes on in whole seconds', async () => {
    await play(); await openPanel(); vi.useFakeTimers(); const later = button('Later'); fireEvent.pointerDown(later); act(() => { vi.advanceTimersByTime(1500) }); fireEvent.pointerUp(later); fireEvent.click(later); const by = texts[0]!.cues![0]!.startTime - 1; expect(by).toBeGreaterThanOrEqual(5); expect(by % 1).toBe(0); act(() => { vi.advanceTimersByTime(3000) }); expect(texts[0]!.cues![0]!.startTime - 1).toBe(by)
  })
  it('not further than ten minutes', async () => { await play({ subtitles: [sub('b1', 'nl', { by: 599.9 })] }); const panel = await openPanel(); await tap('Later', 2); expect(panel).toHaveTextContent('600 s later') })
  it('with the keys too, also without the panel', async () => { await play(); fireEvent.keyDown(document, { key: ']' }); fireEvent.keyDown(document, { key: ']' }); expect(at()[0]).toEqual([1.5, 2.5]); fireEvent.keyDown(document, { key: '[' }); expect(at()[0]).toEqual([1.25, 2.25]); expect(await screen.findByRole('group', { name: 'Timing of the subtitles' })).toHaveTextContent('0.25 s later') })
  it('closes with Done, with Escape, and when the subtitles are turned off', async () => {
    const s = await play(), there = () => screen.queryByRole('group', { name: 'Timing of the subtitles' }); await openPanel(); await tap('Done'); expect(there()).toBeNull(); const panel = await openPanel(); fireEvent.keyDown(panel, { key: 'Escape' }); expect(there()).toBeNull()
    await openPanel(); act(() => { s.p.setSubtitles(false) }); await waitFor(() => expect(there()).toBeNull())
  })
  it('using it does not bring the controls back over the line one looks at', async () => {
    const s = await play(); await openPanel(); vi.useFakeTimers(); act(() => { s.p.playing.value = false }); act(() => { s.p.playing.value = true }); act(() => { vi.advanceTimersByTime(3100) }); const player = document.querySelector('.player')!; expect(player).toHaveClass('idle')
    fireEvent.focusIn(button('Later')); expect(player).toHaveClass('idle'); fireEvent.focusIn(button('Fullscreen')); expect(player).not.toHaveClass('idle')
  })
  it('stays while the film plays on, and a tap on it does not pause', async () => { const s = await play(); const panel = await openPanel(); fireEvent.click(panel); expect(s.p.playing.value).toBe(!s.media.el().paused); expect(panel.closest('.pc')).toBeTruthy() })
})

describe('where it stands', () => {
  it('with one language as well', async () => { await play({ subtitles: NL }); await userEvent.click(button('Subtitles')); const menu = screen.getByRole('menu'); within(menu).getByText('Off'); within(menu).getByText('Timing') })
  it('not while there are no subtitles on', async () => { await play({}, { show_subtitles: false }); await userEvent.click(button('Subtitles')); expect(within(screen.getByRole('menu')).queryByText('Timing')).toBeNull() })
  it('in the one menu of a small player', async () => { await play(); await userEvent.click(button('Video options')); await userEvent.click(within(screen.getByRole('menu')).getByText('Subtitles')); await userEvent.click(within(screen.getByRole('menu')).getByText('Timing')); await screen.findByRole('group', { name: 'Timing of the subtitles' }) })
  it('not for a video of YouTube, which has its own', async () => {
    const { languages } = await import('../src/player/choices'), { Playback } = await import('../src/player/playback'), { settings } = await import('../src/data/library'); settings.value = { show_subtitles: true, subtitle_lang: 'nl' }; const p = new Playback(); p.tracks.value = [{ lang: 'nl', url: '/nl.vtt' }]; expect(languages(p).map(i => i.label)).toEqual(['Off', 'Dutch'])
  })
  it('a language that comes later keeps its own', async () => { const s = await play(); await openPanel(); await tap('Later', 2); act(() => { s.p.setSubtitles('en') }); await waitFor(() => expect(screen.getByRole('group', { name: 'Timing of the subtitles' })).toHaveTextContent('As they came')); await tap('Earlier'); expect(at(1)).toEqual([[.75, 1.75]]); await waitFor(() => expect(sent).toEqual([['/api/films/f1/subtitles/b1', { by: .5, speed: '' }], ['/api/films/f1/subtitles/b2', { by: -.25, speed: '' }]]), { timeout: 2500 }) })
})
