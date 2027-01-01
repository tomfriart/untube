/** A picture that this device does not show (AV1 on most iPads): the server converts it while it plays. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { openFinn, press as tap } from './finn'
import { film, hill, openKids } from './kids'
import { video } from './library'
import { fakeMedia } from './media'
import { settle, watch } from './watching'

const button = (name: string | RegExp) => screen.getAllByRole('button', { name })[0]!
/** What the browser says: it plays pieces, and of pictures all but these. */
const plays = (...not: string[]) => { HTMLMediaElement.prototype.canPlayType = t => not.some(n => t.includes(n)) ? '' : 'maybe' }
const src = (m: { el: () => HTMLVideoElement }) => m.el()?.getAttribute('src') ?? '', FILE = '/media/Slow%20Rails/x%20%231.mp4', MADE = '/api/hls/x/1080/index.m3u8'
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); plays('av01') })

describe('in the player', () => {
  it('starts converted when the device does not show it, in the size of the file', async () => {
    const s = await watch({ more: { codec: 'av1' }, videos: [video('x', { time: 90 })] }); expect(src(s.media)).toBe(MADE); s.media.ready(); expect([s.media.el().currentTime, s.media.el().paused]).toEqual([90, false])
    expect(screen.queryByRole('alert')).toBeNull(); location.hash = '#rejected'; await waitFor(() => expect(s.sent('POST', '/api/hls/x/1080/stop')).toHaveLength(1))
  })
  it.each([['av1', []], ['h264', ['av01']], ['', ['av01']], [undefined, ['av01']]])('plays the file itself where it can: %s', async (codec, not) => { plays(...not); const s = await watch({ more: { ...(codec !== undefined && { codec }) } }); expect(src(s.media)).toBe(FILE); s.media.ready(); await settle(); expect(src(s.media)).toBe(FILE) })
  it('offers every size but the file, and a smaller one changes no setting', async () => {
    const s = await watch({ more: { codec: 'av1' } }); s.media.ready(); await userEvent.click(button('Quality: 1080p')); expect(within(screen.getByRole('menu')).getAllByRole('menuitemradio').map(i => i.textContent)).toEqual(['Automatic1080p', '1080p', '720p', '480p', '360p'])
    await userEvent.click(within(screen.getByRole('menu')).getByText('480p')); await waitFor(() => expect(src(s.media)).toBe('/api/hls/x/480/index.m3u8')); await settle(); expect(s.sent('PUT', '/api/settings')).toEqual([])
  })
  it('the size one always wants stays', async () => { const s = await watch({ more: { codec: 'av1' }, settings: { playback_quality: '480' } }); expect(src(s.media)).toBe('/api/hls/x/480/index.m3u8') })
  it('a file that does not play after all goes on converted, at the same second', async () => {
    plays(); const s = await watch(); s.media.ready(); s.media.run(50); s.media.fail(); await waitFor(() => expect(src(s.media)).toBe(MADE)); s.media.ready(); expect([s.media.el().currentTime, s.media.el().paused]).toEqual([50, false]); expect(screen.queryByRole('alert')).toBeNull()
  })
  it('only its sound is there: converted too', async () => {
    plays(); const s = await watch({ more: { codec: 'av1' } }); expect(src(s.media)).toBe(FILE); s.media.blind(true); s.media.ready(); await waitFor(() => expect(src(s.media)).toBe(MADE))
  })
  it('converting does not work either: it says so, and tries the file again when asked', async () => {
    plays(); const s = await watch(); s.media.fail(); await waitFor(() => expect(src(s.media)).toBe(MADE)); s.media.fail(); expect(await screen.findByRole('alert')).toHaveTextContent('could not be played'); expect(screen.queryByRole('button', { name: /^Convert/ })).toBeNull()
    await userEvent.click(button('Try again')); expect(src(s.media)).toBe(FILE); expect(screen.queryByRole('alert')).toBeNull()
  })
  it('no connection is not the fault of the file', async () => {
    plays(); const s = await watch(); s.media.ready(); s.media.fail(2); await screen.findByRole('alert'); expect(src(s.media)).toBe(FILE); await userEvent.click(button('Convert to 720p')); await waitFor(() => expect(src(s.media)).toBe('/api/hls/x/720/index.m3u8'))
  })
})

describe('for a child', () => {
  const open = async (more: object = {}) => { const media = fakeMedia(), s = await openKids(hill({ videos: [film('train', 'The night train', 'UCa', { time: 120, ...more })] })); await tap('Watch The night train'); await waitFor(() => expect(src(media)).not.toBe('')); return Object.assign(s, { media }) }
  const MINE = '/media/Slow%20Rails/train.mp4', SMALL = '/api/hls/train/720/index.m3u8'
  it('starts converted when the tablet does not show it', async () => {
    const s = await open({ codec: 'av1' }); expect(src(s.media)).toBe(SMALL); await act(() => s.media.ready()); expect([s.media.el().currentTime, s.media.el().paused]).toEqual([120, false])
    await act(() => s.media.run(11)); expect(s.sent('POST', '/api/kids/playing').map(c => c.body)).toContainEqual({ video: 'train', time: 130, seconds: 10 }); await tap('Back to all videos'); await waitFor(() => expect(s.sent('POST', '/api/hls/train/720/stop')).toHaveLength(1))
  })
  it('plays the file itself where it can', async () => { plays(); const s = await open({ codec: 'av1' }); expect(src(s.media)).toBe(MINE); await act(() => s.media.ready()); expect(src(s.media)).toBe(MINE) })
  it('a file that does not play goes on converted, and only then it says that it does not work', async () => {
    const s = await open(); expect(src(s.media)).toBe(MINE); await act(() => s.media.fail()); await waitFor(() => expect(src(s.media)).toBe(SMALL)); expect(screen.queryByText('This video does not work.')).toBeNull()
    await act(() => s.media.fail()); await screen.findByText('This video does not work.'); await tap('Try again'); await waitFor(() => expect(src(s.media)).toBe(MINE))
  })
  it('only its sound is there: converted too', async () => { plays(); const s = await open({ codec: 'av1' }); s.media.blind(true); await act(() => s.media.ready()); await waitFor(() => expect(src(s.media)).toBe(SMALL)) })
})

describe('in the window for who looks after a child', () => {
  it('a file that does not play goes on converted, and closing it ends that', async () => {
    plays(); const media = fakeMedia(), s = await openFinn({ hash: '#child/4/videos', answers: { 'GET /api/children/4/videos': () => ({ videos: [{ id: 'a1', title: 'Night train', thumbnail: '', duration: 2300, channel: '', state: 'active', watched: false, file: 'a/a1.mp4' }] }) } })
    await tap('Watch Night train'); expect(src(media)).toBe('/media/a/a1.mp4'); media.fail(); await waitFor(() => expect(src(media)).toBe('/api/hls/a1/720/index.m3u8')); await tap('Close'); await waitFor(() => expect(s.sent('POST', '/api/hls/a1/720/stop')).toHaveLength(1))
  })
  it('what the file itself still says after that does not end it', async () => {
    plays(); const media = fakeMedia(); await openFinn({ hash: '#child/4/videos', answers: { 'GET /api/children/4/videos': () => ({ videos: [{ id: 'a1', title: 'Night train', thumbnail: '', duration: 2300, channel: '', state: 'active', watched: false, file: 'a/a1.mp4' }] }) } })
    await tap('Watch Night train'); const file = media.el(); media.blind(true); media.ready(); await waitFor(() => expect(src(media)).toBe('/api/hls/a1/720/index.m3u8'))
    file.dispatchEvent(new Event('error')); await act(async () => {}); expect(screen.queryByText('This video can not be played here.')).toBeNull(); expect(src(media)).toBe('/api/hls/a1/720/index.m3u8')
  })
})
