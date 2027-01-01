/** "Now playing" on the dashboard: what plays at this moment, for admins. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { card, ROBIN } from './cinema'
import { video, type Answer } from './library'
import { openApp } from './open'

const NOOR = { ...ROBIN, id: 2, name: 'Noor', role: 'member' }, FINN = { id: 4, name: 'Finn', role: 'child', shape: 'sun', tint: 6, photo: 0 }
const face = ({ id, name, role, shape, tint, photo }: typeof NOOR) => ({ id, name, role, shape, tint, photo })
const VIDEO = { id: '2-aaaaaaaa', who: face(NOOR), title: 'The night train', of: 'Slow Rails', thumbnail: '/api/admin/videos/x/thumb', at: 65, duration: 600, made: 0, paused: false, how: 'copy', chip: false, device: { name: 'Phone of Noor', kind: 'phone' } }
const STORM = card('f2', 'Tidewatch', { of: 3, kind: 'series', folder: 'series', season: 1, episode: 4, until: 4, title: 'The north side' })
const EPISODE = { ...VIDEO, id: '1-bbbbbbbb', who: face(ROBIN as typeof NOOR), title: 'The north side', of: 'Tidewatch', thumbnail: '', film: STORM, at: 1200, duration: 2640, made: 1080, how: 'made', chip: true, device: { name: 'Television', kind: 'computer' } }
const answer = (plays: object[], more: object = {}) => ({ plays, chip: plays.some(p => (p as typeof VIDEO).chip) ? 'Intel' : null, most: 3, ...more })

async function open(plays: object[] | Answer, { who = ROBIN as object | null, settings = {} } = {}) {
  if (who) localStorage.setItem('untube_me', JSON.stringify(who))
  return openApp([video('x')], '#dashboard', { settings, answers: { 'GET /api/me': () => who, 'GET /api/now': typeof plays === 'function' ? plays : () => answer(plays), 'GET /api/activity': () => [], 'GET /api/downloads/queue': () => ({ queue: [], max_attempts: 6 }) } })
}
const box = () => screen.findByRole('region', { name: 'Now playing' }), rows = async () => within(await box()).getAllByRole('listitem')
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
afterEach(() => { vi.useRealTimers() })

describe('now playing', () => {
  it('says who watches what, where, and how far', async () => {
    await open([VIDEO]); const [row] = await rows(); for (const text of ['The night train', 'Slow Rails', '1:05 of 10:00, direct play', 'Noor', 'Phone of Noor']) within(row!).getByText(text)
    const img = row!.querySelector('img')!; expect(img.getAttribute('src')).toBe('/api/admin/videos/x/thumb?w=360'); act(() => { img.dispatchEvent(new Event('error')) }); expect(img.style.visibility, 'no broken picture').toBe('hidden'); expect(within(await box()).queryByText(/conversions/)).toBeNull()
  })
  it('it comes above all figures, right below the shortcuts', async () => { await open([VIDEO]); expect(document.querySelector('.dash > nav')!.nextElementSibling).toBe(await box()) })
  it('an episode: its series and which one, and what converts it', async () => {
    await open([EPISODE, VIDEO]); const [row] = await rows(); within(row!).getByText('Tidewatch'); within(row!).getByText('Season 1, episode 4: The north side'); within(row!).getByText('20:00 of 44:00, converted to 1080p by the graphics chip'); expect(row!.querySelector('img')!.getAttribute('src')).toBe('/api/films/stills/f2.1')
    within(await box()).getByText('Intel graphics chip: 1 of 3 conversions at once')
  })
  it('a film: its year', async () => { await open([{ ...VIDEO, film: card('f1', 'The night train'), title: 'The night train', of: 'The night train' }]); const [row] = await rows(); within(row!).getByText('The night train'); within(row!).getByText('Film, 2019') })
  it('by the processor, directly from YouTube, and paused', async () => {
    await open([{ ...VIDEO, made: 480, how: 'made' }, { ...VIDEO, id: 'b', how: 'direct' }, { ...VIDEO, id: 'c', paused: true, device: null }]); const [a, b, c] = await rows()
    within(a!).getByText('1:05 of 10:00, converted to 480p by the processor'); within(b!).getByText('1:05 of 10:00, directly from YouTube'); within(c!).getByText('Paused at 1:05, direct play'); within(c!).getByText('Paused'); expect(within(await box()).queryByText(/graphics chip:/)).toBeNull()
  })
  it('a child is shown as its own figure', async () => { await open([{ ...VIDEO, who: FINN }]); const [row] = await rows(); within(row!).getByText('Finn'); expect(row!.querySelector('.as-face')).toBeTruthy() })
  it('the time goes on between two answers, but not of one that is paused, and not past the end', async () => {
    await open([VIDEO, { ...VIDEO, id: 'b', paused: true }, { ...VIDEO, id: 'c', at: 599 }]); const [a, b, c] = await rows(); await waitFor(() => within(a!).getByText(/^1:07 of/), { timeout: 3500 }); within(b!).getByText(/^Paused at 1:05/); within(c!).getByText(/^10:00 of 10:00/)
  })
  it('nothing plays: nothing is shown; as soon as something does it comes, and it goes again', async () => {
    let plays: object[] = []; const s = await open(() => answer(plays)); await waitFor(() => expect(s.sent('GET', '/api/now')).not.toHaveLength(0)); expect(screen.queryByRole('region', { name: 'Now playing' })).toBeNull()
    plays = [VIDEO]; const seen = () => act(() => { document.dispatchEvent(new Event('visibilitychange')) }); seen(); await box(); plays = []; seen(); await waitFor(() => expect(screen.queryByRole('region', { name: 'Now playing' })).toBeNull())
  })
  it('only an admin asks for it, and only when people sign in', async () => {
    for (const who of [NOOR, null]) { localStorage.clear(); const s = await open([VIDEO], { who }); await waitFor(() => expect(s.sent('GET', '/api/status')).not.toHaveLength(0)); await new Promise(r => setTimeout(r, 60)); expect(s.sent('GET', '/api/now')).toEqual([]); document.body.innerHTML = '' }
  })
  it('in Dutch', async () => {
    await open([EPISODE, { ...VIDEO, paused: true, device: { name: 'Windows computer', kind: 'computer' } }]); await box(); const { speak } = await import('../src/lib/words'), { default: DUTCH } = await import('../src/words/nl'); act(() => speak('nl', DUTCH)); act(() => { document.dispatchEvent(new Event('visibilitychange')) }); const b = await screen.findByRole('region', { name: 'Wordt nu bekeken' }); within(b).getByText('Seizoen 1, aflevering 4: The north side'); within(b).getByText(/^20:0\d van 44:00, omgezet naar 1080p door de grafische chip$/)
    within(b).getByText('Windows-computer'); within(b).getByText('Gepauzeerd op 1:05, direct afgespeeld'); within(b).getByText('Grafische chip van Intel: 1 van 3 omzettingen tegelijk')
  })
})
