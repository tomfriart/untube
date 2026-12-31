/** What a child hears in the games: the voice that names a letter, a number, a planet or a dinosaur, of which every line was made beforehand, and the place where all sounds go. The other sounds are in games/sounds.ts. */
import { computed, signal } from '@preact/signals'
import english from '../games/voice/en.voice?url'
import englishFilms from '../games/voice/film-en.voice?url'
import dutchFilms from '../games/voice/film-nl.voice?url'
import dutch from '../games/voice/nl.voice?url'
import englishSky from '../games/voice/sky-en.voice?url'
import dutchSky from '../games/voice/sky-nl.voice?url'
import { me } from '../data/me'
import { read, write } from '../lib/storage'
import { hill } from './state'

/** So late a line says nothing any more to a child that is busy already. */
const LATE = 4000
interface Voice { index: Record<string, [number, number]>; clips: ArrayBuffer }

let audio: AudioContext | undefined
/** A browser only makes a sound after a tap. On an iPhone or iPad also with the ringer off, as a video does. */
export function wake() {
  try {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext, session = (navigator as unknown as { audioSession?: { type: string } }).audioSession
    if (!audio && A) { if (session) session.type = 'playback'; audio = new A() }
    if (audio && audio.state !== 'running') void audio.resume()
  } catch { /* then without sound: one sees what to do */ }
}
/** Where a sound goes, once there may be one. */
export const place = () => audio?.state === 'running' ? audio : undefined

/** Whether whoever looks after the child wants a voice. */
export const voiceOn = computed(() => !!hill.value?.games?.aloud)
/** And whether tools, animals and the end of a level may be heard. */
export const soundsOn = computed(() => !!hill.value?.games?.sounds)
/** The children that turned it off themselves, on this device. */
const KEY = 'kids_quiet', quiet = signal(read(KEY, [], (v): v is number[] => Array.isArray(v) && v.every(id => typeof id === 'number')))
/** Its loudspeaker is on: that is about everything there is to hear. */
export const loud = computed(() => !quiet.value.includes(me.value?.id ?? 0))
export const speaks = computed(() => voiceOn.value && loud.value)
export const hears = computed(() => soundsOn.value && loud.value)
export function speak(on: boolean) {
  const id = me.peek()?.id ?? 0, others = quiet.peek().filter(q => q !== id)
  if (!on) hush()
  quiet.value = on ? others : [...others, id]; write(KEY, quiet.peek())
}
const voices = new Map<string, Promise<Voice>>()
const inDutch = () => hill.peek()?.language === 'nl'
/** What only one game says is in a file of its own: `film` the dinosaurs, `sky` the films of the planets. */
const MORE = { film: [englishFilms, dutchFilms], sky: [englishSky, dutchSky] } as const, ofMore = (what: keyof typeof MORE) => MORE[what][inDutch() ? 1 : 0]
function load(url: string): Promise<Voice> {
  let got = voices.get(url)
  if (!got) {
    got = fetch(url).then(async r => { if (!r.ok) throw new Error('no voice'); const all = await r.arrayBuffer(), long = new DataView(all).getUint32(0, true); return { index: JSON.parse(new TextDecoder().decode(new Uint8Array(all, 4, long))) as Voice['index'], clips: all.slice(4 + long) } })
    voices.set(url, got); got.catch(() => voices.delete(url))
  }
  return got
}
/** The whole voice at once: after that nothing has to be fetched. */
export const loadVoice = () => load(inDutch() ? dutch : english)
/** From here on those lines are known too. */
export const loadMore = (what: keyof typeof MORE): Promise<unknown> => load(ofMore(what)).catch(() => { /* then without: one sees what it is about */ })

let turn = 0, plays: AudioBufferSourceNode | undefined
export function hush() { turn++; try { plays?.stop() } catch { /* it was over */ } plays = undefined }
/** The voice says something now: nobody talks through it. */
export const talks = () => plays !== undefined
/** Says these lines after each other, and nothing else any more. The promise is kept once that is over, was stopped, or could not be. */
export function say(...lines: string[]): Promise<void> {
  hush()
  const to = audio
  if (!to || !speaks.peek()) return Promise.resolve()
  const mine = turn, since = Date.now()
  return (async () => {
    const [spoken] = await Promise.all([Promise.all([loadVoice(), ...(['film', 'sky'] as const).map(what => voices.get(ofMore(what))?.catch(() => undefined))]), to.state === 'running' || to.resume()])
    if (mine !== turn || Date.now() - since > LATE) return
    for (const line of lines) {
      const from = spoken.find(v => v?.index[line]), at = from?.index[line]
      if (!at) continue
      const buffer = await to.decodeAudioData(from!.clips.slice(at[0], at[0] + at[1]))
      if (mine !== turn) return
      await new Promise<void>(over => { const s = to.createBufferSource(); plays = s; s.buffer = buffer; s.connect(to.destination); s.onended = () => over(); s.start() })
      if (mine !== turn) return
      plays = undefined
    }
  })().catch(() => { /* without a voice one sees what to do */ })
}
