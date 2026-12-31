import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Tie, type Screen } from '../src/together/tie'
import type { Did, State } from '../src/together/talk'

/** A player that does what it is told, and tells it as a real one does. */
class Fake implements Screen {
  video = 'boat'; ready = true; at = 100; resting = false; ended = false; stalls = false; broken = false; wants = true; goal = 0; duration = 600; turn = 1; size = 0; rate = 1; speeds: number[] = []; did: string[] = []; tie!: Tie; refuses = false
  play = () => { this.did.push('play'); if (this.refuses) return Promise.reject(new Error('NotAllowedError')); this.resting = false; this.tie.played(); return Promise.resolve() }
  pause = () => { this.did.push('pause'); this.resting = true; this.tie.paused() }
  jump = (t: number) => { this.did.push(`jump ${Math.round(t * 10) / 10}`); this.at = t; this.tie.jumped() }
  speed = (r: number) => { if (r !== this.speeds.at(-1)) this.speeds.push(r) }
}
let now = 0, told: Did[], s: Fake, tie: Tie
const state = (more: Partial<State> = {}): State => ({ t: 1, n: 1, video: { id: 'boat', kind: 'video', title: 'The boat', duration: 600 }, at: 100, paused: false, waits: false, rate: 1, looking: false, quiet: 0, may: true, you: 2, host: 1, people: [], said: null, ...more })
const make = (host: boolean) => { s = new Fake(); told = []; tie = new Tie(s, host, d => { told.push(d) }, () => now); s.tie = tie }
const hear = (more: Partial<State> = {}) => { tie.heard(state(more), now); }
const later = (ms: number, runs = 1) => { now += ms; if (!s.resting) s.at += ms / 1000 * runs; vi.advanceTimersByTime(ms) }
beforeEach(() => { vi.useFakeTimers(); now = 0 })

describe('who watches along', () => {
  beforeEach(() => make(false))
  it('leaves a player alone that is where it should be', () => { hear(); later(1000); hear({ at: 101 }); expect([s.did, told, s.speeds]).toEqual([[], [], [1]]) })
  it('rests when the others rest, at the same moment', () => { hear(); s.at = 101; hear({ n: 2, paused: true, at: 100 }); expect(s.did).toEqual(['pause', 'jump 100']); expect(told).toEqual([]) })
  it.each([['waits', { waits: true }], ['looking', { looking: true }]])('rests while the host %s, and says nothing of it', (_, how) => { hear(); later(1000); hear({ ...how, at: 101 }); expect(s.did).toEqual(['pause']); later(500); expect(told).toEqual([]); hear({ at: 101 }); expect(s.did).toEqual(['pause', 'play']); expect(told).toEqual([]) })
  it('jumps when it is far off, and not again while that loads', () => { s.at = 40; hear(); expect(s.did).toEqual(['jump 100']); s.at = 95; later(1000, 0); hear({ at: 101 }); expect(s.did).toEqual(['jump 100']); later(4000, 0); hear({ at: 105 }); expect(s.did).toEqual(['jump 100', 'jump 105']); expect(told).toEqual([]) })
  it('begins where the others are, also when it is a little behind: nobody notices a jump there', () => { s.at = 99.2; hear(); expect(s.did).toEqual(['jump 100']); s.at = 100.3; later(1000, 0); hear({ at: 101 }); expect(s.did, 'and once is enough').toEqual(['jump 100']); expect(s.speeds.at(-1)).toBe(1.1); s.turn = 2; s.at = 104; later(4000, 0); hear({ at: 105 }); expect(s.did, 'another source').toEqual(['jump 100', 'jump 105']); expect(told).toEqual([]) })
  it('goes along at once when somebody jumps again', () => { hear(); later(1000); hear({ n: 2, at: 300 }); later(1000); hear({ n: 3, at: 30 }); expect(s.did).toEqual(['jump 300', 'jump 30']); later(1000, 0); s.at = 28; hear({ n: 3, at: 31 }); expect(s.did, 'it loads').toHaveLength(2) })
  it('catches up without anybody noticing when it is a little off', () => {
    hear(); s.at = 99; hear(); expect(s.speeds.at(-1)).toBe(1.1); s.at = 100.9; later(0); hear({ at: 101 }); expect(s.speeds.at(-1)).toBe(1.03); s.at = 101; hear({ at: 101 }); expect(s.speeds.at(-1)).toBe(1); expect(s.did).toEqual([])
    s.at = 101.1; hear({ at: 101 }); expect(s.speeds.at(-1), 'nobody hears this').toBe(1); s.at = 101.3; hear({ at: 101 }); expect(s.speeds.at(-1)).toBe(.94); s.at = 101.5; hear({ at: 101 }); expect(s.speeds.at(-1), 'a tenth at most').toBe(.9)
  })
  it('goes as fast as the host', () => { s.at = 100; hear({ rate: 1.5 }); expect(s.speeds.at(-1)).toBe(1.5); s.at = 99; hear({ rate: 2 }); expect(s.speeds.at(-1)).toBe(2.2) })
  it('waits with all of it until its player is there', () => { s.ready = false; s.at = 0; hear(); hear({ paused: true }); expect(s.did).toEqual([]); s.ready = true; hear({ paused: true, at: 30 }); expect(s.did).toEqual(['pause', 'jump 30']) })
  it('waits while another video is on its way', () => { hear({ video: { id: 'kite', kind: 'video', title: 'The kite', duration: 60 }, paused: true, at: 3 }); expect(s.did).toEqual([]) })
  it('does not begin anew when it was at the end first', () => { s.at = 600; s.ended = true; s.resting = true; hear({ at: 599.2 }); expect(s.did).toEqual([]); hear({ n: 2, at: 50 }); expect(s.did).toEqual(['jump 50', 'play']) })
  it('says it when the browser wants a tap first, once', async () => {
    s.resting = true; s.refuses = true; hear(); await vi.advanceTimersByTimeAsync(0); expect(tie.blocked.value).toBe(true); hear(); hear(); expect(s.did).toEqual(['play']); s.refuses = false; void s.play(); expect(tie.blocked.value).toBe(false); expect(told).toEqual([]); s.at = 80; hear(); expect(s.did.at(-1)).toBe('jump 100')
  })

  it.each([1500, 3000])('goes to where the others are as soon as somebody taps, after %i ms', async ms => { s.resting = true; s.refuses = true; hear(); await vi.advanceTimersByTimeAsync(0); later(ms); s.did = []; s.refuses = false; void s.play(); expect(s.did).toEqual(['play', `jump ${100 + ms / 1000}`]); expect(told).toEqual([]) })
  it('a tap does not begin it for all when they rest meanwhile', async () => { s.resting = true; s.refuses = true; hear(); await vi.advanceTimersByTimeAsync(0); hear({ n: 2, paused: true, at: 100 }); s.did = []; s.refuses = false; void s.play(); later(500); expect(s.did).toEqual(['play', 'pause']); expect(told).toEqual([]); void s.play(); expect(told, 'the next one does').toEqual([{ what: 'play', at: 100, video: 'boat' }]) })

  describe('and does something', () => {
    it('pauses for all, a moment later', () => { hear(); later(1000); s.pause(); hear({ at: 101 }); expect(s.did, 'it is not undone meanwhile').toEqual(['pause']); expect(told).toEqual([]); later(200); expect(told).toEqual([{ what: 'pause', at: 101, video: 'boat' }]) })
    it('plays for all', () => { hear({ paused: true }); s.did = []; void s.play(); expect(told).toEqual([{ what: 'play', at: 100, video: 'boat' }]) })
    it('jumps for all', () => { hear(); later(1000); s.jump(300); expect(told).toEqual([{ what: 'jump', at: 300, video: 'boat' }]); later(300); s.jump(310); expect(told).toHaveLength(2); s.did = []; hear({ n: 2, at: 310 }); expect(s.did).toEqual([]) })
    it('not for all when a phone does it because UnTube is not on the screen any more', () => { hear(); const seen = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden'); s.pause(); later(200); expect(told).toEqual([]); seen.mockRestore(); hear(); expect(s.did).toEqual(['pause', 'play']) })
    it('not when it may not: it is put back', () => { hear({ may: false }); s.pause(); later(200); s.jump(300); expect(told).toEqual([]); s.did = []; later(4000, 0); hear({ may: false, at: 104 }); expect(s.did).toEqual(['jump 104', 'play']) })
    it('not for another quality, which begins at the same moment again', () => { hear(); s.turn = 2; s.ready = false; s.pause(); later(3000, 0); s.ready = true; s.at = 100; s.resting = false; tie.jumped(); tie.played(); expect(told).toEqual([]); later(100); hear({ at: 103.1 }); expect(s.did.at(-1)).toBe('jump 103.1'); expect(told).toEqual([]) })
    it('not at the end', () => { hear({ at: 599 }); s.at = 600; s.ended = true; s.pause(); later(200); expect(told).toEqual([]) })
  })
})

describe('who shares it', () => {
  beforeEach(() => make(true))
  it('says each second how it is', () => {
    expect(tie.word()).toEqual({ n: 1, video: 'boat', at: 100, paused: false, waits: false, rate: 1, size: 0 }); hear({ n: 4 }); s.resting = true; s.size = 480; expect(tie.word()).toEqual({ n: 4, video: 'boat', at: 100, paused: true, waits: false, rate: 1, size: 480 })
    Object.assign(s, { resting: false, stalls: true }); expect(tie.word().waits).toBe(true); Object.assign(s, { stalls: false, broken: true }); expect(tie.word()).toMatchObject({ paused: true, waits: false })
  })
  it('lets the others wait while it loads', () => { Object.assign(s, { ready: false, resting: true, wants: true, goal: 77 }); expect(tie.word()).toMatchObject({ at: 77, paused: false, waits: true }); s.wants = false; expect(tie.word()).toMatchObject({ paused: true, waits: false }) })
  it('is not moved by what it said itself', () => { hear(); s.at = 104; hear({ at: 101 }); expect([s.did, s.speeds]).toEqual([[], []]) })
  it('does what another did, once', () => {
    hear(); hear({ n: 2, paused: true, at: 98 }); expect(s.did).toEqual(['pause', 'jump 98']); expect(told).toEqual([]); void s.play(); expect(told).toEqual([{ what: 'play', at: 98, video: 'boat' }]); s.did = []; hear({ n: 3, at: 98 }); expect(s.did).toEqual([])
    hear({ n: 4, at: 300 }); expect(s.did).toEqual(['jump 300']); expect(told).toHaveLength(1)
  })
  it('goes back to the picture at which somebody paused, also from less than a second further', () => { hear(); s.at = 100.7; hear({ n: 2, paused: true, at: 100 }); expect(s.did).toEqual(['pause', 'jump 100']); expect(told).toEqual([]); s.did = []; s.at = 100.2; hear({ n: 3, paused: true, at: 100 }); expect(s.did, 'the same picture').toEqual([]) })
  it('stays where it is for less than a second while it plays', () => { hear(); hear({ n: 2, at: 100.7 }); expect(s.did).toEqual([]) })
  it('tells at once what it does', () => { hear(); s.pause(); expect(told).toEqual([{ what: 'pause', at: 100, video: 'boat' }]); s.jump(200); expect(told[1]).toEqual({ what: 'jump', at: 200, video: 'boat' }); void s.play(); expect(told[2]).toEqual({ what: 'play', at: 200, video: 'boat' }) })
  it('tells a part that was skipped as a jump', () => { hear(); later(1000); s.at = 130; tie.jumped(); expect(told).toEqual([{ what: 'jump', at: 130, video: 'boat' }]) })
  it('tells nothing while a video loads, nor before it knows how it is', () => { s.pause(); s.jump(300); expect(told).toEqual([]); hear(); s.ready = false; s.pause(); tie.jumped(); expect(told).toEqual([]) })
  it('has no player on another page', () => { tie.untie(); expect(tie.word()).toEqual({ video: null }); hear({ n: 2, paused: true }); expect(s.did).toEqual([]) })
})
