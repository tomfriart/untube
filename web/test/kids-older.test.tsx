import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FILMS, film, hill, openKids, time } from './kids'
import { refuse, type Answer } from './library'

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (...names: (string | RegExp)[]) => { for (const n of names) await userEvent.click(await button(n)) }
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const clock = () => vi.useFakeTimers({ shouldAdvanceTime: true })
const titles = () => [...document.querySelectorAll('.o-card strong')].map(e => e.textContent)
const shows = (...all: string[]) => waitFor(() => expect(titles()).toEqual(all))
const [TRAIN, KELP, DEPOT] = ['The night train', 'What lives under a kelp forest', 'The last steam depot'] as const
beforeEach(() => { sessionStorage.clear() })

/** The server, which can look for a word and give so many at a time. */
const finding = (all = FILMS): Answer => ({ query: q }) => all.filter(v => (!q.channel || v.channel === q.channel) && (!q.stars || v.star) && (!q.q || v.title.toLowerCase().includes(q.q)) && (!q.only || (q.only === 'new') === !v.time)).slice(+(q.start ?? 0), +(q.start ?? 0) + 40)
const older = (more: object = {}, all = FILMS, answers: Record<string, Answer> = {}) => openKids(hill({ look: 'older', videos: all.slice(0, 40), ...more }), { answers: { 'GET /api/kids/videos': finding(all), ...answers } })
const searches = (s: Awaited<ReturnType<typeof older>>) => s.sent('GET', '/api/kids/videos').map(c => c.query)

describe('the older look', () => {
  it('greets the child, says the minutes and shows more at once', async () => {
    await older(); await screen.findByRole('heading', { name: 'Hi Finn' }); expect(screen.getByRole('status')).toHaveTextContent('40 min'); await shows(TRAIN, KELP, DEPOT)
    expect(within(await button(`Watch ${TRAIN}`)).getByText('10:00')).toBeInTheDocument(); expect(document.querySelector('.land')).toBeNull(); expect(screen.queryByRole('button', { name: 'Read the title aloud' })).toBeNull()
    expect(document.documentElement.style.background).toBe('rgb(23, 24, 74)'); expect(await button('Watch')).toHaveAttribute('aria-current', 'page')
  })
  it('new ones, not finished ones, and all again', async () => {
    const s = await older(); await press('New'); await shows(KELP, DEPOT); expect(await button('New')).toHaveAttribute('aria-pressed', 'true'); expect(await button('All')).toHaveAttribute('aria-pressed', 'false')
    await press('Not finished'); await shows(TRAIN); await press('Not finished'); await shows(TRAIN); await press('All'); await shows(TRAIN, KELP, DEPOT); expect(searches(s)).toEqual([{ only: 'new' }, { only: 'unfinished' }])
  })
  it('says so when there is nothing', async () => {
    await older({}, [film('kelp', KELP, 'UCb')]); await press('Not finished'); await screen.findByText('Nothing to finish. Pick something new!'); await press('Favourites'); await screen.findByText('No favourites yet. Tap the star while you watch.')
  })
  it('a channel, from all channels', async () => {
    await older(); await press('Channels'); expect(titles()).toEqual([]); await press('Tidewatch'); await shows(KELP); await screen.findByRole('heading', { name: 'Tidewatch' }); expect(await button('Channels')).toHaveAttribute('aria-pressed', 'true')
    await press('Channels', 'Slow Rails'); await shows(TRAIN, DEPOT); await press('All'); await shows(TRAIN, KELP, DEPOT); expect(screen.queryByRole('heading', { name: 'Slow Rails' })).toBeNull()
  })
  it('what a grown-up sent, and how far one is', async () => {
    await older({}, [film('kelp', KELP, 'UCb', { sent: { name: 'Robin' } }), film('train', TRAIN, 'UCa', { time: 120 })]); expect(within(await button(`Watch ${KELP}`)).getByText('From Robin')).toBeInTheDocument()
    expect((await button(`Watch ${TRAIN}`)).querySelector<HTMLElement>('.o-far')!.style.getPropertyValue('--at')).toBe('0.2')
  })
  it('in the evening it says that only short ones are left', async () => { await older({ time: time(5) }); await screen.findByText('Only short videos now. The time is almost up.'); expect(screen.getByRole('status')).toHaveTextContent('One more video') })
  it('at night it is night', async () => { await older({ time: time(0), videos: [] }); await screen.findByRole('heading', { name: 'All done for today' }) })
  it('in Dutch', async () => {
    await older({ language: 'nl' }); await screen.findByRole('heading', { name: 'Hoi Finn' }); await press('Niet afgekeken'); await shows(TRAIN); await userEvent.type(screen.getByRole('searchbox', { name: 'Zoek in je filmpjes' }), 'zzz'); await screen.findByText('Niets gevonden voor “zzz”.')
    for (const n of ['Alles', 'Nieuw', 'Kanalen', 'Kijken', 'Favorieten', 'Vraag iets']) await button(n)
  })
  it('another look is there within a moment, with everything as it starts', async () => {
    clock(); const s = await older(); await press('New'); await shows(KELP, DEPOT); s.now.hill = hill({ sign: 'two' }); await later(16_000); await button('Next video'); await button(`Watch ${TRAIN}`)
    s.now.hill = hill({ sign: 'three', look: 'older' }); await later(16_000); await shows(TRAIN, KELP, DEPOT)
  })
})

describe('looking for something', () => {
  const box = () => screen.findByRole('searchbox', { name: 'Find in your videos' })
  it('asks once one stops typing', async () => {
    const s = await older(); await userEvent.type(await box(), 'steam'); await shows(DEPOT); expect(searches(s)).toEqual([{ q: 'steam' }])
    await press('Clear'); expect(await box()).toHaveValue(''); await shows(TRAIN, KELP, DEPOT); expect(await box()).toHaveFocus()
  })
  it('looks everywhere, and another choice ends it', async () => {
    const s = await older(); await press('New'); await userEvent.type(await box(), 'train'); await shows(TRAIN); expect(await button('New')).toHaveAttribute('aria-pressed', 'false'); expect(searches(s).at(-1)).toEqual({ q: 'train' })
    await press('Not finished'); expect(await box()).toHaveValue(''); await shows(TRAIN); await userEvent.type(await box(), '  '); await press('Favourites', 'Watch'); expect(await box()).toHaveValue('')
  })
  it('finds nothing: ask for it', async () => {
    const s = await older({ asks: { time: '', subjects: [], words: [] } }, FILMS, { 'POST /api/kids/ask': () => ({ asks: { time: '', subjects: [], words: ['zeppelin'] }, sign: 'x' }) })
    await userEvent.type(await box(), 'zeppelin'); await screen.findByText('Nothing found for “zeppelin”.'); await press('Ask Robin'); expect(await screen.findByRole('textbox', { name: 'Or in your own words' })).toHaveValue('zeppelin')
    await press('Ask Robin'); await screen.findByRole('heading', { name: 'Robin knows now!' }); expect(s.sent('POST', '/api/kids/ask').map(c => c.body)).toEqual([{ words: 'zeppelin' }]); await press('Back to all videos'); expect(await box()).toHaveValue('zeppelin')
  })
  it('no connection is not the same as nothing found', async () => {
    let down = true; await older({}, FILMS, { 'GET /api/kids/videos': c => down ? refuse(502, {}) : finding()(c) }); await userEvent.type(await box(), 'steam'); await screen.findByText('UnTube does not answer.'); expect(screen.queryByText(/Nothing found/)).toBeNull(); expect(await box()).toHaveValue('steam')
    down = false; await press('Try again'); await shows(DEPOT)
  })
})

describe('a long list', () => {
  const MANY = Array.from({ length: 95 }, (_, i) => film(`v${i}`, `Video ${i}`))
  it('more of it, until the end', async () => {
    const s = await older({}, MANY); await waitFor(() => expect(titles()).toHaveLength(40)); await press('Show more'); await waitFor(() => expect(titles()).toHaveLength(80)); await press('Show more'); await waitFor(() => expect(titles()).toHaveLength(95))
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull(); expect(searches(s)).toEqual([{ start: '40' }, { start: '80' }])
  })
  it('back from a video everything stands where it was', async () => {
    const s = await older({}, MANY); await userEvent.type(await screen.findByRole('searchbox'), 'video'); await waitFor(() => expect(searches(s)).toHaveLength(1)); await press('Show more'); await waitFor(() => expect(titles()).toHaveLength(80))
    const page = document.querySelector('.o-page')!; page.scrollTop = 900; page.dispatchEvent(new Event('scroll')); await press('Watch Video 60', 'Back to all videos'); await waitFor(() => expect(titles()).toHaveLength(80))
    expect(document.querySelector('.o-page')!.scrollTop).toBe(900); expect(screen.getByRole('searchbox')).toHaveValue('video'); await waitFor(() => expect(searches(s).slice(-2)).toEqual([{ q: 'video' }, { q: 'video', start: '40' }])); expect(titles()).toHaveLength(80)
    await press('New'); expect(document.querySelector('.o-page')!.scrollTop).toBe(0)
  })
  it('after half an hour of rest it starts anew', async () => {
    clock(); const s = await older({}, MANY); await userEvent.type(await screen.findByRole('searchbox'), 'video 9'); await waitFor(() => expect(titles()).toHaveLength(6)); const page = document.querySelector('.o-page')!; page.scrollTop = 300; page.dispatchEvent(new Event('scroll'))
    await later(31 * 60_000); await waitFor(() => expect(titles()).toHaveLength(40)); expect(screen.getByRole('searchbox')).toHaveValue(''); expect(document.querySelector('.o-page')!.scrollTop).toBe(0); expect(s.sent('GET', '/api/kids').length).toBeGreaterThan(1)
  })
})

describe('the own page', () => {
  it('says who sees what it watches as the child calls them', async () => { await older({ guardians: ['Noor', 'Robin'], called: { Noor: 'grandma' } }); await press('Finn'); await screen.findByText('Grandma and Robin can see what you watch.') })
  it('says who sees what it watches', async () => { await older({ guardians: ['Noor', 'Robin'] }); await press('Finn'); await screen.findByText('Noor and Robin can see what you watch.') })
  it('not for who can not read yet', async () => { await openKids(); await press('Finn'); await button('That’s me!'); expect(screen.queryByText(/can see what you watch/)).toBeNull() })
})
