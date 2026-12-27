import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { batch } from '@preact/signals'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeDevice } from './setup'
import { many, server, video, type Answer } from './library'
import type { Channel, Download, Settings, Video } from '../src/data/types'

const channel = (id: string, name: string, more: Partial<Channel> = {}) => ({ id, name, latest_upload: '20261220', enabled: true, thumbnail: '', url: '', ...more }) as Channel
interface Setup { phone?: boolean; settings?: Partial<Settings>; answers?: Record<string, Answer>; channels?: Channel[]; down?: boolean }
async function open(videos: Video[], hash = '#feed', { phone = false, settings = {}, answers = {}, channels = [channel('a', 'Slow Rails'), channel('b', 'Tidewatch', { enabled: false }), channel('uncategorized', 'Uncategorized')], down = false }: Setup = {}) {
  vi.resetModules(); history.replaceState(null, '', hash); fakeDevice(true, phone)
  const s = server(videos, answers); s.down = down; s.settings = settings
  const lib = await import('../src/data/library'), { App } = await import('../src/app')
  lib.channels.value = channels; lib.settings.value = settings; lib.loaded.value = true
  render(<App />); await screen.findByRole('heading', { level: 1 })
  if (!down) await waitFor(() => expect(document.querySelector('.wait')).toBeNull())
  return Object.assign(s, { lib })
}
const titles = () => [...document.querySelectorAll('.card:not(.loading) .ti')].map(e => e.textContent)
const menu = async (name = 'View') => { await userEvent.click(screen.getByRole('button', { name })); return screen.getByRole('menu') }
const pick = async (name: string, menuName?: string) => userEvent.click(within(await menu(menuName)).getByText(name))
const download = (id: string, more: Partial<Download> = {}) => ({ id, title: `Load ${id}`, channel_id: 'a', channel_name: 'Slow Rails', thumbnail: '', duration: 0, status: 'downloading', progress: 50, speed: 0, eta: 0, ...more }) as Download

describe('feed', () => {
  it('lists videos with their number', async () => { await open([...many(3), video('g', { ghost: true })]); expect(titles()).toHaveLength(4); expect(screen.getByText('3 videos')).toBeInTheDocument() })
  it('starts with the saved filter and order, and saves another choice', async () => {
    const s = await open([video('a'), video('b', { watched: true })], '#feed', { settings: { feed_filter: 'Unwatched', feed_sort: 'views' } })
    expect(s.feeds().filter(c => !c.query.list).map(c => c.query)).toEqual([{ filter: 'Unwatched', sort: 'views', page: '1', per_page: '100' }]); expect(titles()).toEqual(['Title of a'])
    await userEvent.click(screen.getByRole('radio', { name: 'All' })); await waitFor(() => expect(titles()).toHaveLength(2))
    await pick('By channel', 'Order: Most viewed'); await waitFor(() => expect(s.feeds().at(-1)!.query.sort).toBe('channel'))
    expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ feed_filter: 'All' }, { feed_sort: 'channel' }])
  })
  it('keeps a filter that could not be saved, without a message', async () => {
    await open([video('a'), video('b', { watched: true })], '#feed', { answers: { 'PUT /api/settings': () => new Error('no') } })
    await userEvent.click(screen.getByRole('radio', { name: 'Unwatched' })); await waitFor(() => expect(titles()).toEqual(['Title of a'])); await new Promise(r => setTimeout(r, 30))
    expect(screen.getByRole('radio', { name: 'Unwatched' })).toBeChecked(); expect(screen.queryByRole('alert')).toBeNull()
  })
  it('searches once typing pauses', async () => {
    const s = await open([video('a', { title: 'Boat' }), video('b')]); s.calls.length = 0
    await userEvent.type(screen.getByRole('textbox', { name: 'Search your videos' }), 'boat'); await waitFor(() => expect(titles()).toEqual(['Boat'])); expect(s.feeds().filter(c => c.query.q).map(c => c.query.q)).toEqual(['boat'])
    await userEvent.click(screen.getByRole('button', { name: 'Clear the search' })); await waitFor(() => expect(titles()).toHaveLength(2))
  })
  it('changes how videos are shown', async () => {
    const s = await open([video('a')]); await userEvent.click(screen.getByRole('button', { name: 'List' })); expect(screen.getByRole('list', { name: 'Videos' })).toHaveClass('rows'); expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true')
    await pick('Large'); await pick('Compact'); await waitFor(() => expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ view_mode: 'list' }, { thumbnail_size: 'large' }, { card_density: 'compact' }]))
  })
  it('hides and shows deleted videos, and remembers it', async () => {
    await open([video('a'), video('g', { ghost: true })]); await pick('Hide deleted videos'); await waitFor(() => expect(titles()).toEqual(['Title of a'])); expect(localStorage.getItem('feed_ghosts')).toBe('false'); expect(screen.getByText('1 video')).toBeInTheDocument()
    expect(within(await menu()).getByText('Show deleted videos')).toBeInTheDocument()
  })
  it('marks all that match as watched', async () => {
    const s = await open(many(130)); await pick('Mark all as watched'); expect(await screen.findByRole('dialog')).toHaveTextContent('130 videos'); await userEvent.click(screen.getByRole('button', { name: 'Mark as watched' })); await waitFor(() => expect(s.sent('POST', '/api/feed/watched')).toHaveLength(1))
  })
  it('leaves watched videos out when they are set to hidden', async () => { const s = await open([video('a')], '#feed', { settings: { watched_style: 'hidden' } }); expect(s.feeds().find(c => !c.query.list)!.query.watched).toBe('0') })
  it('loads more on request', async () => {
    await open(many(130)); expect(titles()).toHaveLength(100); expect(screen.getByText('100 of 130 videos')).toBeInTheDocument(); await userEvent.click(screen.getByRole('button', { name: 'Load more' })); await waitFor(() => expect(titles()).toHaveLength(130)); expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull()
  })
})

describe('continue watching', () => {
  const some = [video('a', { time: 100 }), video('b', { time: 200 }), video('c')]
  const row = () => screen.queryByRole('region', { name: 'Continue watching' })
  it('is there only without filter, search and channel', async () => {
    await open(some); await waitFor(() => expect(row()).not.toBeNull()); expect(within(row()!).getAllByRole('link')).toHaveLength(2)
    await userEvent.click(screen.getByRole('radio', { name: 'Unwatched' })); await waitFor(() => expect(row()).toBeNull())
  })
  it('has two arrows for a plain mouse, once not everything fits', async () => {
    const wide = (all: number) => { vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.matches('.cont ul') ? all : 0 }); vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.matches('.cont ul') ? 1000 : 0 }) }
    wide(1000); const s = await open(some); await waitFor(() => expect(row()).not.toBeNull()); const arrow = (n: string) => within(row()!).queryByRole('button', { name: n }); expect(arrow('Scroll right')).toBeNull()
    wide(2600); act(() => { dispatchEvent(new Event('resize')) }); const off = (n: string) => arrow(n)!.getAttribute('aria-disabled') === 'true'; expect([off('Scroll left'), off('Scroll right')]).toEqual([true, false])
    const ul = row()!.querySelector('ul')!, to = vi.fn(({ left }: ScrollToOptions) => { ul.scrollLeft = Math.max(0, Math.min(1600, left!)); ul.dispatchEvent(new Event('scroll')) }); ul.scrollTo = to as typeof ul.scrollTo
    await userEvent.click(arrow('Scroll left')!); expect(to).not.toHaveBeenCalled(); expect(arrow('Scroll left')).toHaveFocus() // off, but the Tab key gets there and does not lose its place
    ;[...ul.children].forEach((c, i) => Object.defineProperties(c, { offsetLeft: { value: 4 + i * 372 }, offsetWidth: { value: 360 } }))
    await userEvent.click(arrow('Scroll right')!); expect(to.mock.calls.map(c => c[0].left)).toEqual([744]); await waitFor(() => expect(off('Scroll left')).toBe(false))
    ul.scrollLeft = 900; await userEvent.click(arrow('Scroll right')!); expect(to.mock.lastCall![0].left).toBe(1488) // clicked again while it moves: still a whole card
    // In Glass a part of the row lies behind the side menu: that part does not count.
    ul.style.paddingLeft = '400px'; ul.scrollLeft = 0; await userEvent.click(arrow('Scroll right')!); expect(to.mock.lastCall![0].left).toBe(372); ul.style.paddingLeft = ''; ul.scrollLeft = 1488
    await userEvent.click(arrow('Scroll right')!); await waitFor(() => expect(off('Scroll right')).toBe(true)); await userEvent.click(arrow('Scroll left')!); expect(to.mock.lastCall![0].left).toBe(744); expect(s.sent('PUT', '/api/progress/a')).toEqual([]); vi.restoreAllMocks()
  })
  it('is not on a channel page', async () => { await open(some, '#feed/a'); expect(row()).toBeNull() })
  it('marks several as watched', async () => {
    const s = await open(some); await userEvent.click(await screen.findByRole('button', { name: 'Select' })); await userEvent.click(screen.getByLabelText('Title of a')); await userEvent.click(screen.getByLabelText('Title of b'))
    await userEvent.click(screen.getByRole('button', { name: 'Mark 2 videos as watched' })); await waitFor(() => expect(row()).toBeNull()); await waitFor(() => expect(s.calls.filter(c => c.method === 'PUT').map(c => c.path)).toEqual(['/api/progress/a', '/api/progress/b']))
  })
})

describe('downloads in the feed', () => {
  it('come first, and stand in for the deleted card', async () => {
    const s = await open([video('a'), video('g', { ghost: true })]); act(() => { s.lib.downloads.value = [download('g')] })
    expect(document.querySelector('.cards')!.firstElementChild).toHaveTextContent('Load g'); expect(titles()).toEqual(['Title of a'])
    await userEvent.click(screen.getByRole('button', { name: '1 downloading' })); await userEvent.click(screen.getByRole('menuitem', { name: 'Stop the download' })); expect(s.sent('POST', '/api/downloads/cancel-all')).toHaveLength(1)
  })
  it('stay until their video is listed, so there is never a gap', async () => {
    const s = await open([video('a')]), first = { videos: '1', progress: '1', later: '1', seen: '1' }
    act(() => { s.lib.topics.value = first; s.lib.downloads.value = [download('n')] }); s.videos = [video('n'), video('a')]
    act(() => batch(() => { s.lib.downloads.value = []; s.lib.topics.value = { ...first, videos: '2' } })); expect(document.querySelector('.loading')).not.toBeNull()
    await waitFor(() => expect(titles()).toEqual(['Title of n', 'Title of a'])); expect(document.querySelector('.loading')).toBeNull()
  })
  it('the ring in the header moves while there is nothing to count', async () => {
    const s = await open([video('a')]), say = (...all: Download['status'][]) => act(() => { s.lib.downloads.value = all.map((status, i) => download(`x${i}`, { status })) }), ring = () => document.querySelector('.dl-chip .ring')
    say('starting', 'checking'); expect(ring()).toHaveClass('asks'); say('starting', 'downloading'); expect(ring()).not.toHaveClass('asks'); say('processing'); expect(ring()).toHaveClass('ends')
  })
  it('of other channels are not on a channel page', async () => { const s = await open([video('a')], '#feed/a'); act(() => { s.lib.downloads.value = [download('x', { channel_id: 'b' })] }); expect(document.querySelector('.loading')).toBeNull() })
})

describe('channel page', () => {
  it('has the channel\'s own tools', async () => {
    const s = await open([video('a'), video('b', { channel_id: 'b' })], '#feed/a'); expect(titles()).toEqual(['Title of a']); expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Slow Rails'); expect(screen.getByRole('link', { name: 'Browse' })).toHaveAttribute('href', '#browse/a')
    await userEvent.click(screen.getByRole('button', { name: 'Check this channel for new videos' })); expect(s.sent('POST', '/api/channels/a/check')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'Remove this channel' })); await userEvent.click(await screen.findByRole('button', { name: 'Remove channel' })); await waitFor(() => expect(location.hash).toBe('#feed'))
  })
  it('says that it is paused', async () => { await open([video('b', { channel_id: 'b' })], '#feed/b'); expect(screen.getByText('1 video, paused')).toBeInTheDocument() })
  it('cannot be checked or browsed for single videos', async () => { await open([], '#feed/uncategorized'); expect(screen.queryByRole('link', { name: 'Browse' })).toBeNull(); expect(screen.queryByRole('button', { name: /^Check/ })).toBeNull() })
  it('goes to the feed when the channel is gone', async () => { await open([], '#feed/gone'); await waitFor(() => expect(location.hash).toBe('#feed')) })
})

describe('nothing to show', () => {
  it('starts with adding a channel', async () => { await open([], '#feed', { channels: [] }); await userEvent.click(screen.getByRole('button', { name: 'Add a channel' })); expect(await screen.findByRole('dialog', { name: 'Add a channel' })).toBeInTheDocument() })
  it('offers all videos when a filter leaves none', async () => { await open([video('a', { watched: true })], '#feed', { settings: { feed_filter: 'Unwatched' } }); expect(screen.getByText('No videos match')).toBeInTheDocument(); await userEvent.click(screen.getByRole('button', { name: 'Show all videos' })); await waitFor(() => expect(titles()).toHaveLength(1)) })
  it('waits for the first download', async () => { await open([]); expect(screen.getByText('No videos yet')).toBeInTheDocument() })
  it('can try again after a failed load', async () => { const s = await open([video('a')], '#feed', { down: true }); await screen.findByText('Your videos could not be loaded'); s.down = false; await userEvent.click(screen.getByRole('button', { name: 'Try again' })); await waitFor(() => expect(titles()).toHaveLength(1)) })
})

describe('on a phone', () => {
  it('has channels, search and everything else in one menu', async () => {
    await open([video('a')], '#feed', { phone: true }); expect(within(screen.getByRole('navigation', { name: 'Channels' })).getAllByRole('link').map(l => l.textContent)).toEqual(['SSlow Rails', 'TTidewatch']); expect(screen.queryByRole('textbox')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Search' })); expect(screen.getByRole('textbox', { name: 'Search your videos' })).toHaveFocus()
    expect(within(await menu()).getAllByRole('menuitemradio').map(i => i.textContent)).toEqual(['Newest first', 'Most viewed', 'By channel', 'Grid', 'List', 'Small', 'Medium', 'Large', 'Compact', 'Comfortable', 'Spacious']); expect(screen.getByRole('menuitemradio', { name: 'Newest first' })).toHaveAttribute('aria-checked', 'true')
  })
  describe('pulling down', () => {
    const start = async () => { vi.spyOn(performance, 'now').mockImplementation(() => now); const s = await open([video('a')], '#feed', { phone: true }); return { s, before: s.feeds().length } }
    let now = 10_000
    const touch = (type: string, y = 0, x = 50) => fireEvent(document.querySelector('.cards')!, Object.assign(new Event(type, { bubbles: true }), { touches: [{ clientX: x, clientY: y }] }))
    const pull = async (to: number, ms = 600, x = 50) => { now += 1000; touch('touchstart', 100); touch('touchmove', 100 + (to - 100) / 2, x); touch('touchmove', to, x); now += ms; await new Promise(r => setTimeout(r, 20)) }
    const state = () => document.querySelector('.pull')!.className.replace('pull ', ''), calm = async (s: { feeds: () => unknown[] }, before: number) => { await new Promise(r => setTimeout(r, 30)); expect(state()).toBe('idle'); expect(s.feeds()).toHaveLength(before) }
    afterEach(() => { vi.restoreAllMocks() })
    it('far enough loads again', async () => { const { s, before } = await start(), felt = vi.fn(); Object.assign(navigator, { vibrate: felt }); await pull(290); expect(state()).toBe('pulling'); expect(felt).not.toHaveBeenCalled(); touch('touchmove', 440); touch('touchmove', 460); await new Promise(r => setTimeout(r, 20)); expect(state()).toBe('ready'); expect(felt).toHaveBeenCalledTimes(1); touch('touchend'); await waitFor(() => expect(s.feeds().length).toBeGreaterThan(before)); expect(screen.getByText('Loading again')).toBeInTheDocument(); await waitFor(() => expect(state()).toBe('idle')); delete (navigator as { vibrate?: unknown }).vibrate })
    it('a short one does nothing', async () => { const { s, before } = await start(); await pull(170); expect(state()).toBe('idle'); touch('touchend'); await pull(430); expect(state()).toBe('pulling'); touch('touchend'); await calm(s, before) })
    it('can be taken back', async () => { const { s, before } = await start(); await pull(460); expect(state()).toBe('ready'); touch('touchmove', 260); touch('touchend'); await calm(s, before) })
    it('a flick is no pull', async () => { const { s, before } = await start(); await pull(600, 150); touch('touchend'); await calm(s, before) })
    it('not sideways, nor while the page still moves, nor when interrupted', async () => {
      const { s, before } = await start(); await pull(460, 600, 200); expect(state()).toBe('idle'); touch('touchend'); await calm(s, before)
      now += 1000; fireEvent.scroll(document.querySelector('.page')!); now += 200; touch('touchstart', 100); touch('touchmove', 280); touch('touchmove', 460); now += 600; touch('touchend'); await calm(s, before)
      await pull(460); expect(state()).toBe('ready'); touch('touchcancel'); await calm(s, before)
    })
  })
})

describe('coming back', () => {
  it('starts a new page at the top and returns to where it was', async () => {
    await open([video('a', { title: 'Boat' }), video('b')]); const pane = () => screen.getByRole('main').firstElementChild!, at = (name: string) => waitFor(() => { expect(screen.getAllByRole('heading', { level: 1 }).map(h => h.textContent)).toEqual([name]) })
    await userEvent.type(screen.getByRole('textbox', { name: 'Search your videos' }), 'boat'); await waitFor(() => expect(titles()).toEqual(['Boat'])); pane().scrollTop = 640
    await userEvent.click(screen.getByRole('link', { name: /^Rejected/ })); await at('Rejected'); expect(pane().scrollTop).toBe(0)
    history.back(); await at('Feed'); expect(pane().scrollTop).toBe(640); expect(titles()).toEqual(['Boat']); expect(screen.getByRole('textbox', { name: 'Search your videos' })).toHaveValue('boat')
    await userEvent.click(screen.getByRole('link', { name: /^Rejected/ })); await at('Rejected'); await userEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Feed' })); await at('Feed')
    expect(pane().scrollTop).toBe(0); expect(screen.getByRole('textbox', { name: 'Search your videos' })).toHaveValue('')
  })
})

describe('the header on a phone', () => {
  it('has Add where a computer checks all channels', async () => {
    await open([video('a')], '#feed', { phone: true }); const add = await screen.findByRole('button', { name: 'Add a channel or a video' }); expect(add.closest('header')).not.toBeNull(); expect(screen.queryByRole('button', { name: 'Check for new videos' })).toBeNull(); expect(add.nextElementSibling!.querySelector('[aria-label=View]') ?? add.nextElementSibling).toHaveAccessibleName('View'); expect(screen.getAllByRole('button', { name: 'Add a channel or a video' })).toHaveLength(1)
  })
  it('of one channel checks that channel', async () => { await open([video('a')], '#feed/a', { phone: true }); expect(await screen.findByRole('button', { name: 'Check this channel for new videos' })).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Add a channel or a video' })).toBeNull() })
  it('for a member checks nothing', async () => {
    localStorage.setItem('untube_me', JSON.stringify({ id: 2, name: 'Noor', role: 'member', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [] }))
    try { for (const [hash, phone] of [['#feed', false], ['#feed/a', true]] as const) { cleanup(); await open([video('a')], hash, { phone }); await screen.findByRole('button', { name: 'View' }); expect(screen.queryByRole('button', { name: /for new videos/ })).toBeNull() } } finally { localStorage.removeItem('untube_me') }
  })
  it('leaves Add out when that is chosen, on a phone only', async () => {
    const s = await open([video('a')], '#feed', { phone: true, settings: { feed_add_button: false } }); expect(screen.getByRole('button', { name: 'View' })).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Add a channel or a video' })).toBeNull(); expect(screen.queryByRole('button', { name: 'Check for new videos' })).toBeNull()
    act(() => { s.lib.settings.value = { feed_add_button: true } as Settings }); expect(screen.getByRole('button', { name: 'Add a channel or a video' })).toBeInTheDocument()
  })
  it('keeps Add in the menu of a computer', async () => { await open([video('a')], '#feed', { settings: { feed_add_button: false } }); expect(screen.getAllByRole('button', { name: 'Add a channel or a video' })).toHaveLength(1) })
  it('of a computer keeps both', async () => { await open([video('a')], '#feed'); expect(await screen.findByRole('button', { name: 'Check for new videos' })).toBeInTheDocument(); expect(screen.getAllByRole('button', { name: 'Add a channel or a video' })).toHaveLength(1) })
})
