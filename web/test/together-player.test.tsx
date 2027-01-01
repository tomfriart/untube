/** What is different in the player when it goes along with that of somebody else. */
import { fireEvent, render, screen } from '@testing-library/preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { settings } from '../src/data/library'
import { asVideo } from '../src/films/source'
import { Playback, type Source } from '../src/player/playback'
import { Player } from '../src/player/Player'
import { fakeMedia } from './media'

const SOURCE: Source = { qualities: () => [['original', '1080p, original'], ['720', '720p']], first: () => 'original', sounds: [], tracks: [{ lang: 'en', url: '/x.vtt', key: 'x', fit: { by: 0, speed: '' } }], chapters: [], skips: [{ kind: 'intro', from: 0, to: 30 }] as never, at: () => ({ url: '/together/C/S/boat/file', stream: false }), worse: () => null, keep: vi.fn(), stop: () => {}, counts: false }
let media: ReturnType<typeof fakeMedia>, p: Playback, heard: string[], asked: string[]
const show = (led: boolean, more: Partial<Source> = {}, time = 5) => {
  p = new Playback(); p.led.value = led; heard = []; p.tied = { paused: () => heard.push('paused'), played: () => heard.push('played'), jumped: () => heard.push('jumped'), ready: () => heard.push('ready') }
  render(<Player p={p} video={asVideo({ id: 'boat', title: 'The boat', duration: 600, time }, { ...SOURCE, ...more })} over={<b>Robin paused</b>} />)
}
const key = (k: string) => fireEvent.keyDown(document.body, { key: k })
beforeEach(() => { asked = []; vi.stubGlobal('fetch', (path: string) => { asked.push(path); return Promise.resolve(new Response('[]')) }); media = fakeMedia(); settings.value = { player_mode: 'default', playback_rate: 2, autoplay: true, loop_video: true, show_subtitles: true, volume: 1 } })
afterEach(() => { vi.unstubAllGlobals() })

describe('a player that is led', () => {
  it('does not begin by itself, and is where it was told to be', () => { show(true, {}, 1.5); expect(media.el().autoplay).toBe(false); media.ready(); expect([media.el().paused, media.el().currentTime]).toEqual([true, 1.5]); expect(heard).toContain('ready') })
  it('one that is not begins as always', () => { show(false); media.ready(); expect([media.el().paused, media.el().autoplay]).toEqual([false, true]) })
  it('has the controls of UnTube, whatever somebody chose', () => { show(true); expect(media.el().controls).toBe(false); expect(document.querySelector('.controls')).toBeTruthy() })
  it('goes as fast as it is told, and has no menu for that', () => {
    show(true); expect(media.el().playbackRate).toBe(1); expect(screen.queryByRole('button', { name: /^Speed/ })).toBeNull(); media.el().playbackRate = 1.05; expect(p.rate.value).toBe(1); key('>'); expect(media.el().playbackRate).toBe(1.05)
    fireEvent.click(screen.getByRole('button', { name: 'Video options' })); expect(screen.queryByRole('menuitem', { name: /Speed/ })).toBeNull(); expect(screen.getByRole('menuitem', { name: /Quality/ })).toBeTruthy()
  })
  it('does not begin anew at the end, and skips no intro by itself', () => { show(true); expect(media.el().loop).toBe(false); media.ready(); void media.el().play(); media.run(3); expect(p.intro.now.value).toBeNull() })
  it('says what happens to it', () => { show(true); media.ready(); heard = []; void media.el().play(); media.el().currentTime = 50; media.el().pause(); expect(heard).toEqual(['played', 'jumped', 'paused']) })
  it('has something over its picture', () => { show(true); expect(screen.getByText('Robin paused').closest('.player')).toBeTruthy() })
  it('offers no times of subtitles that can not be kept', () => { show(true); fireEvent.click(screen.getByRole('button', { name: 'Subtitles' })); expect(screen.getByRole('menuitemradio', { name: 'English' })).toBeTruthy(); expect(screen.queryByRole('menuitem', { name: 'Timing' })).toBeNull(); key(']'); expect(p.timing.value).toBe(false) })
  it('does not show the picture: it goes on in another size', () => {
    const at = vi.fn(SOURCE.at); vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe'); p = new Playback(); p.led.value = true
    render(<Player p={p} video={{ ...asVideo({ id: 'boat', title: 'The boat', duration: 600, time: 5 }, { ...SOURCE, at, worse: q => q === 'original' ? '720' : null }), codec: 'av1' }} />); media.blind(true); media.ready(); expect(p.quality.value).toBe('720'); expect(at).toHaveBeenLastCalledWith('720', 0, 5)
  })
})

describe('what is not up to who watches', () => {
  const no = () => { const tried: string[] = []; p.may = what => { tried.push(what); return false }; return tried }
  it('playing, pausing and jumping, however one tries', () => {
    show(true); media.ready(); const tried = no(); key('k'); expect(media.el().paused).toBe(true); void media.el().play(); key('k'); key('j'); key('5'); p.playFrom(100); expect([media.el().paused, media.el().currentTime]).toEqual([false, 5]); expect(tried).toEqual(['play', 'pause', 'jump', 'jump', 'jump', 'play'])
  })
  it.each([['may not', false, [], 5], ['may: the others hear of it once', true, ['jumped'], 300]])('dragging along the line, for who %s', (_, may, told, end) => {
    show(true); media.ready(); p.may = () => may; heard = []; const bar = screen.getByRole('slider', { name: 'Position' }); vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 600, width: 600 } as DOMRect)
    const at = (type: string, x: number) => fireEvent(bar, Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX: x, button: 0, pointerId: 1, pointerType: 'touch' }))
    at('pointerdown', 50); at('pointermove', 90); at('pointermove', 300); expect(media.el().currentTime).toBe(5); at('pointerup', 300); expect([media.el().currentTime, heard]).toEqual([end, told])
  })
  it('another quality is', () => { show(true); media.ready(); const tried = no(); void media.el().play(); p.setQuality('720'); media.ready(); expect([p.quality.value, media.el().paused, media.el().currentTime, tried]).toEqual(['720', false, 5, []]) })
})

it('is not ready while another video is on its way', () => {
  p = new Playback(); const video = asVideo({ id: 'boat', title: 'The boat', duration: 600, time: 0 }, SOURCE), { rerender } = render(<Player p={p} video={video} />); media.ready(); expect(p.ready).toBe(true)
  rerender(<Player p={p} video={video} leaving />); expect(p.ready).toBe(false); rerender(<Player p={p} video={{ ...video, id: 'kite' }} />); media.ready(); expect(p.ready).toBe(true)
})
