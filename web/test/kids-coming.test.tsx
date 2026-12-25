/** What is on its way to a child, and the channels a grown-up made for it. */
import { act, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { film, FILMS, hill, openKids } from './kids'

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (...names: (string | RegExp)[]) => { for (const n of names) await userEvent.click(await button(n)) }
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const clock = () => vi.useFakeTimers({ shouldAdvanceTime: true })
const comes = (videos: number, progress: number, ...from: string[]) => ({ videos, progress, from })
const speak = vi.fn()
beforeEach(() => {
  sessionStorage.clear(); speak.mockClear()
  vi.stubGlobal('speechSynthesis', { getVoices: () => [{ lang: 'en-GB', localService: true }], speak, cancel() {}, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal('SpeechSynthesisUtterance', class { lang = ''; voice = null; rate = 1; constructor(readonly text: string) {} })
})

describe('a video on its way', () => {
  it('is a parcel in front of the channels, and says who it is from', async () => {
    await openKids(hill({ coming: comes(1, 40, 'Robin') })); const parcel = await button('A video from Robin is on its way'); expect(parcel).toHaveTextContent('On its way'); expect(document.querySelector('.makers > :first-child')).toBe(parcel); expect(parcel.querySelector<HTMLElement>('.parcel')!.style.getPropertyValue('--full')).toBe('0.4')
    await userEvent.click(parcel); expect(speak.mock.calls.map(c => (c[0] as { text: string }).text)).toEqual(['A video from Robin is on its way']); await button('Watch The night train') // nothing else happens
  })
  it('several, from two, and in Dutch', async () => {
    await openKids(hill({ language: 'nl', coming: comes(3, 0, 'Noor', 'Robin') })); expect(await button('Er zijn 3 filmpjes van Noor en Robin onderweg')).toHaveTextContent('3Onderweg')
  })
  it('without anybody’s name', async () => { await openKids(hill({ coming: comes(1, 5) })); await button('A video is on its way') })
  it('fills up while it is asked more often, and then the video is there', async () => {
    clock(); const s = await openKids(hill({ coming: comes(1, 10, 'Robin') })), full = () => document.querySelector<HTMLElement>('.parcel')?.style.getPropertyValue('--full'); await button(/on its way/); const n = () => s.sent('GET', '/api/kids/now').length
    await later(15_000); const before = n(); s.now.hill = { ...s.now.hill, coming: comes(1, 80, 'Robin') }; await later(5000); expect(n()).toBe(before + 1); expect(full()).toBe('0.8')
    s.now.hill = hill({ sign: 'two', coming: null, videos: [film('new', 'Snow', 'UCa', { sent: { name: 'Robin' } }), ...FILMS] }); await later(5000); await waitFor(() => expect(document.querySelector('.parcel')).toBeNull()); await screen.findByText('Snow')
    const calm = n(); await later(10_000); expect(n()).toBe(calm)
  })
  it('one that waits is not asked for all the time', async () => { clock(); const s = await openKids(hill({ coming: comes(1, 0, 'Robin') })); await button(/on its way/); await later(1000); const before = s.sent('GET', '/api/kids/now').length; await later(12_000); expect(s.sent('GET', '/api/kids/now').length).toBe(before) })
  it('the very first one', async () => { await openKids(hill({ channels: [], videos: [], coming: comes(1, 30, 'Robin') })); await screen.findByText('A video from Robin is on its way', { selector: '.nothing' }) })
  it('nothing on its way: no parcel', async () => { await openKids(); await button('Watch The night train'); expect(document.querySelector('.parcel')).toBeNull() })
  it('in the older look it is a line above the cards', async () => {
    await openKids(hill({ look: 'older', coming: comes(2, 25, 'Robin') })); await screen.findByText('2 videos from Robin are on their way'); expect(screen.getByRole('progressbar', { name: 'On its way' })).toHaveAttribute('aria-valuenow', '25')
    await press('Channels'); expect(screen.queryByText(/on their way/)).toBeNull()
  })
})

describe('a channel that was made for the child', () => {
  const OWN = { id: 'own-7', name: 'Trains', picture: '', drawing: 'trains', tint: 5, videos: 2 }
  it('has its drawing and its colour, also on the cards', async () => {
    await openKids(hill({ channels: [OWN, ...hill().channels], videos: [film('depot', 'The last steam depot', 'own-7'), FILMS[0]] })); const it = await button('Trains'); expect(it.querySelector('.drawing')).not.toBeNull(); expect(it.querySelector<HTMLElement>('.fig')!.style.getPropertyValue('--c')).toBe('#5b9dff')
    expect((await button('Watch The last steam depot')).closest<HTMLElement>('.film')!.style.getPropertyValue('--c')).toBe('#5b9dff')
  })
  it('does not change how the others look', async () => {
    await openKids(); const colour = async () => (await button('Slow Rails')).querySelector<HTMLElement>('.fig')!.style.getPropertyValue('--c'), was = await colour(); document.body.innerHTML = ''
    await openKids(hill({ channels: [OWN, ...hill().channels] })); expect(await colour()).toBe(was)
  })
  it('with a photo there is no drawing', async () => { await openKids(hill({ channels: [{ ...OWN, picture: '/api/kids/channels/own-7/picture?5' }] })); const it = await button('Trains'); expect(it.querySelector('.skin img')).toHaveAttribute('src', '/api/kids/channels/own-7/picture?5'); expect(it.querySelector('.drawing')).toBeNull() })
  it('shows what is in it', async () => {
    const s = await openKids(hill({ channels: [OWN, ...hill().channels] }), { answers: { 'GET /api/kids/videos': () => [film('depot', 'The last steam depot', 'own-7')] } }); await press('Trains'); await button('Watch The last steam depot'); expect(s.sent('GET', '/api/kids/videos').map(c => c.query)).toEqual([{ channel: 'own-7' }])
  })
})
