/** Reads a title aloud, with a voice that is on the device itself: with others the text goes to a company. */
import { computed, signal } from '@preact/signals'
import { hill } from './state'

const speech = () => globalThis.speechSynthesis as SpeechSynthesis | undefined
const all = signal<SpeechSynthesisVoice[]>([])
export const voice = computed(() => hill.value?.aloud ? all.value.find(v => v.localService && v.lang.toLowerCase().startsWith(hill.value!.language)) : undefined)

/** Some browsers know their voices only a moment later. */
export function findVoices(): () => void {
  const s = speech(), look = () => { all.value = s?.getVoices() ?? [] }
  look()
  s?.addEventListener?.('voiceschanged', look)
  return () => { s?.removeEventListener?.('voiceschanged', look); s?.cancel() }
}
export function say(text: string) {
  const s = speech(), v = voice.peek()
  if (!s || !v) return
  const it = new SpeechSynthesisUtterance(text)
  it.voice = v; it.lang = v.lang; it.rate = .9
  s.cancel(); s.speak(it)
}
export const hush = () => speech()?.cancel()
export const reads = () => !!speech()?.speaking
