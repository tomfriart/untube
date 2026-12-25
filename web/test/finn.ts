/** A child, who looks after it, and the page about it. */
import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { time } from './kids'
import { video, type Answer, type Call } from './library'
import { openApp } from './open'

export const FINN = { id: 4, name: 'Finn', role: 'child', shape: 'sun', tint: 0, photo: 0 }
const card = (id: number, name: string, role = 'member') => ({ id, name, role, shape: '', tint: 0, photo: 0 })
export const NOOR = card(2, 'Noor'), SAM = card(3, 'Sam')
export const ROBIN = { ...card(1, 'Robin', 'admin'), pin: 4, asks: false, password_at: '2026-11-03T10:00:00+00:00', shared: false, always: null as number | null, may_look: true, others: [FINN], children: [FINN] }
const channel = (id: string, name: string, how: 'no' | 'all' | 'first', videos: number) => ({ id, name, thumbnail: '', how, videos, ...(how !== 'no' && { keep_last_n: 0, max_storage_gb: 0 }) })
export const CHILD = {
  ...FINN, time: time(40), school: 60, weekend: 90, opens: '07:00', closes: '19:00', finish: true, language: 'en', look: 'younger', aloud: true, leave_digits: 0, games: false, games_time: 'together', games_minutes: 30, games_grow: true, play: { played: 0, left: null as number | null, drawings: 0, games: {} as object }, may_ask: true, wishes: [] as object[], singles: 0, own: [] as object[],
  space: { used: 2 * 1024 ** 3, most: 20, full: false }, guardians: [card(1, 'Robin', 'admin')], could: [] as object[], channels: [channel('UCa', 'Slow Rails', 'all', 38), channel('UCb', 'Tidewatch', 'no', 24), channel('UCc', 'Low Orbit', 'first', 6)],
}
export const button = (name: string | RegExp) => screen.findByRole('button', { name })
export const press = async (...names: (string | RegExp)[]) => { for (const n of names) await userEvent.click(await button(n)) }
export const dialog = async (name: string | RegExp) => within(await screen.findByRole('dialog', { name }))
export const region = async (name: string) => within(await screen.findByRole('region', { name }))
export const toast = (text: string | RegExp) => screen.findByText(text, { selector: '.toast span' })
export const gone = (name: string | RegExp) => waitFor(() => { if (screen.queryByRole('dialog', { name })) throw new Error('still there') })

/** The page of Finn. The server keeps what it is told; `now` is what it has. */
export async function openFinn({ child = {}, answers = {}, me = ROBIN as object, hash = '#child/4' }: { child?: object; answers?: Record<string, Answer>; me?: object; hash?: string } = {}) {
  localStorage.setItem('untube_me', JSON.stringify(me)); const now = { child: { ...CHILD, ...child } }
  const keep = (more: (c: Call) => object): Answer => c => (now.child = { ...now.child, ...more(c) }), of = (id: string, patch: object) => ({ channels: now.child.channels.map(c => c.id === id ? { ...c, ...patch } : c) })
  const ways = Object.fromEntries(CHILD.channels.flatMap(({ id }): [string, Answer][] => [
    [`PUT /api/children/4/channels/${id}`, keep(c => of(id, { how: (c.body as { how: 'all' }).how }))], [`DELETE /api/children/4/channels/${id}`, keep(() => of(id, { how: 'no' }))],
    [`PUT /api/children/4/channels/${id}/options`, keep(c => of(id, c.body as object))], [`PUT /api/children/4/channels/${id}/videos`, keep(c => of(id, { videos: (c.body as { videos: string[] }).videos.length }))], [`GET /api/children/4/channels/${id}/videos`, () => []]]))
  const s = await openApp([video('x')], hash, { answers: { 'GET /api/me': () => me, 'GET /api/children/4': () => now.child, 'PUT /api/children/4': keep(c => c.body as object), 'GET /api/children/4/watched': () => [], 'GET /api/children/4/videos': () => ({ videos: [] }), ...ways, ...answers } })
  const { page } = await import('../src/data/update'); page.reload = vi.fn()
  return Object.assign(s, { now, page })
}
