/** The themes: Expressive, which is the app as it is, and those laid over it. */
import { signal } from '@preact/signals'

export type Skin = 'expressive' | 'glass' | 'dot'
/** Fetched when one is first chosen, so nobody waits for a theme they do not use. */
const FILES = { glass: () => import('../skins/glass'), dot: () => import('../skins/dot') }
export const isSkin = (v: unknown): v is Skin => v === 'expressive' || (typeof v === 'string' && Object.hasOwn(FILES, v))

/** The one on screen, and its icons. Those of Expressive are part of the app. */
export const skin = signal<Skin>('expressive')
export const outlines = signal<ReadonlyMap<string, string> | null>(null)
export const outlinesOf = async (s: Skin) => s === 'expressive' ? null : (await FILES[s]()).OUTLINES

/** Colour of the page, for the bar of the browser. The same as --sf in their style files. */
export const GROUND = { glass: { dark: '#000000', light: '#f2f2f7' }, dot: { dark: '#000000', light: '#efefed' } }
