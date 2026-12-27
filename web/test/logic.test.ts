import { describe, expect, it } from 'vitest'
import * as l from '../src/player/logic'

const key = (key: string, more: object = {}) => ({ key, target: document.body, defaultPrevented: false, metaKey: false, ctrlKey: false, altKey: false, ...more }) as unknown as KeyboardEvent
const node = (html: string) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild as HTMLElement }
const seg = (from: number, to: number, category = 'sponsor'): l.Segment => ({ category, segment: [from, to] })

describe('times and speeds', () => {
  it.each([[0, '0:00', '0 seconds'], [65, '1:05', '1 minute 5 seconds'], [3661.9, '1:01:01', '1 hour 1 minute 1 second'], [NaN, '0:00', '0 seconds'], [-3, '0:00', '0 seconds']])('%s', (t, short, long) => { expect(l.clock(t)).toBe(short); expect(l.spoken(t)).toBe(long) })
  it.each([[189, '3 min 9 s'], [30, '30 s'], [3700, '1 h 1 min'], [0, '0 s']])('%s lasts %s', (t, text) => { expect(l.span(t)).toBe(text) })
  it('steps, also from between two steps', () => { expect([l.nextSpeed(1, 1), l.nextSpeed(2, 1), l.nextSpeed(1.1, 1), l.nextSpeed(1.1, -1), l.nextSpeed(0.75, -1)]).toEqual([1.25, 2, 1.25, 1, 0.75]) })
  it.each([[100, 600, 100], [1, 600, 0], [580, 600, 0], [100, 0, 0]])('continues %s of %s at %s', (t, d, r) => { expect(l.resumeAt(t, d)).toBe(r) })
})

describe('description', () => {
  it('finds chapters, in order and inside the video', () => {
    expect(l.chaptersOf('Hello\n0:00 Start\n 4:44 - The sleeper car\n[1:02:03] Late\n(2:00) Early\n• 3:00 – Dot\n9:99:99 No\nat 5:00 nothing', 3000)).toEqual([{ time: 0, label: 'Start' }, { time: 120, label: 'Early' }, { time: 180, label: 'Dot' }, { time: 284, label: 'The sleeper car' }])
    expect(l.chaptersOf('1:23 only one')).toEqual([]); expect(l.chaptersOf(null)).toEqual([])
  })
  it('knows the chapter at a time', () => { const c = [{ time: 10, label: 'a' }, { time: 20, label: 'b' }]; expect([5, 10, 25].map(t => l.chapterAt(c, t))).toEqual([-1, 0, 1]) })
  it('makes links and times of plain text, and nothing else', () => {
    expect(l.piecesOf('See https://a.example/x?y=1&z=<b>. At 1:05, or (https://b.example/c).', 600)).toEqual(['See ', { url: 'https://a.example/x?y=1&z=' }, '<b>. At ', { time: 65, text: '1:05' }, ', or (', { url: 'https://b.example/c' }, ').'])
    expect(l.piecesOf('javascript:alert(1) data:text/html,x 12:30:45:10 1.2:30', 60)).toEqual(['javascript:alert(1) data:text/html,x 12:30:45:10 1.2:30']); expect(l.piecesOf('at 20:00', 600)).toEqual(['at 20:00'])
  })
  it('is quick with a very long one', () => { const text = '0:00 a http://x.example '.repeat(20000), before = performance.now(); l.piecesOf(text); l.chaptersOf(text); l.chaptersOf(' '.repeat(100000)); expect(performance.now() - before).toBeLessThan(1000) })
})

describe('sponsor segments', () => {
  it('are skipped when playing reaches them, not after a jump into them', () => {
    const all = [seg(10, 20)]; expect(l.segmentToSkip(all, 9.9, 10.1)).toBe(all[0]); expect(l.segmentToSkip(all, 12, 12.2)).toBeUndefined(); expect(l.segmentToSkip(all, 9.9, 10.1, new Set([10]))).toBeUndefined(); expect(l.segmentToSkip([seg(0, 5)], 0, 0.2)).toBeTruthy(); expect(l.segmentToSkip([seg(20, 10)], 9, 21)).toBeUndefined()
  })
  it('come from the settings', () => { expect(l.skippedKinds({ sponsorblock_categories: 'sponsor, intro,,intro' })).toEqual(['sponsor', 'intro']); expect(l.skippedKinds({ sponsorblock_categories: ['outro'] })).toEqual(['outro']); expect(l.skippedKinds({})).toHaveLength(6) })
})

describe('subtitles', () => {
  const cue = (startTime: number, text: string) => ({ startTime, text })
  it('keeps every line, without markup', () => { expect(l.cueLines([cue(1, 'One\n<v Bob>Two &amp; &lt;three&gt;')])).toEqual(['One', 'Two & <three>']) })
  it('drops lines that rolling captions repeat, and shows the newest three', () => { expect(l.cueLines([cue(3, 'b\nc'), cue(1, 'a\nb')])).toEqual(['a', 'b', 'c']); expect(l.cueLines([cue(1, 'a\nb\nc\nd')])).toEqual(['b', 'c', 'd']); expect(l.cueLines(null)).toEqual([]) })
  it('picks the language, else the default, else the first', () => { const t = [{ lang: 'nl', url: '' }, { lang: 'en', url: '', default: true }]; expect([l.pickTrack(t, 'nl'), l.pickTrack(t, 'fr'), l.pickTrack([t[0]!], 'fr'), l.pickTrack([], 'nl')].map(x => x?.lang)).toEqual(['nl', 'en', 'nl', undefined]) })
  it.each([['en', 'English'], ['en-orig', 'English (original)'], ['und', 'Unknown language'], ['x!', 'x!']])('%s is %s', (code, name) => { expect(l.languageName(code)).toBe(name) })
})

describe('quality and loading', () => {
  it('offers every size it has where the file itself does not play', () => {
    const of = (height: number) => l.qualitiesFor(height, true).map(q => q[0]); expect([of(720), of(2160), of(0), of(300), of(800)]).toEqual([['720', '480', '360'], ['1080', '720', '480', '360'], ['1080', '720', '480', '360'], ['360'], ['1080', '720', '480', '360']])
    expect([l.qualityFor('original', 720, true), l.qualityFor(undefined, 720, true), l.qualityFor('480', 720, true), l.qualityFor('1080', 720, true)]).toEqual(['720', '720', '480', '720'])
  })
  it('offers only what is smaller than the file', () => { expect(l.qualitiesFor(720).map(q => q[0])).toEqual(['original', '480', '360']); expect(l.qualitiesFor(0)).toHaveLength(5); expect(l.qualityFor('1080', 720)).toBe('original'); expect(l.qualityFor('480', 720)).toBe('480'); expect(l.qualityFor(undefined, 0)).toBe('original') })
  it('reports the loaded part around the playhead', () => { const r = { length: 2, start: (i: number) => [0, 100][i]!, end: (i: number) => [30, 140][i]! }; expect([l.bufferedEnd(r, 10), l.bufferedEnd(r, 99.7), l.bufferedEnd(r, 60), l.bufferedEnd(undefined, 5)]).toEqual([30, 140, 60, 5]) })
})

describe('keys', () => {
  it('are for the player on the page itself and inside the player', () => {
    const player = node('<div><button>Play</button><input type="range"></div>'), button = player.querySelector('button')!, other = node('<button>Later</button>'), range = player.querySelector('input')!
    expect(l.isForPlayer(key('k'), player, document.body)).toBe(true); expect(l.isForPlayer(key('k'), player, node('<h1 tabindex="-1">x</h1>'))).toBe(true); expect(l.isForPlayer(key('k', { target: button }), player, button)).toBe(true)
    expect(l.isForPlayer(key(' ', { target: button }), player, button)).toBe(false); expect(l.isForPlayer(key('k', { target: other }), player, other)).toBe(false)
    expect(l.isForPlayer(key('ArrowUp', { target: range }), player, range)).toBe(false); expect(l.isForPlayer(key(' ', { target: range }), player, range)).toBe(true)
  })
  it('are not taken from typing, shortcuts and menus', () => { const field = node('<input>'); expect(l.isForPlayer(key('k', { target: field }), null, field)).toBe(false); expect(l.isForPlayer(key('k', { ctrlKey: true }), null, document.body)).toBe(false); expect(l.isForPlayer(key('ArrowUp', { defaultPrevented: true }), null, document.body)).toBe(false) })
})
