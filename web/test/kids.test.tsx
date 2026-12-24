import { act, fireEvent, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { film, FILMS, FINN, hill, openKids, time } from './kids'
import { refuse } from './library'


const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (...names: (string | RegExp)[]) => { for (const n of names) await userEvent.click(await button(n)) }
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const clock = () => vi.useFakeTimers({ shouldAdvanceTime: true })
beforeEach(() => { sessionStorage.clear() })

/** What reads aloud, with these voices. */
function voices(...all: { lang: string; localService: boolean }[]) {
  const speak = vi.fn(), cancel = vi.fn()
  vi.stubGlobal('speechSynthesis', { getVoices: () => all, speak, cancel, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('SpeechSynthesisUtterance', class { lang = ''; voice = null; rate = 1; constructor(readonly text: string) {} })
  return { speak, cancel }
}
const HERE = [{ lang: 'en-GB', localService: true }, { lang: 'nl_NL', localService: true }]
beforeEach(() => { voices(...HERE) })

describe('the hill', () => {
  it('is all a child gets', async () => {
    const s = await openKids(); await button('Watch The night train')
    expect(screen.queryByRole('navigation')).toBeNull(); expect(new Set(s.calls.map(c => c.path))).toEqual(new Set(['/api/kids'])); expect(document.title).toBe('UnTube')
  })
  it('also in a browser that did not know who has it open', async () => {
    const s = await openKids(hill(), { child: null, sync: true, answers: { 'GET /api/changes': () => refuse(403, { error: 'This is not for a Kids profile.', kids: true }), 'GET /api/me': () => FINN } })
    await button('Watch The night train'); expect(screen.queryByRole('navigation')).toBeNull(); expect(JSON.parse(localStorage.getItem('untube_me')!).name).toBe('Finn'); expect(s.sent('GET', '/api/changes')).toHaveLength(1)
  })
  it('asks nothing of the rest of the app', async () => { clock(); const s = await openKids(hill(), { sync: true }); await button('Watch The night train'); await later(40_000); expect(s.calls.filter(c => !c.path.startsWith('/api/kids'))).toEqual([]) })
  it('never has the colours of the videos behind it, whatever the theme of the device', async () => {
    await openKids(); await button('Watch The night train'); const t = await import('../src/theme/theme')
    for (const s of ['expressive', 'glass', 'dot'] as const) { t.setColours(true, s); await act(async () => { await t.setSkin(s) }); expect(t.colours.value, s).toBe(false); expect(document.documentElement).not.toHaveAttribute('data-ground'); expect(document.documentElement.dataset.skin).toBe('expressive') }
  })
  it('is never in the theme of the grown-ups', async () => {
    localStorage.setItem('untube_theme', JSON.stringify({ theme: 'dark', accent: 'teal', hex: '', vars: null, skin: 'glass' })); await openKids(); await button('Watch The night train')
    expect(document.documentElement.dataset).toMatchObject({ skin: 'expressive', theme: 'light' }); expect(JSON.parse(localStorage.getItem('untube_theme')!).skin).toBe('glass')
  })
  it('one card in the middle, the next with a tap or a key', async () => {
    await openKids(); await button('Watch The night train'); expect(screen.queryByRole('button', { name: 'Previous video' })).toBeNull(); expect(screen.queryByRole('button', { name: /^Watch What lives/ })).toBeNull()
    await press('Next video'); await button('Watch What lives under a kelp forest'); await press('Next video'); await button('Watch The last steam depot'); expect(screen.queryByRole('button', { name: 'Next video' })).toBeNull()
    await userEvent.keyboard('{ArrowLeft}'); await button('Watch What lives under a kelp forest'); await press('Previous video'); await button('Watch The night train')
  })
  it('the next with a swipe, but not with a small one', async () => {
    await openKids(); const cards = (await button('Watch The night train')).closest('.deck')!, swipe = (dx: number) => { fireEvent.pointerDown(cards, { clientX: 300, button: 0, pointerId: 1 }); fireEvent.pointerMove(cards, { clientX: 300 + dx, pointerId: 1 }); fireEvent.pointerUp(cards, { clientX: 300 + dx, pointerId: 1 }) }
    swipe(-20); await button('Watch The night train'); swipe(-140); await button(/^Watch What lives/); swipe(140); await button('Watch The night train'); swipe(140); await button('Watch The night train')
  })
  it('a figure shows its channel, and again everything', async () => {
    const s = await openKids(); await press('Tidewatch'); expect(await button('Tidewatch')).toHaveAttribute('aria-pressed', 'true'); await button(/^Watch What lives/); expect(screen.queryByRole('button', { name: 'Next video' })).toBeNull()
    expect(s.sent('GET', '/api/kids/videos').map(c => c.query)).toEqual([{ channel: 'UCb' }]); await press('Tidewatch'); await button('Watch The night train'); expect(await button('Tidewatch')).toHaveAttribute('aria-pressed', 'false')
  })
  it('a channel that is taken away does not stay chosen', async () => {
    clock(); const s = await openKids(); await press('Tidewatch'); await button(/^Watch What lives/); s.now.hill = hill({ sign: 'two', channels: hill().channels.slice(0, 1), videos: [FILMS[0]] }); await later(16_000)
    await button('Watch The night train'); expect(screen.queryByRole('button', { name: 'Tidewatch' })).toBeNull()
  })
  it('no videos yet', async () => { await openKids(hill({ channels: [], videos: [] })); await screen.findByText('No videos yet. Ask a grown-up to pick some.') })
  it('no connection: says so, and tries again', async () => {
    clock(); let down = true; await openKids(hill(), { answers: { 'GET /api/kids': () => down ? refuse(502, {}) : hill() } }); await screen.findByText('UnTube does not answer.'); down = false; await later(6000); await button('Watch The night train')
  })
  it('something else is chosen for the child: it is there within a moment', async () => { clock(); const s = await openKids(); await button('Watch The night train'); s.now.hill = hill({ sign: 'two', videos: [film('new', 'A new one')] }); await later(16_000); await button('Watch A new one') })
  it('looks again when the tablet wakes up', async () => { clock(); const s = await openKids(); await button('Watch The night train'); s.now.hill = hill({ sign: 'two', time: time(0) }); fireEvent(document, new Event('visibilitychange')); await screen.findByRole('heading', { name: 'All done for today' }) })
})

describe('reading aloud', () => {
  it('reads the title in the language of the child', async () => {
    const { speak } = voices(...HERE); await openKids(hill({ language: 'nl' })); await press('Lees de titel voor'); expect(speak.mock.calls[0]![0]).toMatchObject({ text: 'The night train', lang: 'nl_NL', voice: HERE[1] })
  })
  it.each([['no voice', [], {}], ['only a voice that sends the title away', [{ lang: 'en-US', localService: false }], {}], ['turned off', HERE, { aloud: false }]])('%s: no button', async (_, all, more) => {
    voices(...all); await openKids(hill(more)); await button('Watch The night train'); expect(screen.queryByRole('button', { name: 'Read the title aloud' })).toBeNull()
  })
})

describe('the sun', () => {
  const place = () => (document.querySelector('.sun') as HTMLElement).style.getPropertyValue('--at')
  it.each([[60, '60 minutes', 0], [40, '40 minutes', 1 / 3], [11, '11 minutes', 49 / 60], [10, 'One more video', 50 / 60]])('%i minutes to go', async (left, words, at) => {
    await openKids(hill({ time: time(left) })); expect(await screen.findByText(words)).toBeInTheDocument(); expect(Number(place())).toBeCloseTo(at, 3); expect(document.querySelector('.kids')).toHaveAttribute('data-part', left > 10 ? 'day' : 'evening')
  })
  it('sinks for the hour too, and has room for more time', async () => { await openKids(hill({ time: { ...time(5), watched: 0 } })); await screen.findByText('One more video'); expect(Number(place())).toBeCloseTo(55 / 60, 3) })
  it('in Dutch', async () => { await openKids(hill({ language: 'nl', time: time(9) })); await screen.findByText('Nog één filmpje'); expect(document.querySelector('.kids')).toHaveAttribute('lang', 'nl'); await button('The night train kijken') })
  it('many hours are no minutes', async () => { await openKids(hill({ time: { ...time(40), left: 5 * 3600, most: 5 * 3600 } })); await screen.findByText('5 hours') })
})

describe('turning the cards by hand', () => {
  /** Cards 400 pixels wide. */
  const drag = async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(400); await openKids(); const deck = (await button('Watch The night train')).closest<HTMLElement>('.deck')!; let x = 700
    const place = (title: string) => Number(screen.getByText(title).closest<HTMLElement>('.film')!.style.getPropertyValue('--d'))
    fireEvent.pointerDown(deck, { clientX: x, button: 0, pointerId: 1 })
    return { deck, place, to: (dx: number) => { x = 700 + dx; fireEvent.pointerMove(deck, { clientX: x, pointerId: 1 }) }, letGo: () => fireEvent.pointerUp(deck, { clientX: x, pointerId: 1 }) }
  }
  afterEach(() => { vi.restoreAllMocks() })
  it('they turn along with the finger', async () => {
    const d = await drag(); d.to(-200); await waitFor(() => expect(d.place('The night train')).toBeCloseTo(-.5, 1)); expect(d.place('What lives under a kelp forest')).toBeCloseTo(.5, 1); expect(d.deck).toHaveClass('held')
    d.letGo(); await button(/^Watch What lives/); expect(d.place('What lives under a kelp forest')).toBe(0); expect(d.deck).not.toHaveClass('held')
  })
  it('further passes more than one', async () => { const d = await drag(); d.to(-760); d.letGo(); await button('Watch The last steam depot') })
  it('back to where it was: nothing changes', async () => { const d = await drag(); d.to(-300); d.to(-20); d.letGo(); await button('Watch The night train'); expect(d.place('The night train')).toBe(0) })
  it('before the first it gives way only a little', async () => { const d = await drag(); d.to(400); await waitFor(() => expect(d.place('The night train')).toBeGreaterThan(.1)); expect(d.place('The night train')).toBeLessThan(.35); d.letGo(); await button('Watch The night train') })
})

describe('back on the hill after a video', () => {
  const [train, kelp, depot] = FILMS as [object, object, object], home = () => press('Back to all videos')
  /** Goes to the second one, watches it, and the server puts it somewhere else. */
  const watched = async (after: object[]) => { const k = await openKids(); await press('Next video', 'Watch What lives under a kelp forest'); await button('Back to all videos'); k.now.hill = hill({ sign: 'two', videos: after }); await home(); return k }
  const around = async () => { await button('Watch What lives under a kelp forest'); await press('Previous video'); await button('Watch The night train'); await press('Next video', 'Next video'); await button('Watch The last steam depot') }
  it('that video is still in the middle, with the same neighbours', async () => { const k = await watched([{ ...kelp, time: 60 }, train, depot]); await waitFor(() => expect(k.sent('GET', '/api/kids')).toHaveLength(2)); await around() })
  it('also when it was watched to its end', async () => { const k = await watched([train, depot, kelp]); await waitFor(() => expect(k.sent('GET', '/api/kids')).toHaveLength(2)); await around() })
  it('when it is gone, what lay beside it', async () => { const k = await watched([train, depot]); await waitFor(() => expect(k.sent('GET', '/api/kids')).toHaveLength(2)); await button('Watch The last steam depot') })
  it('a new one comes first, and the middle stays', async () => { const k = await watched([{ ...kelp, time: 60 }, film('new', 'A brand new one'), train, depot]); await waitFor(() => expect(k.sent('GET', '/api/kids')).toHaveLength(2)); await button('Watch What lives under a kelp forest'); await press('Previous video', 'Previous video'); await button('Watch A brand new one') })
  it('after half an hour of rest it starts anew: not finished ones first', async () => {
    clock(); const k = await watched([{ ...kelp, time: 60 }, train, depot]); await later(100); await button('Previous video'); await later(31 * 60_000); expect(k.sent('GET', '/api/kids').length).toBeGreaterThanOrEqual(3)
    await button('Watch What lives under a kelp forest'); expect(screen.queryByRole('button', { name: 'Previous video' })).toBeNull(); const n = k.sent('GET', '/api/kids').length; await later(60_000); expect(k.sent('GET', '/api/kids')).toHaveLength(n)
  })
  it('a channel starts with its first', async () => { await openKids(); await press('Next video', 'Next video'); await button('Watch The last steam depot'); await press('Slow Rails'); await button('Watch The night train') })
})

describe('the page of the child itself', () => {
  it('is a coloured page with little creatures around, and none of them looks like the child', async () => {
    await openKids(); await press('Finn'); await screen.findByRole('heading', { name: 'Finn' }); const page = document.querySelector<HTMLElement>('.own-page')!
    expect(page).toHaveClass('coat'); expect(page.style.getPropertyValue('--sf')).toBe('#cdbbff'); expect(page.querySelector('.scatter')).toHaveAttribute('aria-hidden', 'true')
    const own = page.querySelector<HTMLElement>('.big-me .fig')!.style.getPropertyValue('--c'); for (const f of page.querySelectorAll<HTMLElement>('.scatter .fig')) expect(f.style.getPropertyValue('--c')).not.toBe(own)
  })
  it('the way out is dark at night', async () => { await openKids(hill({ time: time(0), videos: [] })); await press('For grown-ups'); await screen.findByRole('heading', { name: 'For grown-ups' }); expect(document.querySelector<HTMLElement>('.own-page')!.style.getPropertyValue('--sf')).toBe('#2c1c66') })
})
