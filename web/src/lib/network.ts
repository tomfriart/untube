/** Whether this device is on Wi-Fi or on mobile data, as far as that can be known. Only Android's browsers say it. Safari never does, so an iPhone or iPad goes by where it comes from. */
import { signal } from '@preact/signals'
import { thisDevice } from '../door/device'

/** What the server makes of this device's address, with every answer. home: the network of the server; known: one that somebody called Wi-Fi; away: any other. */
type Seen = 'home' | 'known' | 'away'
export const seen = signal<Seen | ''>('')
export const heard = (said: string | null) => { if (said === 'home' || said === 'known' || said === 'away') seen.value = said }

const LINES: Record<string, 'wifi' | 'mobile'> = { wifi: 'wifi', ethernet: 'wifi', cellular: 'mobile' }
const line = (navigator as Navigator & { connection?: EventTarget & { type?: string } }).connection, says = () => LINES[line?.type ?? ''] ?? null
/** What the device itself says. */
export const told = signal(says())
line?.addEventListener?.('change', () => { told.value = says() })

/** A computer is never on mobile data, as far as UnTube is concerned. */
export const moves = thisDevice().kind !== 'computer'
export const mobile = () => told.value ? told.value === 'mobile' : moves && seen.value === 'away'
