/** How busy the graphics card is, live: on the dashboard while it converts, and below its own setting. */
import { fireEvent, screen, waitFor, within } from '@testing-library/preact'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { card, ROBIN } from './cinema'
import { video } from './library'
import { openApp } from './open'
import { ANSWERS, DEFAULTS, settle } from './settingsServer'
import type { Settings } from '../src/data/types'

type Point = [number | null, number | null]
const load = (points: Point[], more: object = {}) => ({ name: 'Intel', every: 2, n: points.length, lines: ['whole', 'own'], now: '', points, ...more })
const PLAY = { id: '1-b', who: { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0 }, title: 'The night train', of: 'Slow Rails', thumbnail: '', at: 65, duration: 600, made: 480, paused: false, how: 'made', chip: true, device: null }
const FILM = { ...PLAY, id: '1-f', film: card('f1', 'The night train'), made: 1080 }
async function dashboard(plays: object[], says: () => object = () => load([[12, 4], [31, 9]])) {
  localStorage.setItem('untube_me', JSON.stringify(ROBIN))
  return openApp([video('x')], '#dashboard', { answers: { 'GET /api/me': () => ROBIN, 'GET /api/now': () => ({ plays, chip: plays.some(p => (p as typeof PLAY).chip) ? 'Intel' : null, most: 3 }), 'GET /api/now/card': says, 'GET /api/activity': () => [], 'GET /api/downloads/queue': () => ({ queue: [], max_attempts: 5 }) } })
}
async function system(now: object | null, says: () => object = () => load([[12, 4], [31, 9]]), lines: () => object[] = () => []) {
  localStorage.setItem('untube_me', JSON.stringify(ROBIN))
  const s = await openApp([video('x')], '#admin/system', { settings: DEFAULTS as Partial<Settings>, answers: { ...ANSWERS, 'GET /api/me': () => ROBIN, 'GET /api/admin/settings': () => DEFAULTS, 'GET /api/admin/cards': () => ({ chosen: 'auto', now, cards: now ? [{ at: '0', maker: 'intel', name: 'Intel', state: 'works' }] : [] }), 'GET /api/now/card': says, 'GET /api/now/converting': lines } })
  await screen.findByRole('combobox', { name: 'Convert with' }); await settle(); return s
}
const graph = () => screen.findByRole('img', { name: /graphics chip is/ }), asked = (s: { calls: { path: string }[] }) => s.calls.filter(c => c.path === '/api/now/card').length
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

describe('on the dashboard', () => {
  it('stands there while the graphics chip converts, also a video of YouTube', async () => {
    await dashboard([PLAY]); expect(await graph()).toHaveAccessibleName('How busy the graphics chip is: 31%, of which UnTube 9%'); const now = within(screen.getByRole('region', { name: 'Now playing' })); now.getByText('Intel graphics chip')
    now.getByText('UnTube has nothing to convert now. What it made stays ready for a while.'); now.getByText('The whole chip'); now.getByText('31%'); now.getByText('Of which UnTube'); now.getByText('9%'); now.getByText('2 minutes ago'); now.getByText('now')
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
  it('NVIDIA tells it of the encoder and the decoder, and that is what it says', async () => {
    await system({ maker: 'nvidia', name: 'NVIDIA' }, () => load([[12, 3], [41, 28]], { lines: ['encoder', 'decoder'] })); expect(await graph()).toHaveAccessibleName('How busy the graphics chip is: encoder 41%, decoder 28%')
    screen.getByText('Encoder'); screen.getByText('41%'); screen.getByText('Decoder'); screen.getByText('28%'); expect(screen.queryByText('The whole chip')).toBeNull(); expect(screen.queryByText('Of which UnTube')).toBeNull()
  })
  it('a card that tells of only one of both', async () => { await system({ maker: 'nvidia', name: 'NVIDIA' }, () => load([[41, null]], { lines: ['encoder', 'decoder'] })); expect(await graph()).toHaveAccessibleName('How busy the graphics chip is: 41%'); screen.getByText('Encoder'); expect(screen.queryByText('Decoder')).toBeNull() })
  it('the part for video of AMD', async () => { await system({ maker: 'amd', name: 'AMD' }, () => load([[41, 28]], { lines: ['video', 'own'] })); await graph(); screen.getByText('Encoder and decoder'); screen.getByText('Of which UnTube') })
  it.each([['chip', 'UnTube is converting now.'], ['processor', 'The processor is converting now, not this chip.'], ['', 'UnTube has nothing to convert now. What it made stays ready for a while.']])('says whether something is converted at this moment: %s', async (now, says) => { await system({ maker: 'intel', name: 'Intel' }, () => load([[12, 4]], { now })); await graph(); screen.getByText(says) })
  it('says so when it can not be read', async () => { await system({ maker: 'amd', name: 'AMD' }, () => load([[null, null]])); await screen.findByText('This card does not tell UnTube how busy it is.'); expect(document.querySelector('.use-plot')).toBeNull() })
  it('the first seconds there is an empty one', async () => { await system({ maker: 'intel', name: 'Intel' }, () => load([])); await screen.findByRole('img', { name: 'How busy the graphics chip is' }); expect(screen.getAllByText('–')).toHaveLength(2) })
})

describe('what it does, in the words of the log', () => {
  const line = (i: number, text: string, more: object = {}) => ({ i, at: `10:00:0${i}`, text, bad: false, times: 1, ...more }), log = () => screen.findByRole('log', { name: 'Log of converting' })
  it('the newest below, what went wrong in red, and a remark that came again only once', async () => {
    await system({ maker: 'nvidia', name: 'NVIDIA' }, undefined, () => [line(1, 'HLS [x_720]: starts at 0:00, by the graphics card'), line(2, 'mmco: unref short failure', { times: 15 }), line(3, 'could not make it', { bad: true })]); const rows = [...(await log()).children] as HTMLElement[]
    expect(rows.map(r => r.textContent)).toEqual(['10:00:01HLS [x_720]: starts at 0:00, by the graphics card', '10:00:02mmco: unref short failure (15×)', '10:00:03could not make it']); expect(rows.map(r => r.classList.contains('bad'))).toEqual([false, false, true])
  })
  it('is the last of its section, below setting up a card', async () => { await system({ maker: 'intel', name: 'Intel' }, undefined, () => [line(1, 'one')]); const l = await log(), rows = [...l.closest('.opts')!.children]; expect(rows.at(-1)).toContainElement(l); expect(rows.at(-2)).toHaveTextContent('Setting up a graphics card') })
  it('goes on by itself', async () => { const all = [line(1, 'one')]; await system(null, undefined, () => [...all]); await log(); all.push(line(2, 'two')); await screen.findByText('two', {}, { timeout: 3500 }) })
  it('also without a card, and it says so when there was nothing', async () => { await system(null); await screen.findByText('Nothing was converted yet.'); expect(screen.queryByRole('log', { name: 'Log of converting' })).toBeNull() })
})
