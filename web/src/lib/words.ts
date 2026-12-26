/** What UnTube says, in the language of whoever has it open.
    The English text stands in the code and is the key; words/nl.ts has the Dutch and comes along for Dutch only.
    A page has one language, from its start to its end: another one loads it anew. */
import { read, write } from './storage'

export type Language = 'en' | 'nl'
/** `auto`: that of the device. */
export type Choice = Language | 'auto'
type Part = string | number | false | null | undefined
/** With `{0}`, `{1}` where something comes in. A function where one text is not enough, such as for one and for more. */
export type Words = Record<string, string | ((...of: string[]) => string)>

const KEY = 'untube_language', ME = 'untube_me'
export let language: Language = 'en'
/** How numbers and days are written. */
export let NUMBERS = 'en', DAYS = 'en-GB'
let words: Words | null = null, server: Words | null = null

export function speak(next: Language, here: Words | null = null, ofServer: Words | null = here) {
  language = next; words = here; server = ofServer
  ;[NUMBERS, DAYS] = next === 'nl' ? ['nl-BE', 'nl-BE'] : ['en', 'en-GB']
}

const text = (p: Part) => p === false || p == null ? '' : typeof p === 'number' && !Number.isFinite(p) ? '' : String(p)
const fill = (into: string, of: string[]) => into.replace(/\{(\d)\}/g, (_, n: string) => of[+n] ?? '')
const has = (list: Words | null, key: string) => list && Object.hasOwn(list, key) ? list[key]! : null
const keys = new WeakMap<TemplateStringsArray, string>()
const keyOf = (parts: TemplateStringsArray) => { let k = keys.get(parts); if (k === undefined) keys.set(parts, k = parts.reduce((all, p, i) => `${all}{${i - 1}}${p}`)); return k }

/** msg`Mark as seen`, msg`${3} of ${12} seen` */
export function msg(parts: TemplateStringsArray, ...of: Part[]): string {
  const said = of.map(text), mine = words && has(words, keyOf(parts))
  if (typeof mine === 'function') return mine(...said)
  return mine ? fill(mine, said) : parts.reduce((all, p, i) => all + said[i - 1]! + p)
}
/** The same for a text that comes from somewhere else, such as a list. */
export function tr(key: string): string {
  const mine = has(words, key)
  return typeof mine === 'string' ? mine : key
}

let patterns: [RegExp, string | ((...of: string[]) => string)][] | null = null
/** What the server says: always in English, with names and numbers already in it. The longest sentence that fits counts. */
export function said(key: string): string {
  if (!server) return key
  const mine = has(server, key)
  if (typeof mine === 'string') return mine
  patterns ??= Object.entries(server).filter(([k]) => k.includes('{0}')).sort(([a], [b]) => b.length - a.length).map(([k, v]) => [new RegExp(`^${k.split(/\{\d\}/).map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([^]+?)')}$`), v])
  for (const [is, v] of patterns) { const found = is.exec(key); if (found) return typeof v === 'function' ? v(...found.slice(1)) : fill(v, found.slice(1)) }
  return key
}

export const isChoice = (v: unknown): v is Choice => v === 'auto' || v === 'en' || v === 'nl'
const ofDevice = (): Language => {
  for (const l of navigator.languages ?? []) { const two = l.slice(0, 2).toLowerCase(); if (two === 'nl' || two === 'en') return two }
  return 'en'
}
const fits = (c: Choice): Language => c === 'auto' ? ofDevice() : c
/** The language to begin with: of who had it open last, otherwise the last one chosen on this device. */
export function start(): Language {
  const last = read<{ language?: unknown } | null>(ME, null, (v): v is { language?: unknown } => !!v && typeof v === 'object')?.language
  return fits(isChoice(last) ? last : read<Choice>(KEY, 'auto', isChoice))
}
/** Keeps a choice for the next start of the page, and says whether that has to come now: this one has another language. */
export function follow(choice: unknown, keep = true): boolean {
  if (!isChoice(choice)) return false
  if (keep) write(KEY, choice)
  // Where nothing can be stored the page would start in the old language again, and again.
  return fits(choice) !== language && start() !== language
}
