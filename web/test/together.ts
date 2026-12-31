/** A made-up party, as the server describes it. */
import type { One, State } from '../src/together/talk'
import { refuse } from './library'

export const one = (id: number, name: string, how: One['how'], more: Partial<One> = {}): One => ({ id, name, how, shape: '', tint: 0, photo: 0, draw: id, person: how === 'guest' ? 0 : id, ...more })
export const ROBIN = one(1, 'Robin', 'host'), SAM = one(2, 'Sam', 'member', { person: 3, draw: 3 }), MILA = one(3, 'Mila', 'guest', { draw: 103 })
/** The boat rests at its beginning, and Robin is alone. `you`: whose page it is. */
export const state = (more: Partial<State> = {}): State => ({ t: 1, n: 1, video: { id: 'boat', kind: 'video', title: 'Restoring a rowing boat', duration: 600 }, at: 0, paused: true, waits: false, rate: 1, looking: false, quiet: 0, may: true, you: 1, host: 1, people: [ROBIN], said: null, ...more })
export const said = (who: One, what: NonNullable<State['said']>['what'], more: Partial<NonNullable<State['said']>> = {}): State['said'] => ({ n: 1, who: who.id, name: who.name, what, ...more })
/** Answers for one seat. `now` is what it hears; `hear` changes that, and lets the page ask at once. */
export function party(first: Partial<State> = {}) {
  const p = { now: state(first), /** What it says once there is no more. */ end: null as null | [status: number, body: object], t: 0, did: [] as unknown[], left: 0, hear: (more: Partial<State>) => { p.now = { ...p.now, ...more }; document.dispatchEvent(new Event('visibilitychange')) } }
  return Object.assign(p, { answers: {
    'POST /together/CODE/SEAT/now': ({ body }: { body: unknown }) => { const { did } = body as { did?: unknown }; if (did) p.did.push(did); return p.end ? refuse(...p.end) : { ...p.now, t: ++p.t } },
    'POST /together/CODE/SEAT/out': () => { p.left++; return { ok: true } },
  } })
}
