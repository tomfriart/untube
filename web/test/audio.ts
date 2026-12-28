/** The sound of a device, as far as one can tell from a test: what was started, how, and when it was stopped. Every clip of the file is one byte longer than the one before it, so that a clip tells its own name. */
import { readFileSync } from 'node:fs'
import { vi } from 'vitest'

export const FILE = readFileSync('src/games/sounds/games.sounds'), LONG = FILE.readUInt32LE(0), INDEX = JSON.parse(FILE.subarray(4, 4 + LONG).toString()) as Record<string, [number, number, number?]>, NAMES = Object.keys(INDEX)
export interface Heard { name: string; loop: boolean; rate: number; from: number; to: number; at: number; stopped: boolean; pan: number; loud: number; end: () => void }
export const heard: Heard[] = [], tones: number[] = []
export const names = () => heard.map(h => h.name)
/** So long is every clip here, in seconds. */
export const CLIP = 1
function file() {
  let at = 0; const index = Object.fromEntries(NAMES.map((n, i) => { const e = [at, i + 1, ...INDEX[n]!.slice(2)]; at += i + 1; return [n, e] })), head = new TextEncoder().encode(JSON.stringify(index)), all = new Uint8Array(4 + head.length + at)
  new DataView(all.buffer).setUint32(0, head.length, true); all.set(head, 4); return all.buffer
}
const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} })
interface Node { pan?: { value: number }; gain?: { value: number }; to?: Node; connect: (n: Node) => Node }
const node = (more: object = {}): Node => { const n = { ...more, connect(to: Node) { (n as Node).to = to; return to }, disconnect() {} }; return n }
export const clock = { now: 0 }
class Pretend {
  state = 'suspended'; destination = node(); sampleRate = 44100
  get currentTime() { return clock.now }
  resume() { this.state = 'running'; return Promise.resolve() }
  decodeAudioData(b: ArrayBuffer) { return Promise.resolve({ duration: CLIP, name: NAMES[b.byteLength - 1] }) }
  createGain() { return node({ gain: param() }) }
  createDynamicsCompressor() { return node({ threshold: param(), ratio: param() }) }
  createStereoPanner() { return node({ pan: param() }) }
  createOscillator() { const o = node({ type: 'sine', frequency: param(), start: () => { tones.push((o as unknown as { frequency: { value: number } }).frequency.value) }, stop() {} }); return o }
  createBufferSource() {
    const me: Heard = { name: '', loop: false, rate: 1, from: 0, to: 0, at: 0, stopped: false, pan: 0, loud: 0, end: () => {} }
    const s = node({ buffer: null as null | { name: string }, loop: false, loopStart: 0, loopEnd: 0, playbackRate: param(), onended: null as null | (() => void), stop: () => { me.stopped = true },
      start: () => { const x = s as unknown as { buffer: { name: string }; loop: boolean; loopStart: number; loopEnd: number; playbackRate: { value: number }; onended?: () => void }; let to = s.to; while (to) { if (to.gain && !to.pan) me.loud = to.gain.value; if (to.pan) me.pan = to.pan.value; to = to.to } Object.assign(me, { name: x.buffer.name, loop: x.loop, rate: x.playbackRate.value, from: x.loopStart, to: x.loopEnd, at: clock.now, end: () => x.onended?.() }); heard.push(me) } })
    return s
  }
}
export const asked: string[] = []
/** From here on there is sound. What else is asked for goes to who was asked before. */
export function audio() {
  heard.length = tones.length = asked.length = 0; clock.now = 0; const before = globalThis.fetch
  vi.stubGlobal('AudioContext', Pretend); vi.stubGlobal('fetch', vi.fn((url: string, ...more: unknown[]) => { if (!`${url}`.includes('.sounds')) return (before as (...a: unknown[]) => unknown)(url, ...more); asked.push(url); return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(file()) }) }))
}
