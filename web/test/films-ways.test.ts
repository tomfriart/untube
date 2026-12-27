/** How a film gets to the browser: the file itself, the same picture in pieces, or converted. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { film, H264, HEVC } from './film'
import { filmSource, wayFor, type Can, type Film } from '../src/films/source'

const aac = [{ n: 0, codec: 'aac', channels: 2, lang: 'en', title: '', says: 'mp4a.40.2' }]
/** A browser that plays these pictures. */
const plays = (codes: string[], hdr = false): Can => ({ file: t => codes.some(c => t.includes(c)), stream: t => codes.some(c => t.includes(c)), hdr })
const all = plays([H264, HEVC]), chrome = plays([H264])
afterEach(() => { vi.restoreAllMocks() })

describe('the way', () => {
  it.each<[string, Film, Can, string]>([
    ['an MP4 with plain sound', film({ box: 'mp4', sounds: aac }), chrome, 'file'],
    ['an MP4 without sound', film({ box: 'mp4', sounds: [] }), chrome, 'file'],
    ['an MP4 with Dolby sound: no browser would play the sound', film({ box: 'mp4' }), chrome, 'copy'],
    ['an MKV with H.264', film(), chrome, 'copy'],
    ['H.265 where that plays', film({ picture: { codec: 'hevc', says: HEVC, depth: 10 } }), all, 'copy'],
    ['H.265 where it does not', film({ picture: { codec: 'hevc', says: HEVC, depth: 10 } }), chrome, 'convert'],
    ['HDR on a screen that has it', film({ picture: { codec: 'hevc', says: HEVC, hdr: true } }), plays([HEVC], true), 'copy'],
    ['HDR on another screen: the colours would be grey', film({ picture: { codec: 'hevc', says: HEVC, hdr: true } }), plays([HEVC]), 'convert'],
    ['Dolby Vision that needs its own player', film({ picture: { codec: 'hevc', says: HEVC, dolby: 5 } }), plays([HEVC], true), 'convert'],
    ['a film that does not list its keyframes', film({ copies: false }), chrome, 'convert'],
    ['an old AVI', film({ box: 'avi', copies: false, picture: { codec: 'mpeg4', says: '' } }), all, 'convert'],
  ])('%s', (_, f, can, way) => { expect(wayFor(f, 0, can)).toBe(way) })
  it('another sound than the first is never in the file', () => { const two = [...aac, { ...aac[0]!, n: 1, lang: 'nl' }]; expect(wayFor(film({ box: 'mp4', sounds: two }), 0, chrome)).toBe('file'); expect(wayFor(film({ box: 'mp4', sounds: two }), 1, chrome)).toBe('copy') })
})

describe('what the player gets', () => {
  const open = (f: Film, can = chrome) => filmSource(f, 'tab123', can)
  it('the file itself', () => { expect(open(film({ box: 'mp4', sounds: aac })).at('original', 0, 90)).toEqual({ url: '/api/films/f1/file', stream: false }) })
  it('the same picture in pieces, from where it starts', () => { expect(open(film()).at('original', 0, 90.4)).toEqual({ url: '/api/films/f1/tab123/0-0/index.m3u8?from=90', stream: true }) })
  it('a smaller size', () => { expect(open(film()).at('720', 1, 0)).toEqual({ url: '/api/films/f1/tab123/720-1/index.m3u8?from=0', stream: true }) })
  it('offers the original only when it can be played', () => {
    expect(open(film()).qualities()).toEqual([['original', '1080p, original'], ['1080', '1080p'], ['720', '720p'], ['480', '480p']])
    const s = open(film({ picture: { codec: 'hevc', says: HEVC, width: 3840, height: 1608 } })); expect(s.qualities()).toEqual([['1080', '1080p'], ['720', '720p'], ['480', '480p']]); expect(s.first()).toBe('1080')
  })
  it('when the file does not play: in pieces, and then converted, and then nothing', () => {
    const s = open(film({ box: 'mp4', sounds: aac })); expect(s.first()).toBe('original'); expect(s.worse('original')).toBe('original'); expect(s.at('original', 0, 0).url).toContain('/0-0/'); expect(s.worse('original')).toBe('1080'); expect(s.qualities().map(q => q[0])).toEqual(['1080', '720', '480'])
    expect(s.worse('1080')).toBe('720'); expect(s.worse('720')).toBe('480'); expect(s.worse('480')).toBeNull()
  })
  it('subtitles: one for each language, those that are there at once first, none that are only for signs', () => {
    const sub = (key: string, lang: string, kind = '') => ({ key, lang, title: '', kind })
    const s = open(film({ subtitles: [sub('b1', 'nl', 'hi'), sub('b2', 'nl'), sub('b3', 'nl', 'forced'), sub('i0', 'nl'), sub('i1', 'en'), sub('i2', '')] }))
    expect(s.tracks).toEqual([{ lang: 'nl', url: '/api/films/f1/subtitles/b2.vtt', key: 'b2', fit: { by: 0, speed: '' } }, { lang: 'en', url: '/api/films/f1/subtitles/i1.vtt', key: 'i1', fit: { by: 0, speed: '' }, later: true }, { lang: 'und', url: '/api/films/f1/subtitles/i2.vtt', key: 'i2', fit: { by: 0, speed: '' }, later: true }])
  })
  it('sounds in words', () => {
    const s = open(film({ sounds: [{ n: 0, codec: 'eac3', channels: 6, lang: 'en', title: '', says: '' }, { n: 1, codec: 'aac', channels: 2, lang: 'en', title: 'The captain speaks', says: '' }, { n: 2, codec: 'dts', channels: 8, lang: '', title: '', says: '' }] }))
    expect(s.sounds).toEqual(['English, 5.1', 'English, The captain speaks', 'Unknown language, 7.1'])
  })
})
