import { count, rise, type Chance } from './chance'

/** A figure behind a bush: one of eight shapes and one of eight colours. */
export interface Hidden { id: string; shape: number; colour: number; wanted: boolean }
export interface Hiding { hidden: Hidden[]; /** Only those that look like this; null: everybody. */ like: { colour?: number; shape?: number } | null; /** They look out only now and then. */ ducks: boolean; /** How much of them looks out. */ peeks: number }

export function make(level: number, c: Chance): Hiding {
  const n = count(level, 4, 30), all = [0, 1, 2, 3, 4, 5, 6, 7], colour = c.int(8), shape = c.int(8), rest = <T>(list: T[], not: T) => list.filter(x => x !== not)
  const like = level < 11 ? null : level > 42 ? { colour, shape } : level % 2 ? { shape } : { colour }, right = like ? Math.max(3, Math.round(n * .4)) : n
  const wanted = Array.from({ length: right }, (_, i) => !like ? { shape: (i + shape) % 8, colour: (i + colour) % 8 } : { shape: like.shape ?? c.pick(all), colour: like.colour ?? c.pick(all) })
  // The others look like it in one way, when it is about two.
  const others = Array.from({ length: n - right }, (_, i) => like!.shape !== undefined && like!.colour !== undefined ? i % 3 === 0 ? { shape: c.pick(rest(all, shape)), colour: c.pick(rest(all, colour)) } : i % 3 === 1 ? { shape, colour: c.pick(rest(all, colour)) } : { shape: c.pick(rest(all, shape)), colour }
    : { shape: like!.shape === undefined ? c.pick(all) : c.pick(rest(all, shape)), colour: like!.colour === undefined ? c.pick(all) : c.pick(rest(all, colour)) })
  return { hidden: c.mix([...wanted.map(x => ({ ...x, wanted: true })), ...others.map(x => ({ ...x, wanted: false }))]).map((x, i) => ({ ...x, id: `f${i}` })), like, ducks: level > 24, peeks: rise(level, .56, .38) }
}
