/** What one hears in the games besides the voice: tools, animals and figures, and the tune at the end of a level. All of it is one file (scripts/sounds.mjs), of which a clip is cut out and played. */
import { effect } from '@preact/signals'
import { hears, place } from '../kids/sound'
import file from './sounds/games.sounds?url'

export { hears }
/** Those that go on for as long as something works, without a seam. */
export const ROUND = ['shower', 'dryer', 'teeth', 'spray', 'drill', 'fry', 'mixer', 'pour', 'heart', 'lulla'] as const
/** What a child calls when it is glad. */
export const CALLS = ['yay', 'hehe', 'haha', 'woohoo', 'wow', 'yes', 'ooh'] as const
export const ALL = [...ROUND, ...CALLS, 'munch', 'crisp', 'slurp', 'sip', 'gurgle', 'lick', 'burp', 'mmm', 'yum', 'shaker', 'ding', 'swish', 'beep', 'coin', 'snip', 'comb', 'foam', 'towel', 'plop', 'chop', 'crunch', 'nibble', 'coo', 'trex', 'tri', 'stego', 'brachio', 'ankylo', 'raptor', 'spino', 'iguano', 'diplo', 'carno', 'styraco', 'pachy', 'theri', 'dilo', 'compso', 'chirp', 'dog', 'cat', 'purr', 'squeak', 'duck', 'owl', 'frog', 'yeah', 'horn', 'toot', 'train'] as const
export type Sound = typeof ALL[number]
/** Those of a kind: `dog1`, `dog2`, … */
export const of = (names: readonly string[], kind: Sound) => names.filter(n => n.startsWith(kind) && /^\d*$/.test(n.slice(kind.length)))
/** `pan`: from the left (-1) to the right (1). */
interface How { pitch?: number; pan?: number; loud?: number }

/** In the file all are as loud for an ear. What a child does itself is heard best; who is there talks softly, about half as loud. */
const LOUD: Partial<Record<Sound, number>> = { heart: .5, lulla: .26, coo: .3, trex: .34, tri: .3, stego: .3, brachio: .34, ankylo: .3, raptor: .2, spino: .3, iguano: .3, diplo: .34, carno: .3, styraco: .3, pachy: .28, theri: .22, dilo: .2, compso: .18, chirp: .22, yay: .22, hehe: .22, haha: .2, woohoo: .2, wow: .22, yes: .22, ooh: .22, burp: .42, mmm: .4, yum: .42, fry: .22, mixer: .22, pour: .3, dog: .3, cat: .3, purr: .3, duck: .28, owl: .3, frog: .28, squeak: .22, yeah: .34, horn: .22, toot: .3, train: .4, beep: .42, comb: .4, towel: .38, shower: .32, dryer: .28, spray: .3, drill: .25, plop: .6, chop: .95, crunch: .8, nibble: .6, foam: .55 }, OTHERS = .45
/** A sound that comes so late (ms) does not belong to anything any more. What works is over so long after it was last said. */
const LATE = 900, OVER = 280
/** Of what goes round there is so much more on both sides, in seconds; so long it takes to come and to go; and strokes overlap by so much. */
const MARGIN = .15, IN = .05, OUT = .14, LAPS = .06

interface Sounds { index: Record<string, [number, number, number?]>; clips: ArrayBuffer }
let all: Promise<Sounds> | undefined
const cut = new Map<string, Promise<AudioBuffer>>(), last = new Map<Sound, string>()
/** All of them at once: after that nothing has to be fetched. */
export function loadSounds(): Promise<Sounds> {
  if (!all) {
    all = fetch(file).then(async r => { if (!r.ok) throw new Error('no sounds'); const b = await r.arrayBuffer(), long = new DataView(b).getUint32(0, true); return { index: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, long))) as Sounds['index'], clips: b.slice(4 + long) } })
    all.catch(() => { all = undefined })
  }
  return all
}

interface Plays { source: AudioBufferSourceNode; gain: GainNode; to: AudioContext; long: number }
/** Everything that is heard now. */
const now = new Set<Plays>()
async function start(kind: Sound, { pitch = 1, pan = 0, loud = 1 }: How, wanted: () => boolean = () => true): Promise<Plays | undefined> {
  const to = place(), since = Date.now()
  if (!to || !hears.peek()) return undefined
  const { index, clips } = await loadSounds(), names = of(Object.keys(index), kind), others = names.filter(n => names.length === 1 || n !== last.get(kind)), name = others[Math.floor(Math.random() * others.length)]!, [at, bytes, round] = index[name]!
  last.set(kind, name)
  let clip = cut.get(name); if (!clip) { clip = to.decodeAudioData(clips.slice(at, at + bytes)); cut.set(name, clip) }
  const buffer = await clip
  if (!wanted() || !hears.peek() || !round && Date.now() - since > LATE) return undefined
  const source = to.createBufferSource(), gain = to.createGain(), t = to.currentTime, much = loud * (LOUD[kind] ?? OTHERS), side = pan ? to.createStereoPanner?.() : undefined
  source.buffer = buffer; source.playbackRate.value = pitch; source.connect(gain)
  if (round) { source.loop = true; source.loopStart = MARGIN; source.loopEnd = MARGIN + round; gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(much, t + IN) } else gain.gain.value = much
  if (side) { side.pan.value = pan; gain.connect(side); side.connect(to.destination) } else gain.connect(to.destination)
  const plays = { source, gain, to, long: buffer.duration / pitch }; now.add(plays); source.onended = () => now.delete(plays)
  if (round) source.start(t, MARGIN); else source.start()
  return plays
}
function stop(p: Plays) {
  now.delete(p); const t = p.to.currentTime
  try { p.gain.gain.cancelScheduledValues(t); p.gain.gain.setTargetAtTime(0, t, OUT / 4); p.source.stop(t + OUT) } catch { /* it was over */ }
}

/** One of this kind, another one than the last time. */
export function sound(kind: Sound, how: How = {}) { start(kind, how).catch(() => { /* one sees what happens */ }) }
/** Goes on until what it gives is called. */
export function runs(kind: Sound): () => void {
  let on = true, plays: Plays | undefined
  start(kind, {}, () => on).then(p => { plays = p }, () => {})
  return () => { on = false; if (plays) stop(plays) }
}
const strokes = new Map<Sound, { until: number }>(), rounds = new Map<Sound, { off: () => void; timer: ReturnType<typeof setTimeout> }>(), goesRound = (k: Sound) => (ROUND as readonly Sound[]).includes(k)
/** This is working now: said again and again, for as long as it does. Water goes on until it is no longer said; a comb makes stroke after stroke. */
export function works(kind: Sound) {
  if (!hears.peek()) return
  if (goesRound(kind)) {
    const was = rounds.get(kind), over = () => { rounds.get(kind)?.off(); rounds.delete(kind) }
    if (was) clearTimeout(was.timer)
    rounds.set(kind, { off: was?.off ?? runs(kind), timer: setTimeout(over, OVER) }); return
  }
  const t = place()?.currentTime
  if (t === undefined || t < (strokes.get(kind)?.until ?? 0)) return
  const mine = { until: Infinity }, none = () => { if (strokes.get(kind) === mine) strokes.delete(kind) }; strokes.set(kind, mine)
  start(kind, {}).then(p => { if (p) mine.until = p.to.currentTime + p.long - LAPS; else none() }, none)
}
let later: ReturnType<typeof setTimeout> | undefined
/** Nothing any more. */
export function silence() { clearTimeout(later); rounds.forEach(r => { clearTimeout(r.timer); r.off() }); rounds.clear(); strokes.clear(); [...now].forEach(stop) }
effect(() => { if (!hears.value) silence() })

/** Each note: when (in seconds), how high (in half tones from c), and how long. The last ones sound together. */
type Note = readonly [number, number, number]
const TUNES: readonly (readonly Note[])[] = [
  [[0, 0, .2], [.12, 4, .2], [.24, 7, .2], [.36, 12, .3], [.56, 7, .2], [.7, 12, 1], [.7, 16, 1], [.7, 19, 1]],
  [[0, 7, .16], [.14, 7, .16], [.28, 7, .16], [.42, 12, .4], [.7, 9, .2], [.84, 11, .2], [.98, 12, 1], [.98, 16, 1], [.98, 7, 1]],
  [[0, 12, .18], [.13, 11, .18], [.26, 12, .18], [.39, 16, .3], [.6, 14, .18], [.73, 16, .18], [.86, 19, 1], [.86, 12, 1], [.86, 16, 1]],
  [[0, 5, .2], [.15, 9, .2], [.3, 12, .3], [.5, 7, .2], [.65, 11, .2], [.8, 14, .3], [1, 12, 1], [1, 16, 1], [1, 24, 1]],
]
const C = 523.25, GLAD: readonly Sound[][] = [['yeah'], ['horn'], ['horn', 'horn'], ['yeah', 'horn']]
let latest = -1
/** Bells, a glitter over the last notes, and somebody who is glad. */
export function party() {
  const to = place(); if (!to || !hears.peek()) return
  const others = TUNES.map((_, i) => i).filter(i => i !== latest); latest = others[Math.floor(Math.random() * others.length)]!
  const tune = TUNES[latest]!, end = tune.at(-1)![0], t = to.currentTime + .02, ring = (at: number, tone: number, long: number, much: number) => {
    for (const [times, part, type] of [[1, 1, 'triangle'], [2, .4, 'sine'], [3, .16, 'sine']] as const) {
      const high = C * 2 ** (tone / 12) * times; if (high >= to.sampleRate / 2) continue // nobody can play that, nor hear it
      const o = to.createOscillator(), g = to.createGain(); o.type = type; o.frequency.value = high
      g.gain.setValueAtTime(.0001, t + at); g.gain.linearRampToValueAtTime(much * part, t + at + .008); g.gain.exponentialRampToValueAtTime(.0001, t + at + long + .15); o.connect(g); g.connect(to.destination); o.start(t + at); o.stop(t + at + long + .2)
    }
  }
  tune.forEach(n => ring(...n, .15)); for (let i = 0; i < 9; i++) ring(end + .08 + i * .055, 24 + [0, 4, 7, 12, 16, 19, 24, 28, 31][i]!, .18, .028)
  GLAD[Math.floor(Math.random() * GLAD.length)]!.forEach((k, i) => { if (i) later = setTimeout(() => sound(k, { pitch: 1.12 }), 700); else sound(k) })
}
