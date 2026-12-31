/** How busy the graphics card is, live: on the dashboard while it converts, and below its own setting. */
import { fireEvent, screen, waitFor, within } from '@testing-library/preact'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { card, ROBIN } from './cinema'
import { video } from './library'
import { openApp } from './open'
import { ANSWERS, DEFAULTS, settle } from './settingsServer'
import type { Settings } from '../src/data/types'

type Point = [number | null, number | null]
const load = (points: Point[], more: object = {}) => ({ name: 'Intel', every: 2, n: points.length, points, ...more })
const PLAY = { id: '1-b', who: { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0 }, title: 'The night train', of: 'Slow Rails', thumbnail: '', at: 65, duration: 600, made: 480, paused: false, how: 'made', chip: true, device: null }
const FILM = { ...PLAY, id: '1-f', film: card('f1', 'The night train'), made: 1080 }
async function dashboard(plays: object[], says: () => object = () => load([[12, 4], [31, 9]])) {
  localStorage.setItem('untube_me', JSON.stringify(ROBIN))
  return openApp([video('x')], '#dashboard', { answers: { 'GET /api/me': () => ROBIN, 'GET /api/now': () => ({ plays, chip: plays.some(p => (p as typeof PLAY).chip) ? 'Intel' : null, most: 3 }), 'GET /api/now/card': says, 'GET /api/activity': () => [], 'GET /api/downloads/queue': () => ({ queue: [], max_attempts: 5 }) } })
}
async function system(now: object | null, says: () => object = () => load([[12, 4], [31, 9]])) {
  localStorage.setItem('untube_me', JSON.stringify(ROBIN))
  const s = await openApp([video('x')], '#admin/system', { settings: DEFAULTS as Partial<Settings>, answers: { ...ANSWERS, 'GET /api/me': () => ROBIN, 'GET /api/admin/settings': () => DEFAULTS, 'GET /api/admin/cards': () => ({ chosen: 'auto', now, cards: now ? [{ at: '0', maker: 'intel', name: 'Intel', state: 'works' }] : [] }), 'GET /api/now/card': says } })
  await screen.findByRole('combobox', { name: 'Convert with' }); await settle(); return s
}
const graph = () => screen.findByRole('img', { name: /graphics chip is/ }), asked = (s: { calls: { path: string }[] }) => s.calls.filter(c => c.path === '/api/now/card').length
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

describe('on the dashboard', () => {
  it('stands there while the graphics chip converts, also a video of YouTube', async () => {
    await dashboard([PLAY]); expect(await graph()).toHaveAccessibleName('How busy the graphics chip is: 31%, of which UnTube 9%'); const now = within(screen.getByRole('region', { name: 'Now playing' })); now.getByText('Intel graphics chip')
    now.getByText('The whole chip'); now.getByText('31%'); now.getByText('Of which UnTube'); now.getByText('9%'); now.getByText('2 minutes ago'); now.getByText('now')
  })
  it('one line says what it is and how many it converts', async () => { await dashboard([FILM]); await graph(); screen.getByText('Intel graphics chip: 1 of 3 conversions at once'); expect(screen.queryByText('Intel graphics chip')).toBeNull() })
  it('not when nothing is converted, or the processor does it, and nobody asks for it then', async () => {
    const s = await dashboard([{ ...PLAY, how: 'copy', made: 0, chip: false }, { ...PLAY, id: 'c', chip: false }]); await screen.findByRole('region', { name: 'Now playing' }); expect(document.querySelector('.use')).toBeNull(); expect(asked(s)).toBe(0)
  })
  it('goes on by itself, and the newest stands at the right', async () => {
    let n = 2; await dashboard([PLAY], () => load(Array.from({ length: n++ }, (_, i) => [10 + i, i] as Point))); await graph(); const d = () => document.querySelector('.use-line-all')!.getAttribute('d')!; expect(d()).toBe('M59 90L60 89')
    await waitFor(() => expect(d()).toBe('M58 90L59 89L60 88'), { timeout: 3500 })
  })
  it('nothing at all when it can not be read', async () => { await dashboard([PLAY], () => load([[null, null], [null, null]])); await screen.findByRole('region', { name: 'Now playing' }); await settle(); expect(document.querySelector('.use')).toBeNull() })
  it('what stood there under the finger', async () => {
    await dashboard([PLAY], () => load([[50, 40], [12, 4], [31, 9]])); await graph(); const plot = document.querySelector('.use-plot')!; vi.spyOn(plot, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 600, width: 600, top: 0, height: 100 } as DOMRect)
    const move = (x: number) => fireEvent(plot, new MouseEvent('pointermove', { clientX: x, bubbles: true })); move(581); await screen.findByText('4 seconds ago'); screen.getByText('50%'); screen.getByText('40%'); expect(screen.queryByText('31%')).toBeNull()
    move(300); await screen.findByText('60 seconds ago'); expect(screen.getAllByText('–')).toHaveLength(2)
    fireEvent(plot, new MouseEvent('pointerleave')); await screen.findByText('31%'); screen.getByText('now')
  })
})

describe('below its setting', () => {
  it('stands there always, and says that others use it too', async () => { await system({ maker: 'intel', name: 'Intel' }); await graph(); screen.getByText('How busy it is'); screen.getByText('Other apps on the server, such as Plex, can use this chip too.') })
  it('not without a card', async () => { const s = await system(null); expect(document.querySelector('.use')).toBeNull(); expect(screen.queryByText('How busy it is')).toBeNull(); expect(asked(s)).toBe(0) })
  it('NVIDIA does not say what is for UnTube', async () => { await system({ maker: 'nvidia', name: 'NVIDIA' }, () => load([[12, null], [31, null]])); expect(await graph()).toHaveAccessibleName('How busy the graphics chip is: 31%'); expect(screen.queryByText('Of which UnTube')).toBeNull() })
  it('says so when it can not be read', async () => { await system({ maker: 'amd', name: 'AMD' }, () => load([[null, null]])); await screen.findByText('This card does not tell UnTube how busy it is.'); expect(document.querySelector('.use-plot')).toBeNull() })
  it('the first seconds there is an empty one', async () => { await system({ maker: 'intel', name: 'Intel' }, () => load([])); await screen.findByRole('img', { name: 'How busy the graphics chip is' }); expect(screen.getAllByText('–')).toHaveLength(2) })
})
