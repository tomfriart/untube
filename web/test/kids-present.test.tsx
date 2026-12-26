/** What was sent to a child waits in a present, until it opens it. */
import { act, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { film, FILMS, hill, openKids, time } from './kids'

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (...names: (string | RegExp)[]) => { for (const n of names) await userEvent.click(await button(n)) }
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
/** Nobody taps, and it comes out by itself. */
const opened = async () => { for (let i = 0; i < 26; i++) await later(1000) }
const holds = (videos: number, more = 0, ...from: string[]) => ({ videos, later: more, from: from.length ? from : ['Robin'] })
const SENT = { sent: { name: 'Robin' } }, SNOW = film('snow', 'Snow', 'UCa', SENT), RAIN = film('rain', 'Rain', 'UCb', SENT)
const names = () => [...document.querySelectorAll('.deck .film strong, .o-card strong')].map(e => e.textContent)
/** The server that opens it. */
const opens = (films = [SNOW, RAIN]) => { const s: { now?: { hill: object } } = {}; return { 'POST /api/kids/present': () => { s.now!.hill = { ...s.now!.hill, sign: 'open', present: null, videos: [...films, ...FILMS] }; return { films, sign: 'open' } }, of: s } }
const start = async (what: object = {}, films?: typeof FILMS) => { const { of, ...answers } = opens(films), s = await openKids(hill({ present: holds(2), ...what }), { answers }); of.now = s.now; return s }
const speak = vi.fn()
beforeEach(() => {
  sessionStorage.clear(); speak.mockClear(); vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.stubGlobal('speechSynthesis', { getVoices: () => [{ lang: 'en-GB', localService: true }], speak, cancel() {}, addEventListener() {}, removeEventListener() {} })
})
afterEach(() => vi.useRealTimers())
const PRESENT = /^A present/

describe('the present on the hill', () => {
  it('stands in front of the channels, and says how many are in it', async () => {
    await start(); const it = await button('A present with 2 videos'); expect(it).toHaveTextContent('2For you!'); expect(document.querySelector('.makers > :first-child')).toBe(it); expect(names()).toEqual(FILMS.map(f => f.title)) // they are not there yet
  })
  it('with one there is no number', async () => { await start({ present: holds(1) }); expect(await button('A present with a video')).toHaveTextContent(/^For you!$/) })
  it('in Dutch', async () => { await start({ language: 'nl' }); expect(await button('Een cadeautje met 2 filmpjes')).toHaveTextContent('2Voor jou!'); await press(/cadeautje/); await button('Maak het cadeautje open') })
  it('goes before what is still on its way, which comes after it', async () => {
    await start({ coming: { videos: 1, progress: 30, from: ['Robin'] } }); await button(PRESENT); expect(document.querySelector('.parcel')).toBeNull(); await press(PRESENT); await opened(); await button(/on its way/)
  })
  it('sleeps in the evening when what is in it takes too long', async () => {
    const s = await start({ time: time(5), present: holds(0, 1) }); expect(await button('Your present waits for you.')).toHaveTextContent('Tomorrow'); await press('Your present waits for you.'); expect(s.sent('POST', '/api/kids/present')).toHaveLength(0)
  })
  it('sleeps at night too', async () => { await start({ time: time(0), present: holds(0, 1) }); await screen.findByText('Your present waits for you.'); expect(document.querySelector('.sleepers .present')).not.toBeNull() })
  it('at night without one nothing is said', async () => { await start({ time: time(0), present: null }); await screen.findByRole('heading', { name: 'All done for today' }); expect(screen.queryByText(/present/)).toBeNull() })
  it('the very first one', async () => { await start({ channels: [], videos: [] }); await screen.findByText('2 videos from Robin are ready.', { selector: '.nothing' }) })
  it('comes when what was on its way is there', async () => {
    const s = await start({ present: null, coming: { videos: 1, progress: 90, from: ['Robin'] } }); await button(/on its way/); s.now.hill = { ...s.now.hill, sign: 'two', coming: null, present: holds(1) }; await later(5000); await button('A present with a video')
  })
})

describe('opening it', () => {
  it('bow, lid, and out they come, in front of the others', async () => {
    const s = await start(); await press(PRESENT); expect(s.sent('POST', '/api/kids/present')).toHaveLength(1); const gift = await button('Open the present'), step = () => document.querySelector('.opening .present')!.getAttribute('data-step')
    expect(screen.queryByRole('button', { name: PRESENT })).toBeNull(); await later(1000); expect(step()).toBe('0'); await userEvent.click(gift); expect(step()).toBe('1'); await userEvent.click(gift); expect(step()).toBe('2'); expect(names()).toEqual(FILMS.map(f => f.title))
    await userEvent.click(gift); expect(step()).toBe('3'); await opened(); await waitFor(() => expect(document.querySelector('.opening')).toBeNull()); await button('Watch Snow'); expect(names().slice(0, 2)).toEqual(['Snow', 'Rain']); expect(document.querySelector('.deck .gift')).toHaveTextContent('From Robin')
    expect(speak).not.toHaveBeenCalled()
  })
  it('a tap anywhere does', async () => { await start(); await press(PRESENT); await button('Open the present'); await later(1000); await userEvent.click(document.querySelector('.opening')!); expect(document.querySelector('.opening .present')).toHaveAttribute('data-step', '1') })
  it('opens by itself for who does not tap further', async () => { await start(); await press(PRESENT); await button('Open the present'); await opened(); await waitFor(() => expect(document.querySelector('.opening')).toBeNull()); await button('Watch Snow') })
  it('they do not show early, however often it is asked how it is', async () => {
    const s = await start({ coming: { videos: 1, progress: 10, from: [] } }); await press(PRESENT); await button('Open the present'); await later(5200); expect(s.sent('GET', '/api/kids/now').length).toBeGreaterThan(0); expect(document.querySelector('.opening')).not.toBeNull(); expect(names()).toEqual(FILMS.map(f => f.title))
  })
  it('one that was closed halfway has them on the hill', async () => {
    const s = await start(); await press(PRESENT); await button('Open the present'); s.now.hill = { ...s.now.hill, sign: 'night', time: time(0) }; await later(16_000); await screen.findByRole('heading', { name: 'All done for today' }); expect(document.querySelector('.opening')).toBeNull()
    s.now.hill = { ...s.now.hill, sign: 'day', time: time(30) }; await later(16_000); await button('Watch Snow'); expect(document.querySelector('.opening')).toBeNull()
  })
  it('goes back to all videos first', async () => { await start(); await press('Tidewatch'); await waitFor(() => expect(names()).toEqual(['What lives under a kelp forest'])); await press(PRESENT); await button('Open the present'); await opened(); await button('Watch Snow'); expect(names()).toHaveLength(3) })
  it('there is no connection: it stays a present', async () => {
    await openKids(hill({ present: holds(1) }), { answers: { 'POST /api/kids/present': () => new Error('No.') } }); await press(PRESENT); await screen.findByText('No connection'); await button(PRESENT); expect(document.querySelector('.opening')).toBeNull()
  })
  it('it was taken back a moment ago', async () => {
    const s = await openKids(hill({ present: holds(1) }), { answers: { 'POST /api/kids/present': () => { s.now.hill = { ...s.now.hill, sign: 'none', present: null }; return { films: [], sign: 'none' } } } }); await press(PRESENT); await waitFor(() => expect(screen.queryByRole('button', { name: PRESENT })).toBeNull()); expect(document.querySelector('.opening')).toBeNull()
  })
  it('two quick taps open it once', async () => { const s = await start(), it = await button(PRESENT); act(() => { it.click(); it.click() }); await button('Open the present'); expect(s.sent('POST', '/api/kids/present')).toHaveLength(1) })
  it('the screen that is made anew just then does not show them early, or twice', async () => {
    let done = (_: unknown) => {}; const { of, ...answers } = opens(), post = answers['POST /api/kids/present'], s = await openKids(hill({ present: holds(2), coming: { videos: 1, progress: 10, from: [] } }), { answers: { 'POST /api/kids/present': () => { const got = post(); return new Promise(r => { done = () => r(got) }) } } }); of.now = s.now
    await press(PRESENT); await later(6000); done(0); await button('Open the present'); expect(names()).toEqual(FILMS.map(f => f.title)); await opened(); await button('Watch Snow'); expect(names().filter(n => n === 'Snow')).toHaveLength(1)
  })
  it('taps while it comes to the middle, or while they fly, do nothing', async () => {
    let end = () => {}; const animate = vi.fn(() => ({ finished: new Promise<void>(r => { end = r }) })); Object.assign(Element.prototype, { animate }); const step = () => document.querySelector('.opening .present')!.getAttribute('data-step')
    try { await start(); await press(PRESENT); await userEvent.click(await button('Open the present')); expect(step()).toBe('0'); await act(async () => { end() }); await userEvent.click(await button('Open the present')); expect(step()).toBe('1') } finally { delete (Element.prototype as { animate?: unknown }).animate }
    await userEvent.click(await button('Open the present')); await userEvent.click(await button('Open the present')); expect(step()).toBe('3'); await userEvent.click(await button('Open the present')); expect(step()).toBe('3')
  })
  it('one sees what came out before it goes into the carousel', async () => {
    await start(); await press(PRESENT); const gift = await button('Open the present'); await later(1000); for (let i = 0; i < 3; i++) await userEvent.click(gift); await later(1500); expect(document.querySelectorAll('.flying')).toHaveLength(2); await later(1500); await waitFor(() => expect(document.querySelector('.opening')).toBeNull())
  })
  it('shown at once by a grown-up it is gone from the hill', async () => {
    const s = await start({ coming: { videos: 1, progress: 10, from: [] } }); await button(PRESENT); s.now.hill = { ...s.now.hill, present: null }; await later(6000); await waitFor(() => expect(screen.queryByRole('button', { name: PRESENT })).toBeNull())
  })
  it('of very many a few fly, and all of them are there', async () => {
    const many = Array.from({ length: 12 }, (_, i) => film(`m${i}`, `Many ${i}`, 'UCa', SENT)); await start({ present: holds(12) }, many); await press(PRESENT); await button('Open the present'); expect(document.querySelectorAll('.flying')).toHaveLength(5)
    await opened(); await button('Watch Many 0'); for (let i = 0; i < 11; i++) await press('Next video'); await button('Watch Many 11')
  })
})

describe('in the older look', () => {
  it('is a line with a button, and opens the same way', async () => {
    await start({ look: 'older' }); expect(await screen.findByText('2 videos from Robin are ready.')).toBeInTheDocument(); expect(names()).toEqual(FILMS.map(f => f.title)); await press('Open'); await button('Open the present'); await opened(); await button('Watch Snow'); expect(names().slice(0, 2)).toEqual(['Snow', 'Rain'])
  })
  it('sleeps until tomorrow', async () => { await start({ look: 'older', time: time(5), present: holds(0, 2) }); await screen.findByText('Your present waits for you.'); expect(screen.queryByRole('button', { name: 'Open' })).toBeNull() })
})
