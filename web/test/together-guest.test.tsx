/** The page behind a link: a name, the player, and nothing else of UnTube. */
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { refuse, server, type Answer } from './library'
import { fakeMedia } from './media'
import { party, ROBIN, SAM, MILA, said } from './together'
import type { OfVideo } from '../src/together/source'

const BOAT: OfVideo = { id: 'boat', kind: 'video', title: 'Restoring a rowing boat', duration: 600, mine: false, of: 'Harbour Workshop', height: 1080, codec: 'h264', subtitles: [{ key: 'en', lang: 'en', default: true }] }, KITE: OfVideo = { ...BOAT, id: 'kite', title: 'How to sew a kite' }
const FROM = { name: 'Robin', shape: '', tint: 0, draw: 1, photo: 0, person: 0 }, OPEN = { from: FROM, password: false, video: { id: 'boat', kind: 'video', title: 'Restoring a rowing boat', duration: 600 } }, SHUT = { from: FROM, password: true }
const heading = (name: string) => screen.findByRole('heading', { level: 1, name }), press = async (name: string) => userEvent.click(await screen.findByRole('button', { name })), field = (label: string) => screen.findByLabelText<HTMLInputElement>(label), strip = () => screen.findByRole('region', { name: 'Watching together' })
let room: ReturnType<typeof party>, media: ReturnType<typeof fakeMedia>
const open = async (answers: Record<string, Answer> = {}) => {
  media = fakeMedia(); room = party({ you: 3, people: [ROBIN, SAM, MILA] })
  const s = server([], { 'GET /together/CODE/about': () => OPEN, 'POST /together/CODE/in': () => ({ seat: 'SEAT' }), ...room.answers, 'GET /together/CODE/SEAT/video': () => room.now.video.id === 'kite' ? KITE : BOAT, ...answers })
  const { keepNothing } = await import('../src/data/library'), { Guest } = await import('../src/together/Guest'); keepNothing(); render(<Guest code="CODE" />); return s
}
const go = async (name = 'Mila') => { await userEvent.type(await field('Your name'), name); await press('Watch along') }
const watching = async (answers: Record<string, Answer> = {}) => { const s = await open(answers); await go(); await heading('Restoring a rowing boat'); await waitFor(() => expect(media.el()?.getAttribute('src')).toBeTruthy()); media.ready(); await strip(); return s }
beforeEach(() => { vi.resetModules(); localStorage.clear(); sessionStorage.clear() })
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('coming in', () => {
  it('asks for a name, and plays what plays there', async () => {
    const s = await open(); await heading('Robin asks you to watch along'); expect(screen.getByText('Restoring a rowing boat')).toBeTruthy(); expect(screen.getByText('Robin sees your name.')).toBeTruthy(); expect(screen.queryByLabelText('Password')).toBeNull(); expect(document.querySelector('.tog-what img')!.getAttribute('src')).toBe('/together/CODE/picture?w=720')
    room.now = { ...room.now, at: 90, paused: false }; await go(' Mila '); await heading('Restoring a rowing boat'); expect(s.sent('POST', '/together/CODE/in').map(c => c.body)).toEqual([{ name: 'Mila' }])
    await waitFor(() => expect(media.el()?.getAttribute('src')).toBe('/together/CODE/SEAT/boat/file')); media.ready(); await waitFor(() => expect([Math.round(media.el().currentTime), media.el().paused]).toEqual([90, false])); expect(within(await strip()).getByText('Watching with Robin and Sam')).toBeTruthy(); expect(screen.getByText('Harbour Workshop')).toBeTruthy(); expect(document.title).toBe('Restoring a rowing boat - UnTube')
  })
  it('not without a name', async () => { const s = await open(); await press('Watch along'); expect(screen.getByRole('alert')).toHaveTextContent('Fill in a name first'); expect(await field('Your name')).toHaveFocus(); expect(s.sent('POST', '/together/CODE/in')).toHaveLength(0) })
  it('with a password it does not say what plays', async () => {
    let left = 4; const s = await open({ 'GET /together/CODE/about': () => SHUT, 'POST /together/CODE/in': ({ body }) => (body as { password: string }).password === 'kelp' ? { seat: 'SEAT' } : left ? refuse(403, { error: 'This is not the password.', left: left-- }) : refuse(429, { error: 'Too many tries.', wait: 60 }) })
    await heading('Robin asks you to watch along'); expect(document.querySelector('.tog-what')).toBeNull(); expect(screen.getByText('Robin sees your name. The password came with the link.')).toBeTruthy()
    await userEvent.type(await field('Your name'), 'Mila'); await press('Watch along'); expect(screen.getByRole('alert')).toHaveTextContent('Fill in the password that came with the link'); expect(await field('Password')).toHaveFocus(); expect(s.sent('POST', '/together/CODE/in')).toHaveLength(0)
    await userEvent.type(await field('Password'), 'weed'); await press('Watch along'); await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('This is not the password. 4 more tries.')); left = 0; await press('Watch along'); await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Too many wrong tries. You can try again in 60 seconds.')); expect(screen.getByRole('button', { name: 'Watch along' })).toBeDisabled()
  })
  it('and with the right one one is in', async () => { const s = await open({ 'GET /together/CODE/about': () => SHUT }); await userEvent.type(await field('Your name'), 'Mila'); await userEvent.type(await field('Password'), 'kelp'); await press('Watch along'); await heading('Restoring a rowing boat'); expect(s.sent('POST', '/together/CODE/in')[0]!.body).toEqual({ name: 'Mila', password: 'kelp' }) })
  it.each([[409, { error: 'Somebody here has this name already.' }, 'Somebody here has this name already.'], [409, { error: 'There is no room any more.', full: true }, 'There is no room any more.'], [400, { error: 'This name is too long.' }, 'This name is too long.']])('says why not: %s %o', async (status, body, text) => {
    await open({ 'POST /together/CODE/in': () => refuse(status, body) }); await go(); await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(text)); expect(screen.getByRole('button', { name: 'Watch along' })).toBeEnabled()
  })
  it('keeps the name for when the page is loaded anew', async () => { await watching(); cleanup(); await open(); expect((await field('Your name')).value).toBe('Mila') })
  it('knows the name of who uses UnTube here', async () => { localStorage.setItem('untube_me', JSON.stringify({ id: 3, name: 'Sam', role: 'member', others: [] })); await open(); expect((await field('Your name')).value).toBe('Sam') })
  it('wears what an admin chose', async () => { await open({ 'GET /together/CODE/about': () => ({ ...OPEN, look: { skin: 'expressive', theme: 'light', accent: 'teal' } }) }); await heading('Robin asks you to watch along'); expect([document.documentElement.dataset.theme, document.documentElement.dataset.accent]).toEqual(['light', 'teal']) })
  it('a link that is over', async () => { await open({ 'GET /together/CODE/about': () => refuse(404, { error: 'It is over.', over: true }) }); await heading('It is over'); expect(screen.getByText('You can close this page. To watch again, ask for a new link.')).toBeTruthy(); expect(screen.queryByRole('button')).toBeNull() })
  it('over between opening the link and coming in', async () => { await open({ 'POST /together/CODE/in': () => refuse(404, { error: 'It is over.', over: true }) }); await go(); await heading('It is over'); expect(screen.getByText('You can close this page. To watch again, ask Robin for a new link.')).toBeTruthy() })
  it('asks again when UnTube does not answer', async () => {
    let up = false; vi.useFakeTimers({ shouldAdvanceTime: true }); await open({ 'GET /together/CODE/about': () => { if (!up) throw new TypeError('offline'); return OPEN } }); await heading('UnTube does not answer'); up = true; await act(async () => { await vi.advanceTimersByTimeAsync(5000) }); await heading('Robin asks you to watch along')
  })
  it('no answer to the name', async () => { await open({ 'POST /together/CODE/in': () => { throw new TypeError('offline') } }); await go(); await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No connection to UnTube')) })
})

describe('being in', () => {
  it('goes along, also to another video', async () => {
    await watching(); act(() => { room.hear({ n: 2, video: { ...room.now.video, id: 'kite', title: 'How to sew a kite' }, said: said(ROBIN, 'video') }) }); await heading('How to sew a kite'); await waitFor(() => expect(media.el().getAttribute('src')).toBe('/together/CODE/SEAT/kite/file'))
  })
  it('asks nothing of the rest of UnTube, and leaves nothing behind', async () => {
    const s = await watching(), v = media.el(), { saveSettings, settings } = await import('../src/data/library'); void v.play(); media.run(3); await saveSettings({ show_subtitles: true, volume: .3 }); expect(settings.value.volume).toBe(.3); v.volume = .5; v.dispatchEvent(new Event('volumechange')); await new Promise(r => setTimeout(r, 700)); await press('Leave'); await heading('You left')
    expect([...new Set(s.calls.map(c => c.path))].filter(p => !p.startsWith('/together/'))).toEqual([]); expect(localStorage.getItem('untube_view')).toBeNull()
  })
  it('leaves, and comes back', async () => { const s = await watching(); await press('Leave'); await heading('You left'); expect(room.left).toBe(1); expect(document.querySelector('video')).toBeNull(); await press('Watch along again'); expect((await field('Your name')).value).toBe('Mila'); await press('Watch along'); await heading('Restoring a rowing boat'); expect(s.sent('POST', '/together/CODE/in')).toHaveLength(2) })
  it('is over', async () => { await watching(); act(() => { room.end = [404, { over: true }]; room.hear({}) }); await heading('It is over'); expect(screen.getByText('You can close this page. To watch again, ask Robin for a new link.')).toBeTruthy(); expect(document.querySelector('video')).toBeNull(); await waitFor(() => expect(document.title).toBe('UnTube')) })
  it('keeps the things around it off its picture', async () => {
    const box = (e: Element) => ({ x: 0, y: 0, width: e.matches('.blob') ? 390 : 0, height: e.matches('.blob') ? 844 : 0 }) as DOMRect // as large as the page: then there is no room for anything
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(390); vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(844); vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return box(this) })
    await open({ 'GET /together/CODE/about': () => refuse(404, { error: 'It is over.', over: true }) }); await heading('It is over'); expect(document.querySelector('.scatter')).toBeTruthy(); expect(document.querySelectorAll('.scatter > i').length, 'only the three soft ones, that may lie behind it').toBe(3); vi.restoreAllMocks()
  })
  it('was taken out', async () => { await watching(); act(() => { room.end = [403, { out: true }]; room.hear({}) }); await heading('You were taken out'); expect(screen.getByText('Robin did that. The others go on.')).toBeTruthy(); expect(screen.queryByRole('button')).toBeNull() })
  it('others took the place', async () => { await watching(); act(() => { room.end = [409, { full: true }]; room.hear({}) }); await heading('There is no room any more'); await press('Try again'); expect(await field('Your name')).toBeTruthy() })
  it('sees nothing that leads into UnTube', async () => { await watching(); expect(screen.queryByRole('navigation')).toBeNull(); expect(screen.queryAllByRole('link')).toEqual([]) })
})
