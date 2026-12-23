/** Which theme and colours are shown. The first paint is done by index.html. */
import { batch, computed, signal, type Signal } from '@preact/signals'
import { read, write } from '../lib/storage'
import { ACCENTS, ROLES, type Accent, type AccentChoice, type Tokens } from './accents'
import { GROUND, isSkin, outlines, outlinesOf, skin, type Skin } from './skin'
import { SWATCHES } from './swatches.generated'

export { outlines, skin, type Skin }
/** Light or dark. */
export type Theme = 'auto' | 'light' | 'dark'
type Both = { dark: Tokens; light: Tokens }
interface Saved { theme: Theme; accent: AccentChoice; hex: string; vars: Both | null; /** Not there in what version 2.0 stored. */ skin?: Skin; tint?: number; colours?: boolean; strength?: number; dot?: AccentChoice; mono?: boolean }

export const theme = signal<Theme>('auto')
/** Dot is black and white until it is given a colour of its own. */
const main = signal<AccentChoice>('blue'), ofDot = signal<AccentChoice>('none')
const chosen = () => skin.value === 'dot' ? ofDot : main
/** The colour of the theme on screen, and the setting that holds it. */
export const accent = computed(() => chosen().value)
export const accentSetting = () => skin.value === 'dot' ? 'dot_accent' as const : 'accent' as const
/** One for all themes. */
export const customColour = signal('')
/** Of Glass: 0 lets most through, 100 least. */
export const glassTint = signal(55)
/** Of Glass: the page in the colours of the videos, and how strong, 0 to 100. */
export const glassColours = signal(true), glassStrength = signal(60)
/** Of Dot: pictures in black and white. */
export const mono = signal(false)
let vars: Both | null = null

const KEY = 'untube_theme'
const HEX = /^#[0-9a-f]{6}$/
const isTheme = (v: unknown): v is Theme => v === 'auto' || v === 'light' || v === 'dark'
const isAccent = (v: unknown): v is Accent => (ACCENTS as readonly unknown[]).includes(v)
const isTokens = (v: unknown): v is Tokens => !!v && typeof v === 'object'
  && Object.keys(ROLES).every(k => HEX.test(String((v as Record<string, unknown>)[k])))
const hasCustom = (s: Saved) => HEX.test(s.hex) && !!s.vars && isTokens(s.vars.dark) && isTokens(s.vars.light)
const isSaved = (v: unknown): v is Saved => {
  if (!v || typeof v !== 'object') return false
  const s = v as Saved
  return isTheme(s.theme) && (s.accent === 'custom' ? hasCustom(s) : isAccent(s.accent))
}

const darkDevice = () => matchMedia('(prefers-color-scheme: dark)')
const isDark = () => theme.value === 'auto' ? darkDevice().matches : theme.value === 'dark'

/** Counts every change of the colours on screen. */
export const painted = signal(0)
function paint() {
  const root = document.documentElement, mode = isDark() ? 'dark' : 'light', look = skin.value
  root.dataset.theme = mode
  root.dataset.skin = look
  root.dataset.accent = accent.value
  root.toggleAttribute('data-mono', look === 'dot' && mono.value)
  if (look === 'glass') root.style.setProperty('--tint', String(glassTint.value)); else root.style.removeProperty('--tint')
  const own = accent.value === 'custom' && vars ? vars[mode] : null
  for (const role of Object.keys(ROLES) as (keyof Tokens)[]) {
    if (own) root.style.setProperty(`--${role}`, own[role])
    else root.style.removeProperty(`--${role}`)
  }
  const bar = look !== 'expressive' ? GROUND[look][mode] : own ? own.c2 : SWATCHES[accent.value === 'custom' ? 'blue' : accent.value][mode]
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bar)
  painted.value = painted.peek() + 1
}

/** While a colour is only being tried: it is not stored, and settings that come in leave it alone. */
let trying = false
export const tryColour = (hex: string) => { trying = true; return setAccent('custom', hex) }
/** After this, setAccent sets what was chosen, or what was there before. */
export const stopTrying = () => { trying = false }

function keep() {
  paint()
  if (!trying) write(KEY, { theme: theme.value, accent: main.value, hex: customColour.value, vars: main.value === 'custom' || ofDot.value === 'custom' ? vars : null, skin: skin.value, tint: glassTint.value, colours: glassColours.value, strength: glassStrength.value, dot: ofDot.value, mono: mono.value } satisfies Saved)
}

/** How long the app waits for the files of a theme before it opens without them, in ms. */
const PATIENCE = 4000
/** Returns something to wait for when a theme has to be fetched first. */
export function initTheme(): Promise<unknown> | undefined {
  const s = read<Saved>(KEY, { theme: 'auto', accent: 'blue', hex: '', vars: null }, isSaved)
  theme.value = s.theme
  main.value = s.accent
  ofDot.value = isAccent(s.dot) || (s.dot === 'custom' && hasCustom(s)) ? s.dot : 'none'
  customColour.value = s.hex || ''
  vars = s.vars
  madeFor = vars ? customColour.value : ''
  if (isShare(s.tint)) glassTint.value = s.tint
  if (isShare(s.strength)) glassStrength.value = s.strength
  glassColours.value = s.colours !== false
  mono.value = s.mono === true
  darkDevice().addEventListener('change', () => { if (theme.value === 'auto') paint() })
  if (!isSkin(s.skin) || s.skin === 'expressive') { paint(); return undefined }
  return Promise.race([setSkin(s.skin), new Promise(r => setTimeout(r, PATIENCE))]).then(() => { if (skin.value !== s.skin) paint() })
}

export function setTheme(t: Theme) { theme.value = t; keep() }

const isShare = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 100
const toShare = (n: number) => Math.min(100, Math.max(0, Math.round(n)))
export function setTint(n: number) { glassTint.value = toShare(n); keep() }
export function setColours(on: boolean) { glassColours.value = on; keep() }
export function setStrength(n: number) { glassStrength.value = toShare(n); keep() }
export function setMono(on: boolean) { mono.value = on; keep() }

/** The theme that was last asked for; it may still be on its way. */
let wanted: Skin = skin.peek(), asked = 0
/** Shows a theme once all of it is there. `late`: another one was chosen meanwhile. */
export async function setSkin(s: Skin): Promise<'shown' | 'late' | 'failed'> {
  const turn = ++asked
  wanted = s
  try {
    const icons = await outlinesOf(s)
    if (turn !== asked) return 'late'
    batch(() => { skin.value = s; outlines.value = icons })
  } catch {
    if (turn !== asked) return 'late'
    wanted = skin.value
    return 'failed'
  }
  keep()
  return 'shown'
}

let latest = 0
/** The colour that `vars` belong to, so that the same one is not worked out twice. */
let madeFor = ''
export async function setAccent(a: AccentChoice, hex = customColour.value, of: Signal<AccentChoice> = chosen()): Promise<void> {
  const turn = ++latest
  if (a === 'custom') {
    const colour = hex.toLowerCase()
    if (!HEX.test(colour)) return
    if (colour !== madeFor) {
      const made = (await import('./custom')).customTokens(colour)
      if (turn !== latest) return // another colour was picked meanwhile
      vars = made
      madeFor = colour
    }
    customColour.value = colour
  }
  of.value = a
  keep()
}

interface Incoming { theme?: unknown; accent?: unknown; accent_custom?: unknown; skin?: unknown; glass_tint?: unknown; glass_colours?: unknown; glass_strength?: unknown; dot_accent?: unknown; dot_mono?: unknown }
/** Settings from the server are the truth; the stored copy only avoids a flash. */
export async function adoptSettings(s: Incoming): Promise<void> {
  if (isTheme(s.theme) && s.theme !== theme.value) setTheme(s.theme)
  if (isShare(s.glass_tint) && s.glass_tint !== glassTint.value) setTint(s.glass_tint)
  if (typeof s.glass_colours === 'boolean' && s.glass_colours !== glassColours.value) setColours(s.glass_colours)
  if (isShare(s.glass_strength) && s.glass_strength !== glassStrength.value) setStrength(s.glass_strength)
  if (typeof s.dot_mono === 'boolean' && s.dot_mono !== mono.value) setMono(s.dot_mono)
  if (isSkin(s.skin) && s.skin !== wanted) await setSkin(s.skin)
  if (trying) return
  const hex = String(s.accent_custom ?? '')
  for (const [a, of] of [[s.accent, main], [s.dot_accent, ofDot]] as const) {
    if (a === 'custom') {
      if (HEX.test(hex) && (of.value !== 'custom' || hex !== customColour.value)) await setAccent('custom', hex, of)
    } else if (isAccent(a) && a !== of.value) {
      await setAccent(a, undefined, of)
    }
  }
}
