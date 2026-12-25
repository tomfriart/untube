/** Every line the voice can say. Only for scripts/voice.mjs, which makes them, and for the test that none is missing: the app looks them up in the file. */
import { WORDS } from './words'

export const linesOf = (language: 'en' | 'nl') => [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(WORDS[language].letter)
