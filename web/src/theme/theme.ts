/** Which theme and colour are shown. The first paint is done by index.html. */
import { signal } from '@preact/signals'
import { read, write } from '../lib/storage'
import { ACCENTS, ROLES, type Accent, type AccentChoice, type Tokens } from './accents'
import { SWATCHES } from './swatches.generated'

export type Theme = 'auto' | 'light' | 'dark'
type Both = { dark: Tokens; light: Tokens }
interface Saved { theme: Theme; accent: AccentChoice; hex: string; vars: Both | null }

export const theme = signal<Theme>('auto')
export const accent = signal<AccentChoice>('blue')
export const customColour = signal('')
let vars: Both | null = null

const KEY = 'untube_theme'
const HEX = /^#[0-9a-f]{6}$/
const isTheme = (v: unknown): v is Theme => v === 'auto' || v === 'light' || v === 'dark'
const isAccent = (v: unknown): v is Accent => (ACCENTS as readonly unknown[]).includes(v)
const isTokens = (v: unknown): v is Tokens => !!v && typeof v === 'object'
  && Object.keys(ROLES).every(k => HEX.test(String((v as Record<string, unknown>)[k])))
const isSaved = (v: unknown): v is Saved => {
  if (!v || typeof v !== 'object') return false
  const s = v as Saved
  if (!isTheme(s.theme)) return false
  return s.accent === 'custom' ? HEX.test(s.hex) && !!s.vars && isTokens(s.vars.dark) && isTokens(s.vars.light) : isAccent(s.accent)
}

const darkDevice = () => matchMedia('(prefers-color-scheme: dark)')
const isDark = () => theme.value === 'auto' ? darkDevice().matches : theme.value === 'dark'

/** Counts every change of the colours on screen. */
export const painted = signal(0)
function paint() {
  const root = document.documentElement, dark = isDark()
  root.dataset.theme = dark ? 'dark' : 'light'
  root.dataset.accent = accent.value
  const own = accent.value === 'custom' && vars ? vars[dark ? 'dark' : 'light'] : null
  for (const role of Object.keys(ROLES) as (keyof Tokens)[]) {
    if (own) root.style.setProperty(`--${role}`, own[role])
    else root.style.removeProperty(`--${role}`)
  }
  const bar = own ? own.c2 : SWATCHES[accent.value === 'custom' ? 'blue' : accent.value][dark ? 'dark' : 'light']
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
  if (!trying) write(KEY, { theme: theme.value, accent: accent.value, hex: customColour.value, vars: accent.value === 'custom' ? vars : null } satisfies Saved)
}

export function initTheme() {
  const s = read<Saved>(KEY, { theme: 'auto', accent: 'blue', hex: '', vars: null }, isSaved)
  theme.value = s.theme
  accent.value = s.accent
  customColour.value = s.hex || ''
  vars = s.vars
  madeFor = vars ? customColour.value : ''
  darkDevice().addEventListener('change', () => { if (theme.value === 'auto') paint() })
  paint()
}

export function setTheme(t: Theme) { theme.value = t; keep() }

let latest = 0
/** The colour that `vars` belong to, so that the same one is not worked out twice. */
let madeFor = ''
export async function setAccent(a: AccentChoice, hex = customColour.value): Promise<void> {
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
  accent.value = a
  keep()
}

/** Settings from the server are the truth; the stored copy only avoids a flash. */
export async function adoptSettings(s: { theme?: unknown; accent?: unknown; accent_custom?: unknown }): Promise<void> {
  if (isTheme(s.theme) && s.theme !== theme.value) setTheme(s.theme)
  if (trying) return
  const hex = String(s.accent_custom ?? '')
  if (s.accent === 'custom') {
    if (HEX.test(hex) && (accent.value !== 'custom' || hex !== customColour.value)) await setAccent('custom', hex)
  } else if (isAccent(s.accent) && s.accent !== accent.value) {
    await setAccent(s.accent)
  }
}
