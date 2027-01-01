/** What a game keeps of itself, so that a child can leave it and go on later. */
import { createContext } from 'preact'
import { useContext, useRef, useState } from 'preact/hooks'

/** By name; what is a function is worked out when it is written down. */
export type Bits = Readonly<Record<string, unknown>>
export interface Keeper { /** As it was left. */ readonly had: Bits; set: (name: string, value: unknown) => void; /** Something that changes all the time by itself: looked at when the rest is written down. */ also: (name: string, value: () => unknown) => void; /** One more, or one less, thing is on its way: until it is there, nothing is kept. */ waits: (by: number) => void; /** Something else belongs to it that changed, such as what is said: told too, once the child did anything. */ again: () => void; /** What just changed still counts, and from now on nothing any more. */ close: () => void }
/** `tell`: with all of it, each time it changed and nothing is on its way. */
export function keeper(had: Bits, tell: (bits: Bits) => void): Keeper {
  let now = had, told: Bits | null = had, pending = 0, planned = false, closed = false
  const besides: Record<string, () => unknown> = {}
  const look = () => { planned = false; if (closed || pending > 0 || now === told) return; told = now; tell({ ...now, ...besides }) }
  // After all that belongs to one tap.
  const plan = () => { if (!planned && !closed) { planned = true; queueMicrotask(look) } }
  return {
    had, also: (name, value) => { besides[name] = value }, close: () => { if (planned) look(); closed = true },
    set: (name, value) => { if (now[name] === value) return; now = { ...now, [name]: value }; plan() },
    again: () => { if (Object.keys(now).length) { told = null; plan() } },
    waits: by => { pending += by; if (pending <= 0) plan() },
  }
}
/** Six digits of a number are more than one can see, and take less room. */
const short = (v: unknown): unknown => typeof v === 'number' ? Number.isInteger(v) ? v : Number(v.toPrecision(6)) : Array.isArray(v) ? v.map(short) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, short(x)])) : v
export const settled = (bits: Bits): Bits => Object.fromEntries(Object.entries(bits).map(([k, v]) => [k, short(typeof v === 'function' ? v() : v)]))

/** None outside of a level: then nothing is kept. */
export const Keep = createContext<Keeper | null>(null)
/** To keep something that is no state. */
export const useKeep = () => useContext(Keep)
/** What was kept under this name, as long as it makes sense. */
export function useHad<T>(name: string, fits: (v: T) => boolean = () => true): T | undefined { const had = useContext(Keep)?.had[name] as T | undefined; return had !== undefined && fits(had) ? had : undefined }
/** Whether the child goes on with what it left: then nothing is said or shown as at a beginning. */
export function useGoesOn(): boolean { const keep = useContext(Keep); return useRef(!!keep && Object.keys(keep.had).length > 0).current }
/** A state that what happens later can read as it is by then. With a `name` it is there again when the child comes back. */
export function useNow<S>(first: S | (() => S), name = '', fits?: (v: S) => boolean): [S, { current: S }, (next: S) => void] {
  const keep = useContext(Keep), had = useHad<S>(name, fits), [s, set] = useState<S>(had !== undefined ? () => had : first), ref = useRef(s)
  return [s, ref, next => { ref.current = next; set(() => next); if (name) keep?.set(name, next) }]
}
/** The same, for who only needs the state. */
export function useKept<S>(first: S | (() => S), name: string): [S, (next: S | ((was: S) => S)) => void] { const [s, now, set] = useNow(first, name); return [s, next => set(typeof next === 'function' ? (next as (was: S) => S)(now.current) : next)] }
