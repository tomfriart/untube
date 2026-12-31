/** What a seat gives to the player of who watches along. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { settings } from '../src/data/library'
import { shown, type OfFilm, type OfVideo } from '../src/together/source'

const PATH = '/together/CODE/SEAT'
const boat: OfVideo = { id: 'boat', kind: 'video', title: 'The boat', duration: 600, of: 'Harbour Workshop', height: 1080, codec: 'h264', subtitles: [{ key: 'en', lang: 'en', default: true }], mine: true }
const night: OfFilm = { id: 'f1', kind: 'film', title: 'The night train', duration: 5400, box: 'mkv', picture: { codec: 'h264', width: 1920, height: 1080, depth: 8, hdr: false, dolby: 0, says: 'avc1.640028' }, sounds: [{ n: 0, codec: 'aac', channels: 2, lang: 'en', title: '', says: 'mp4a.40.2' }], chapters: [], subtitles: [{ key: 'b0', lang: 'nl', title: '', kind: '', by: 1.5, speed: '' }], sizes: [1080, 720], copies: true, chip: false, mine: true }
let sent: { path: string; method: string; body: unknown }[]
beforeEach(() => { sent = []; settings.value = {}; vi.stubGlobal('fetch', (path: string, how: RequestInit = {}) => { sent.push({ path, method: how.method ?? 'GET', body: how.body ? JSON.parse(how.body as string) : undefined }); return Promise.resolve(new Response('{}')) }) })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
const can = (types: RegExp) => vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation(t => types.test(t) ? 'probably' : '')

describe('a video of the library', () => {
  it('comes from the seat, from where the others are', () => {
    const v = shown(boat, PATH, false, 77.5), s = v.source!; expect([v.id, v.title, v.channel_name, v.duration, v.time]).toEqual(['boat', 'The boat', 'Harbour Workshop', 600, 77.5])
    expect([s.first(), s.qualities().map(q => q[0])]).toEqual(['original', ['original', '720', '480', '360']]); expect(s.at('original', 0, 0)).toEqual({ url: `${PATH}/boat/file`, stream: false }); expect(s.at('480', 0, 0)).toEqual({ url: `${PATH}/boat/480/index.m3u8`, stream: true })
    expect([s.poster, s.tracks]).toEqual([`${PATH}/boat/picture`, [{ lang: 'en', url: `${PATH}/boat/subtitles/en.vtt` }]]); expect([s.made!('original', 0), s.made!('480', 0)]).toEqual([0, 480]); expect(s.moved).toBeUndefined()
  })
  it('in the size that somebody always wants', () => { settings.value = { playback_quality: '480' }; expect(shown(boat, PATH, false, 0).source!.first()).toBe('480') })
  it('converted where the browser can not show it, and once more when it turns out so', () => {
    can(/avc1/); const s = shown({ ...boat, codec: 'av1' }, PATH, true, 0).source!; expect([s.first(), s.qualities().map(q => q[0])]).toEqual(['1080', ['1080', '720', '480', '360']])
    const h = shown(boat, PATH, true, 0).source!; expect(h.worse('original')).toBe('1080'); expect(h.qualities().map(q => q[0])).toEqual(['1080', '720', '480', '360']); expect(h.worse('1080')).toBeNull()
  })
  it('keeps how far one is only for who has it too', () => {
    shown(boat, PATH, false, 0).source!.keep(42, 600); expect(sent).toEqual([{ path: '/api/progress/boat', method: 'PUT', body: { time: 42 } }]); sent = []
    shown({ ...boat, mine: false }, PATH, false, 0).source!.keep(42, 600); shown(boat, PATH, true, 0).source!.keep(42, 600); expect(sent).toEqual([])
  })
  it('counts as watched time of who uses UnTube, never of a guest', () => { expect(shown(boat, PATH, false, 0).source!.counts).toBe(true); expect(shown(boat, PATH, true, 0).source!.counts).toBe(false) })
  it('says when it is not needed any more', () => { shown(boat, PATH, true, 0).source!.stop(); expect(sent).toEqual([{ path: `${PATH}/boat/stop`, method: 'POST', body: {} }]) })
})

describe('a film', () => {
  it('comes from the seat, the way that fits this browser', () => {
    can(/^$/); vi.stubGlobal('MediaSource', { isTypeSupported: () => true }); const v = shown(night, PATH, true, 1200), s = v.source!; expect([v.id, v.time, s.first()]).toEqual(['f1', 1200, 'original'])
    expect(s.at('original', 0, 1200).url).toMatch(/^\/together\/CODE\/SEAT\/f1\/[0-9a-z]{8,12}\/0-0\/index\.m3u8\?from=1200$/); expect(s.at('720', 0, 0).url).toMatch(/\/720-0\/index\.m3u8/); expect([s.poster, s.tracks[0]!.url, s.tracks[0]!.fit]).toEqual([`${PATH}/f1/picture`, `${PATH}/f1/subtitles/b0.vtt`, { by: 1.5, speed: '' }])
  })
  it('as it is, where the browser plays the file', () => { can(/mp4/); expect(shown({ ...night, box: 'mp4' }, PATH, true, 0).source!.at('original', 0, 0)).toEqual({ url: `${PATH}/f1/file`, stream: false }) })
  it('keeps no times of subtitles, and how far one is only for who has it too', () => {
    const own = shown(night, PATH, false, 0).source!, other = shown({ ...night, mine: false }, PATH, false, 0).source!; expect([own.moved, other.moved]).toEqual([undefined, undefined]); own.keep(100, 5400); expect(sent[0]).toMatchObject({ path: '/api/films/f1/progress', body: { time: 100, duration: 5400 } }); sent = []; other.keep(100, 5400); expect(sent).toEqual([])
    own.stop(); expect(sent[0]!.path).toBe(`${PATH}/f1/stop`)
  })
})
