import { describe, expect, it } from 'vitest'
import {
  bufferedEnd, chapterIndexAt, cleanCueText, cueLines, fmtTime, fmtTimeSpoken,
  langLabel, nextSpeed, pickSubtitleTrack, segmentToSkip, shouldHandlePlayerKey,
} from '../player/playerUtils'

const ranges = list => ({ length: list.length, start: i => list[i][0], end: i => list[i][1] })

describe('player utils', () => {
  it('formats times', () => {
    expect(fmtTime(0)).toBe('0:00')
    expect(fmtTime(NaN)).toBe('0:00')
    expect(fmtTime(65.9)).toBe('1:05')
    expect(fmtTime(3725)).toBe('1:02:05')
    expect(fmtTimeSpoken(65)).toBe('1 minute 5 seconds')
    expect(fmtTimeSpoken(0)).toBe('0 seconds')
    expect(fmtTimeSpoken(3600)).toBe('1 hour')
  })

  it('steps playback speed up and down, also from between steps', () => {
    expect(nextSpeed(1, 1)).toBe(1.25)
    expect(nextSpeed(1, -1)).toBe(0.75)
    expect(nextSpeed(1.1, 1)).toBe(1.25)
    expect(nextSpeed(1.1, -1)).toBe(1)
    expect(nextSpeed(2, 1)).toBe(2)
    expect(nextSpeed(0.75, -1)).toBe(0.75)
  })

  it('cleans VTT markup', () => {
    expect(cleanCueText('<c.colorE5E5E5>Hello</c><00:00:01.000> <i>world</i> &amp; more'))
      .toBe('Hello world & more')
  })

  it('keeps every line of a multi-line cue', () => {
    expect(cueLines([{ startTime: 1, text: 'First line\nSecond line' }]))
      .toEqual(['First line', 'Second line'])
  })

  it('drops lines repeated by rolling auto-captions', () => {
    const cues = [
      { startTime: 2, text: 'and then we went\nto the store' },
      { startTime: 1, text: 'and then we went' },
    ]
    expect(cueLines(cues)).toEqual(['and then we went', 'to the store'])
  })

  it('limits the number of lines to the newest ones', () => {
    const cues = [{ startTime: 0, text: 'a\nb\nc\nd' }]
    expect(cueLines(cues, 2)).toEqual(['c', 'd'])
    expect(cueLines(null)).toEqual([])
  })

  it('reports the buffered range around the playhead, not the last one', () => {
    const r = ranges([[0, 30], [100, 160]])
    expect(bufferedEnd(r, 10)).toBe(30)
    expect(bufferedEnd(r, 120)).toBe(160)
    expect(bufferedEnd(r, 50)).toBe(50)
    expect(bufferedEnd(r, 99.8)).toBe(160)
    expect(bufferedEnd(null, 5)).toBe(0)
  })

  it('finds the chapter at a time', () => {
    const chapters = [{ time: 0 }, { time: 60 }, { time: 120 }]
    expect(chapterIndexAt(chapters, 0)).toBe(0)
    expect(chapterIndexAt(chapters, 61)).toBe(1)
    expect(chapterIndexAt(chapters, 500)).toBe(2)
    expect(chapterIndexAt([], 5)).toBe(-1)
    expect(chapterIndexAt([{ time: 10 }], 5)).toBe(-1)
  })

  it('skips sponsor segments entered by playback only', () => {
    const segs = [{ category: 'sponsor', segment: [30, 60] }]
    expect(segmentToSkip(segs, 29.8, 30.1)).toBe(segs[0])
    // Seeking straight into the segment: prev is already inside/after it.
    expect(segmentToSkip(segs, 45, 45.25)).toBeNull()
    // Near the end of the segment there is nothing left to skip.
    expect(segmentToSkip(segs, 29.9, 59.8)).toBe(null)
    // Undone segments play.
    expect(segmentToSkip(segs, 29.8, 30.1, new Set([30]))).toBeNull()
  })

  it('skips a segment at the very start of the video', () => {
    const segs = [{ category: 'intro', segment: [0, 12] }]
    expect(segmentToSkip(segs, 0, 0.25)).toBe(segs[0])
  })

  it('ignores invalid segments', () => {
    expect(segmentToSkip([{ segment: [40, 40] }, { segment: [] }], 39, 40)).toBeNull()
  })

  it('labels subtitle languages', () => {
    expect(langLabel('en')).toBe('English')
    expect(langLabel('nl')).toBe('Dutch')
    expect(langLabel('en-orig')).toBe('English (original)')
    expect(langLabel('und')).toBe('Unknown language')
  })

  it('picks the preferred subtitle track, then the default', () => {
    const tracks = [{ lang: 'en', default: true }, { lang: 'nl' }]
    expect(pickSubtitleTrack(tracks, 'nl').lang).toBe('nl')
    expect(pickSubtitleTrack(tracks, 'fr').lang).toBe('en')
    expect(pickSubtitleTrack([{ lang: 'de' }], '').lang).toBe('de')
    expect(pickSubtitleTrack([], 'en')).toBeNull()
  })

  it('scopes keyboard shortcuts to the page and the player', () => {
    const container = document.createElement('div')
    const inside = document.createElement('button')
    const slider = document.createElement('div')
    container.append(inside, slider)
    const outside = document.createElement('button')
    const input = document.createElement('input')
    const key = (k, target, extra = {}) => ({ key: k, target, ...extra })

    expect(shouldHandlePlayerKey(key('k', document.body), container, document.body)).toBe(true)
    expect(shouldHandlePlayerKey(key('k', slider), container, slider)).toBe(true)
    expect(shouldHandlePlayerKey(key(' ', slider), container, slider)).toBe(true)
    expect(shouldHandlePlayerKey(key('k', outside), container, outside)).toBe(false)
    expect(shouldHandlePlayerKey(key('k', input), container, input)).toBe(false)
    expect(shouldHandlePlayerKey(key('k', document.body, { ctrlKey: true }), container, document.body)).toBe(false)
    // A focused player button handles Space/Enter itself.
    expect(shouldHandlePlayerKey(key(' ', inside), container, inside)).toBe(false)
    expect(shouldHandlePlayerKey(key('j', inside), container, inside)).toBe(true)
  })
})
