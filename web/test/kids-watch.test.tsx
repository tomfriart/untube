import { act, fireEvent, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FILMS, hill, openKids, time } from './kids'
import { refuse } from './library'
import { fakeMedia } from './media'

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (...names: (string | RegExp)[]) => { for (const n of names) await userEvent.click(await button(n)) }
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const clock = () => vi.useFakeTimers({ shouldAdvanceTime: true })
beforeEach(() => { sessionStorage.clear() })

describe('watching', () => {
  const media = () => fakeMedia()
  const told = (s: Awaited<ReturnType<typeof openKids>>) => s.sent('POST', '/api/kids/playing').map(c => c.body)
  const watch = async (s = openKids()) => { const m = media(), k = await s; await press('Watch The night train'); await waitFor(() => expect(m.el()).not.toBeNull()); await act(() => m.ready()); return { m, k } }

  it('a tap plays the file from where it was left', async () => {
    const { m, k } = await watch(); expect(m.el().getAttribute('src')).toBe('/media/Slow%20Rails/train.mp4'); expect([m.el().currentTime, m.el().paused]).toEqual([120, false]); expect(told(k)).toEqual([{ video: 'train', time: 120, seconds: 0 }]); expect(location.hash).toBe('#watch/train')
  })
  it('the file is shorter than was said: watched again it starts at the beginning, not at its end', async () => {
    const m = fakeMedia(121); await openKids(); await press('Watch The night train'); await waitFor(() => expect(m.el()).not.toBeNull()); await act(() => m.ready()); expect([m.el().currentTime, m.el().paused]).toEqual([0, false])
  })
  it('says every ten seconds how long it played', async () => {
    const { m, k } = await watch(); await act(() => m.run(21)); expect(told(k).slice(1)).toEqual([{ video: 'train', time: 130, seconds: 10 }, { video: 'train', time: 140, seconds: 10 }])
    await press('Pause'); expect(told(k).at(-1)).toEqual({ video: 'train', time: 141, seconds: 1 })
  })
  it('what could not be said is said later', async () => {
    let down = true; const { m, k } = await watch(openKids(hill(), { answers: { 'POST /api/kids/playing': () => down ? refuse(502, {}) : { time: time(30), goes_on: true, sign: 'one' } } })); await act(() => m.run(10)); await act(() => new Promise(r => setTimeout(r, 20))); down = false; await act(() => m.run(10)); expect(told(k).at(-1)).toMatchObject({ seconds: 20 })
  })
  it.each([['on a tablet', false], ['on a phone on its side', true]])('a tap on the picture only shows the buttons, %s', async (_, low) => {
    clock(); const plain = matchMedia('(min-width: 1px)'), m_ = vi.spyOn(window, 'matchMedia').mockImplementation(media => ({ ...plain, media, matches: low && media.includes('max-height'), addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList); const { m } = await watch(), quiet = () => !!document.querySelector('.viewing.quiet')
    await later(3100); expect(quiet()).toBe(true); for (let i = 0; i < 3; i++) { fireEvent.pointerDown(m.el()); fireEvent.click(m.el()); await later(100); expect([quiet(), m.el().paused]).toEqual([false, false]) }
    await later(3100); expect(quiet()).toBe(true); m_.mockRestore()
  })
  it('pause and play, with the button and the space bar', async () => {
    const { m } = await watch(); await press('Pause'); expect(m.el().paused).toBe(true); await press('Play'); expect(m.el().paused).toBe(false); (document.activeElement as HTMLElement).blur(); await userEvent.keyboard(' '); expect(m.el().paused).toBe(true); await userEvent.keyboard(' '); expect(m.el().paused).toBe(false)
  })
  it('home, and Back does the same', async () => {
    const { m, k } = await watch(); await act(() => m.run(3)); await press('Back to all videos'); await button('Next video'); expect(document.querySelector('video')).toBeNull(); expect(told(k).at(-1)).toEqual({ video: 'train', time: 123, seconds: 3 }); expect(k.sent('GET', '/api/kids')).toHaveLength(2)
    await press('Watch The night train'); await waitFor(() => expect(m.el()).not.toBeNull()); await act(async () => { history.back(); await new Promise(r => setTimeout(r, 50)) }); await waitFor(() => expect(document.querySelector('video')).toBeNull())
  })
  it('the figure stands where the video is, and moves it', async () => {
    const { m } = await watch(), path = screen.getByRole('slider', { name: 'How far the video is' }); expect(path).toHaveAttribute('aria-valuenow', '120'); expect(path).toHaveAttribute('aria-valuetext', '2 of 10 minutes')
    path.focus(); await userEvent.keyboard('{ArrowRight}'); expect(m.el().currentTime).toBe(130); await userEvent.keyboard('{ArrowLeft}{ArrowLeft}'); expect(m.el().currentTime).toBe(110)
    path.getBoundingClientRect = () => ({ left: 100, width: 200 }) as DOMRect; fireEvent.pointerDown(path, { clientX: 150, button: 0, pointerId: 1 }); fireEvent.pointerMove(path, { clientX: 200, pointerId: 1 }); expect(m.el().currentTime).toBe(110); fireEvent.pointerUp(path, { clientX: 200, pointerId: 1 }); expect(m.el().currentTime).toBe(300)
  })
  it('the time is over: it stops and becomes night', async () => {
    const { m, k } = await watch(); k.now.hill = hill({ sign: 'two', time: time(0), videos: [] }); await act(() => m.run(10)); expect(document.querySelector('video')).not.toBeNull() // the last one may end
    k.now.goes_on = false; await act(() => m.run(10)); await screen.findByRole('heading', { name: 'All done for today' }); expect(document.querySelector('video')).toBeNull(); expect(location.hash).toBe('#feed')
  })
  it('it is over while it is paused', async () => { clock(); const { k } = await watch(); await press('Pause'); k.now.hill = hill({ sign: 'two', time: time(0), videos: [] }); k.now.goes_on = false; await later(16_000); await screen.findByRole('heading', { name: 'All done for today' }); expect(k.sent('GET', '/api/kids/now').at(-1)!.query).toEqual({ video: 'train' }) })
  it('taken away while it plays: back to the others', async () => { const { m, k } = await watch(openKids(hill(), { answers: { 'POST /api/kids/playing': () => refuse(404, { error: 'Not found' }) } })); k.now.hill = hill({ sign: 'two', videos: FILMS.slice(1) }); await act(() => m.run(10)); await button(/^Watch What lives/) })
  it('at the end it goes home by itself', async () => { clock(); const { m, k } = await watch(); await act(() => m.end()); expect(told(k).at(-1)).toMatchObject({ time: 600 }); await later(3000); await button('Next video'); expect(document.querySelector('video')).toBeNull() })
  it('it ended, and another one was opened at once: that one stays', async () => {
    clock(); const { m } = await watch(); await act(() => m.end()); await press('Back to all videos', 'Watch The night train'); await waitFor(() => expect(m.el()).not.toBeNull()); await act(() => m.ready()); await later(3000)
    expect(document.querySelector('video')).not.toBeNull(); expect(location.hash).toBe('#watch/train')
  })
  it('it ended, and the child plays it again: it does not go home', async () => {
    clock(); const { m } = await watch(); await act(() => m.end()); await press('Play'); await later(3000); expect(document.querySelector('video')).not.toBeNull()
  })
  it('an answer from before it was opened does not close it', async () => {
    clock(); let asks = 0, answer = (_: unknown) => {}; const m = media(), slow = () => ++asks === 1 ? { time: time(40), goes_on: false, sign: 'one' } : asks === 2 ? new Promise(r => { answer = r }) : { time: time(40), goes_on: true, sign: 'one' }
    await openKids(hill(), { answers: { 'GET /api/kids/now': slow as never } }); await button('Watch The night train'); await later(31_000); expect(asks).toBe(2)
    await press('Watch The night train'); await waitFor(() => expect(m.el()).not.toBeNull()); await act(() => m.ready()); await act(async () => { answer({ time: time(40), goes_on: false, sign: 'one' }); await new Promise(r => setTimeout(r, 30)) })
    expect(document.querySelector('video')).not.toBeNull(); expect(location.hash).toBe('#watch/train')
  })
  it('passes over what sponsors paid for', async () => { const { m } = await watch(openKids(hill(), { answers: { 'GET /api/sponsorblock/train': () => [{ segment: [125, 200], category: 'sponsor', actionType: 'skip' }] } })); await act(async () => {}); await act(() => m.run(6)); expect(m.el().currentTime).toBeGreaterThanOrEqual(200) })
  it('does not play: says so, and again', async () => { const { m } = await watch(); await act(() => m.fail()); await screen.findByText('This video does not work.'); await press('Try again'); await act(() => m.ready()); expect(m.el().paused).toBe(false); expect(screen.queryByText('This video does not work.')).toBeNull() })
  it('an address of a video that is not there leads to the hill', async () => { await openKids(hill(), { hash: '#watch/other' }); await button('Watch The night train'); expect(location.hash).toBe('#feed') })
  it('loaded again while it played: it goes on', async () => { media(); await openKids(hill(), { hash: '#watch/kelp' }); await waitFor(() => expect(document.querySelector('video')).toHaveAttribute('src', '/media/Slow%20Rails/kelp.mp4')) })
})

