/** Games that a child left in the middle. The server keeps them, so that they go on on another device too; what it does not know yet is told later. */
import { signal } from '@preact/signals'
import { limit } from '../data/sync'
import { lost } from '../kids/state'
import { api, type ApiError } from '../lib/api'
import type { GameId } from './list'

export type Left = GameId | 'sheet'
interface Save { level: number; /** What the game wrote, or how to ask it. */ state: unknown }
/** So long until the server hears of it, or hears it again; so long one waits for it before a game begins; and what a page that closes can still send. */
const EVERY = 5000, AGAIN = 30_000, SLOW = 2500, LARGE = 60_000

const all = signal<Readonly<Partial<Record<Left, Save>>>>({}), untold = new Map<Left, Save | null>()
/** Whether one can begin: what was left is known, or takes too long. */
export const ready = signal(false)
let of = 0, timer: ReturnType<typeof setTimeout> | undefined, telling: Promise<void> | undefined

const text = (v: unknown) => JSON.stringify(typeof v === 'function' ? v() : v)
/** Where this game was left. */
export function saved(game: Left): Save | undefined { const s = all.value[game]; return s && { level: s.level, state: JSON.parse(text(s.state)) as unknown } }
/** At which level, for who only wants to know whether there is one. */
export const leftAt = (game: Left) => all.value[game]?.level

const plan = (ms: number) => { timer ??= setTimeout(() => { timer = undefined; void tell() }, ms) }
/** One after another: what is told last is what stays. */
async function tellAll() {
  for (let next = [...untold][0]; next; next = [...untold][0]) {
    const [game, save] = next, path = `/api/kids/games/${game}/saved`, state = save && text(save.state), mine = of
    try { await api(path, save ? { method: 'PUT', json: { level: save.level, state: JSON.parse(state!) as unknown }, ...(state!.length < LARGE && { keepalive: true }) } : { method: 'DELETE', keepalive: true }) }
    catch (e) { const { status } = e as ApiError; if (!status || status >= 500) { if (!status) lost.value = true; if (mine === of) plan(AGAIN); return } } // what it refuses it will always refuse
    if (mine === of && untold.get(game) === save) untold.delete(game)
  }
}
const tell = (): Promise<void> => telling ??= tellAll().finally(() => { telling = undefined })
/** Now, and not in a while: the game is left, or the page. */
export function flush() { clearTimeout(timer); timer = undefined; if (untold.size) void tell() }
const change = (game: Left, save: Save | null) => { untold.set(game, save); const { [game]: _, ...others } = all.peek(); all.value = save ? { ...others, [game]: save } : others; plan(EVERY) }
export const put = (game: Left, level: number, state: () => unknown) => change(game, { level, state })
export const forget = (game: Left) => { if (all.peek()[game]) change(game, null) }

/** Of somebody else, nothing of it is known. */
export const drop = () => { clearTimeout(timer); timer = undefined; untold.clear(); all.value = {} }
/** What this child left, each time it comes to the games: it may have played on another device. */
export async function load(who: number) {
  if (of !== who) { of = who; drop() }
  ready.value = false
  const slow = setTimeout(() => { ready.value = true }, SLOW)
  try {
    await tell()
    const { saved } = await api<{ saved: Partial<Record<Left, Save>> }>('/api/kids/games/saved', { signal: limit() })
    if (of === who) { const now = { ...saved }; for (const [game, save] of untold) if (save) now[game] = save; else delete now[game]; all.value = now }
  } catch { /* then with what is known here */ } finally { clearTimeout(slow); ready.value = true }
}
