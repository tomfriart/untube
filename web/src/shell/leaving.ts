import type { Card } from '../data/me'

/** What belongs to leaving (away.ts). Nobody waits longer than this for it. */
const LONGEST = 800
const curtain = () => Promise.race([import('./away').catch(() => null), new Promise<null>(r => setTimeout(r, LONGEST, null))])

/** Shows the page to sign in, behind a curtain if there is one. */
export const leaving = async (then: () => unknown): Promise<void> => { const c = await curtain(); if (c) await c.away(then); else await then() }
/** The same on the way into Kids. */
export const crossing = async (who: Card, from: Element | null): Promise<void> => { await (await curtain())?.across(who, from) }
