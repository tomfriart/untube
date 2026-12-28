/** Every line the voice can say. Only for scripts/voice.mjs, which makes them, and for the test that none is missing: the app looks them up in the file. */
import { MORE, THINGS } from './things'
import { WORDS } from './words'

export function linesOf(language: 'en' | 'nl') {
  const { letter, isFor, thing, planets, dinos } = WORDS[language]
  return [...[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(letter), ...Array.from({ length: 100 }, (_, i) => `${i + 1}`), ...[...THINGS, ...MORE].map(t => isFor(thing[t][0]!, t)), ...Object.values(planets.is), ...Object.values(dinos.name)]
}
