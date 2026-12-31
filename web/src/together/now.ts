/** The little that the rest of UnTube has to know of watching together. Its parts come along once somebody does. */
import { signal } from '@preact/signals'
import type { Session } from './session'

export interface Plan { id: string; title: string; picture: string; duration: number; /** Its player waits for the others. */ rest: () => void }
/** What somebody shares from this page, wherever they go in UnTube. */
export const party = signal<Session | null>(null)
/** What the window is about in which one chooses with whom. */
export const planning = signal<Plan | null>(null)
