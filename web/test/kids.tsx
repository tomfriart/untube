/** Opens the Kids look with a small pretend library. */
import { render } from '@testing-library/preact'
import { vi } from 'vitest'
import { server, type Answer } from './library'
import { fakeDevice } from './setup'

export const time = (left: number, more: object = {}) => ({ left: left * 60, most: 3600, watched: 3600 - left * 60, part: left > 10 ? 'day' : left ? 'evening' : 'night', why: left ? '' : 'minutes', back: left ? null : { days: 1, weekday: 4, at: '07:00' }, ...more })
export const film = (id: string, title: string, channel = 'UCa', more: object = {}) => ({ id, title, channel, duration: 600, time: 0, star: false, file_path: `Slow Rails/${id}.mp4`, picture: `/api/kids/videos/${id}/picture`, ...more })
const CHANNELS = [{ id: 'UCa', name: 'Slow Rails', picture: '/api/kids/channels/UCa/picture', videos: 2 }, { id: 'UCb', name: 'Tidewatch', picture: '', videos: 1 }]
export const FILMS = [film('train', 'The night train', 'UCa', { time: 120 }), film('kelp', 'What lives under a kelp forest', 'UCb'), film('depot', 'The last steam depot')]
export const hill = (more: object = {}) => ({ language: 'en', look: 'younger', aloud: true, time: time(40), sign: 'one', channels: CHANNELS, videos: FILMS, leave: { pin: true, people: [{ id: 1, name: 'Robin' }] }, asks: { time: '', subjects: [] }, guardians: ['Robin'], ...more })
export const FINN = { id: 4, name: 'Finn', role: 'child', shape: 'sun', tint: 6, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [], children: [] }

interface Setup { child?: object | null; answers?: Record<string, Answer>; hash?: string; sync?: boolean; /** The rounds of a game in the order a child gets them; without it each at the level of its own number, so that a test says which one it plays. */ turns?: boolean }
/** `what`: what the server says about the hill; it can be changed on the way. */
export async function openKids(what: Record<string, unknown> = hill(), { child = FINN, answers = {}, hash = '#feed', sync = false, turns = false }: Setup = {}) {
  vi.resetModules(); fakeDevice(true); history.replaceState(null, '', hash); sessionStorage.setItem('untube_here', '1')
  if (child) localStorage.setItem('untube_me', JSON.stringify(child))
  const now = { hill: what, goes_on: true }, how = () => ({ time: now.hill.time, goes_on: now.goes_on, sign: now.hill.sign, coming: now.hill.coming ?? null })
  const s = server([], {
    'GET /api/kids': () => now.hill, 'GET /api/kids/now': how, 'POST /api/kids/playing': how, 'GET /api/sponsorblock/train': () => [],
    'GET /api/kids/videos': ({ query }) => (now.hill.videos as typeof FILMS).filter(v => v.channel === query.channel), ...answers,
  })
  const { page } = await import('../src/data/update'), { App } = await import('../src/app'), { startSync } = await import('../src/data/sync'); page.reload = vi.fn()
  if (!turns) { const { ORDER } = await import('../src/games/turns'); for (const id of Object.keys(ORDER)) delete ORDER[id as keyof typeof ORDER] }
  if (sync) startSync()
  render(<App />)
  return Object.assign(s, { now, page })
}
