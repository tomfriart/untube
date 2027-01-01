/** What one hears in the games besides the voice. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { asked, audio, clock, heard, INDEX, names, tones } from './audio'

const go = (ms = 5) => new Promise(r => setTimeout(r, ms))
let s: typeof import('../src/games/sounds'), v: typeof import('../src/kids/sound'), kid: (games?: object) => void
beforeEach(async () => {
  vi.resetModules(); vi.unstubAllGlobals(); localStorage.clear(); audio(); s = await import('../src/games/sounds'); v = await import('../src/kids/sound'); const { hill } = await import('../src/kids/state'), { me } = await import('../src/data/me')
  me.value = { id: 4 } as never; kid = games => { hill.value = { language: 'nl', games: { left: null, finish: true, open: {}, grow: true, aloud: true, sounds: true, ...games } } as never }; kid(); v.wake(); await go()
})

describe('the file', () => {
  it('has every sound that the games ask for, and says of those that go round how long that is', () => {
    for (const k of s.ALL) expect(s.of(Object.keys(INDEX), k).length, k).toBeGreaterThan(0); expect(Object.keys(INDEX).filter(n => !s.ALL.some(k => s.of([n], k).length))).toEqual([])
    for (const k of s.ROUND) expect(INDEX[k]![2], k).toBeGreaterThan(.5); expect(Object.keys(INDEX).filter(n => INDEX[n]![2]).sort()).toEqual([...s.ROUND].sort())
  })
})
describe('a sound', () => {
  it('is fetched once for all of them, and is another one than the last time', async () => {
    for (let i = 0; i < 12; i++) { s.sound('dog'); await go() } expect(asked).toHaveLength(1); expect(new Set(names())).toEqual(new Set(['dog1', 'dog2', 'dog3'])); names().slice(1).forEach((n, i) => expect(n).not.toBe(names()[i]))
  })
  it('has its own pitch and place', async () => { s.sound('yay', { pitch: 1.2, pan: -.5 }); await go(); expect(heard[0]).toMatchObject({ rate: 1.2, pan: -.5, loop: false }) })
  it.each([['a grown-up', () => kid({ sounds: false })], ['the child', () => v.speak(false)]])('is not there when %s switched it off, and nothing is fetched', async (_, off) => { off(); s.sound('beep'); s.works('shower'); s.runs('dryer'); s.party(); await go(); expect(heard).toEqual([]); expect(tones).toEqual([]); expect(asked).toEqual([]); expect(s.hears.value).toBe(false) })
  it('goes with the voice switched off by a grown-up', async () => { kid({ aloud: false }); s.sound('beep'); await go(); expect(names()).toEqual(['beep']); expect(v.voiceOn.value).toBe(false) })
  it('that comes too late is left out', async () => { let come: (x: unknown) => void = () => {}; const real = globalThis.fetch; vi.stubGlobal('fetch', () => new Promise(r => { come = r })); const now = vi.spyOn(Date, 'now'), t = Date.now(); now.mockReturnValue(t); s.sound('beep'); now.mockReturnValue(t + 2000); come(await real('x.sounds')); await go(); expect(heard).toEqual([]); now.mockRestore() })
  it('can not be had: the game goes on, and it is asked for again', async () => { const real = globalThis.fetch; vi.stubGlobal('fetch', () => Promise.reject(new Error('down'))); s.sound('beep'); await go(); vi.stubGlobal('fetch', real); s.sound('beep'); await go(); expect(names()).toEqual(['beep']) })
})
describe('while something works', () => {
  it('stroke after stroke, not all at once', async () => { for (let i = 0; i < 5; i++) { s.works('comb'); await go() } expect(heard).toHaveLength(1); clock.now = .97; s.works('comb'); await go(); expect(heard).toHaveLength(2) })
  it('water goes round without a seam, and stops soon after the last time', async () => {
    s.works('shower'); await go(); s.works('shower'); await go(); expect(heard).toHaveLength(1); expect(heard[0]).toMatchObject({ name: 'shower', loop: true, from: .15, stopped: false }); expect(heard[0]!.to - heard[0]!.from).toBeCloseTo(INDEX.shower![2]!)
    await go(150); s.works('shower'); await go(150); expect(heard[0]!.stopped).toBe(false); await go(350); expect(heard[0]!.stopped).toBe(true); s.works('shower'); await go(); expect(heard).toHaveLength(2)
  })
  it('or as long as one holds it', async () => { const off = s.runs('dryer'); await go(500); expect(heard).toHaveLength(1); expect(heard[0]!.stopped).toBe(false); off(); await go(); expect(heard[0]!.stopped).toBe(true) })
  it('let go before it was there: it does not begin', async () => { s.runs('dryer')(); await go(); expect(heard.filter(h => !h.stopped)).toEqual([]) })
  it('the loudspeaker stops it at once', async () => { s.runs('dryer'); await go(); v.speak(false); expect(heard[0]!.stopped).toBe(true) })
  it('and so does leaving', async () => { s.runs('dryer'); s.works('teeth'); await go(); s.silence(); expect(heard.map(h => h.stopped)).toEqual([true, true]) })
})
describe('the end of a level', () => {
  it('is a tune and somebody who is glad, not the same every time', async () => { const seen = new Set<string>(); for (let i = 0; i < 12; i++) { tones.length = heard.length = 0; s.party(); await go(); expect(tones.length).toBeGreaterThan(6); expect(heard.length).toBeGreaterThan(0); seen.add(tones.map(Math.round).join()) } expect(seen.size).toBeGreaterThan(1) })
  it('has no tone that a device can not play', async () => { for (let i = 0; i < 12; i++) { s.party(); await go() } expect(tones.length).toBeGreaterThan(6); expect(Math.max(...tones)).toBeLessThan(44100 / 2) })
})
