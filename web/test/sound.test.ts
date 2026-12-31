/** The voice of the games: one file, of which a line is cut out and played. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hill } from '../src/kids/state'

const LINES = ['Goed zo!', 'Appel', '3'], started: { bytes: number; stopped: boolean; end: () => void }[] = []
/** A file with these lines, each of so many bytes as its place. */
function file() {
  const clips = LINES.map((_, i) => new Uint8Array(i + 1).fill(255)), index: Record<string, [number, number]> = {}; let at = 0
  LINES.forEach((l, i) => { index[l] = [at, clips[i]!.length]; at += clips[i]!.length })
  const head = new TextEncoder().encode(JSON.stringify(index)), all = new Uint8Array(4 + head.length + at); new DataView(all.buffer).setUint32(0, head.length, true); all.set(head, 4)
  let to = 4 + head.length; for (const c of clips) { all.set(c, to); to += c.length }
  return all.buffer
}
let opens: Promise<void> = Promise.resolve()
class Pretend {
  state = 'suspended'; destination = {}; currentTime = 0
  resume() { return opens.then(() => { this.state = 'running' }) }
  decodeAudioData(b: ArrayBuffer) { return Promise.resolve({ duration: 1, bytes: b.byteLength }) }
  createBufferSource() { const me = { bytes: 0, stopped: false, end: () => {} }; return { set buffer(b: { bytes: number }) { me.bytes = b.bytes }, set onended(f: () => void) { me.end = f }, connect() {}, start() { started.push(me) }, stop() { me.stopped = true } } }
}
const go = () => new Promise(r => setTimeout(r, 5)), kid = (more: object = {}) => { hill.value = { language: 'nl', games: { left: null, finish: true, open: {}, grow: true, aloud: true }, ...more } as never }
let s: typeof import('../src/kids/sound'), asked: string[], who: (id: number) => void

beforeEach(async () => {
  vi.resetModules(); vi.useRealTimers(); localStorage.clear(); opens = Promise.resolve(); started.length = 0; asked = []
  vi.stubGlobal('AudioContext', Pretend); vi.stubGlobal('fetch', vi.fn((url: string) => { asked.push(url); return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(file()) }) }))
  s = await import('../src/kids/sound'); const { hill: fresh } = await import('../src/kids/state'); Object.defineProperty(hill, 'value', { configurable: true, set: v => { fresh.value = v }, get: () => fresh.value }); const { me } = await import('../src/data/me'); who = id => { me.value = { id } as never }; who(4); kid()
})

describe('the voice', () => {
  it('fetches the file of the language once, and plays the lines after each other', async () => {
    s.wake(); s.say('Goed zo!', 'Appel'); await go(); expect(started.map(x => x.bytes)).toEqual([1]); started[0]!.end(); await go(); expect(started.map(x => x.bytes)).toEqual([1, 2]); expect(asked).toHaveLength(1); expect(asked[0]).toMatch(/nl.*\.voice/)
  })
  it('waits for the sound of the device, which a tap has only just asked for', async () => {
    let open = () => {}; opens = new Promise(r => { open = r }); s.wake(); s.say('Appel'); await go(); expect(started).toHaveLength(0); expect(s.place()).toBeUndefined(); open(); await go(); expect(started.map(x => x.bytes)).toEqual([2]); expect(s.place()).toBeDefined()
  })
  it('stops for the next line, and when it has to be quiet', async () => {
    s.wake(); s.say('Appel', '3'); await go(); s.say('3'); await go(); expect(started.map(x => [x.bytes, x.stopped])).toEqual([[2, true], [3, false]]); started[0]!.end(); await go(); expect(started).toHaveLength(2)
    s.hush(); expect(started[1]!.stopped).toBe(true); started[1]!.end(); await go(); expect(started).toHaveLength(2)
  })
  it('says nothing when a grown-up switched it off, before the first tap, or for a line it does not know', async () => {
    kid({ games: { left: null, finish: true, open: {}, grow: true, aloud: false } }); s.wake(); s.say('Appel'); await go(); expect(started).toHaveLength(0); expect(asked).toHaveLength(0); expect(s.voiceOn.value).toBe(false)
    kid(); s.say('Peer', 'Appel'); await go(); expect(started.map(x => x.bytes)).toEqual([2])
  })
  it('tells when it is over: at the end, when it is stopped, and at once when nothing is said', async () => {
    const over: string[] = [], say = (name: string, ...lines: string[]) => { void s.say(...lines).then(() => over.push(name)) }
    s.wake(); say('two', 'Appel', '3'); await go(); started[0]!.end(); await go(); expect(over).toEqual([]); started[1]!.end(); await go(); expect(over).toEqual(['two'])
    say('stopped', 'Appel'); await go(); s.hush(); started[2]!.end(); await go(); expect(over).toEqual(['two', 'stopped'])
    say('unknown', 'Peer'); await go(); s.speak(false); say('off', 'Appel'); await go(); expect(over).toEqual(['two', 'stopped', 'unknown', 'off'])
  })
  it('knows the lines of the films once their file was asked for, and goes on without it when it does not come', async () => {
    const all = LINES.splice(0, 3, 'Appel'); s.wake(); s.say('Appel'); await go(); expect(started).toHaveLength(1); LINES.splice(0, 1, 'Van een film'); s.say('Van een film'); await go(); expect(started).toHaveLength(1)
    await s.loadMore('film'); expect(asked).toHaveLength(2); expect(asked[1]).toMatch(/film-nl.*\.voice/); s.say('Van een film'); await go(); expect(started).toHaveLength(2); s.say('Appel'); await go(); expect(started).toHaveLength(3); LINES.splice(0, 1, ...all)
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('down')))); kid({ language: 'en' }); await s.loadMore('film'); kid(); s.say('Appel'); await go(); expect(started).toHaveLength(4)
  })
  it('does not say something that comes too late', async () => {
    let come: (v: unknown) => void = () => {}; vi.stubGlobal('fetch', () => new Promise(r => { come = r })); const now = vi.spyOn(Date, 'now'), t = Date.now(); s.wake(); now.mockReturnValue(t); s.say('Appel'); now.mockReturnValue(t + 9000)
    come({ ok: true, arrayBuffer: () => Promise.resolve(file()) }); await go(); expect(started).toHaveLength(0); s.say('Appel'); await go(); expect(started).toHaveLength(1); now.mockRestore()
  })
  it('is quiet for a child that turned it off, on this device, until it turns it on; another child still hears it', async () => {
    who(4); s.wake(); s.speak(false); expect(s.speaks.value).toBe(false); expect(s.voiceOn.value).toBe(true); s.say('Appel'); await go(); expect(started).toHaveLength(0); expect(asked).toHaveLength(0)
    who(5); expect(s.speaks.value).toBe(true); s.speak(false); who(4); s.speak(true); expect(JSON.parse(localStorage.getItem('kids_quiet')!)).toEqual([5]); s.say('Appel'); await go(); expect(started).toHaveLength(1); who(5); expect(s.speaks.value).toBe(false)
  })
  it('is quiet at once when a child turns it off, and remembers that', async () => {
    who(4); s.wake(); s.say('Appel'); await go(); s.speak(false); expect(started[0]!.stopped).toBe(true); vi.resetModules(); const again = await import('../src/kids/sound'), { me } = await import('../src/data/me'), { hill: now } = await import('../src/kids/state'); me.value = { id: 4 } as never; now.value = { language: 'nl', games: { aloud: true } } as never; expect(again.speaks.value).toBe(false)
  })
  it('goes on without a voice when the file can not be had, and asks again later', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('down')))); s.wake(); s.say('Appel'); await go(); expect(started).toHaveLength(0)
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(file()) }))); s.say('Appel'); await go(); expect(started).toHaveLength(1)
  })
})
