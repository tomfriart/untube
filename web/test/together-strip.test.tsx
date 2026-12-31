/** The strip below the picture: who watches along and what happened last. And what comes over the picture. */
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Playback } from '../src/player/playback'
import { happened, named } from '../src/together/says'
import { Session, type Seat } from '../src/together/session'
import { Notice, Strip } from '../src/together/Strip'
import type { State } from '../src/together/talk'
import { server } from './library'
import { MILA, one, party, ROBIN, SAM, said, state } from './together'

let s: Session, room: ReturnType<typeof party>, p: Playback
const strip = () => within(screen.getByRole('region', { name: 'Watching together' }))
const open = async (first: Partial<State> = {}, at: Partial<Seat> = {}, leave = () => { s.leave() }) => {
  room = party(first); server([], room.answers); s = new Session({ code: 'CODE', seat: 'SEAT', how: 'host', link: '', ...at }); p = new Playback(); p.led.value = !s.host
  render(<><Strip s={s} p={p} at="#watch/boat" leave={leave} /><Notice s={s} p={p} /></>); await waitFor(() => expect(s.state.value).toBeTruthy())
}
const hear = async (more: Partial<State>) => { await act(async () => { room.hear(more); await vi.waitFor(() => expect(s.state.value).toMatchObject(more)) }) }
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
beforeEach(() => { localStorage.clear() })
afterEach(() => { s?.leave(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('in words', () => {
  it('names', () => { expect([['Robin'], ['Robin', 'Sam'], ['Robin', 'Sam', 'Mila'], []].map(named)).toEqual(['Robin', 'Robin and Sam', 'Robin, Sam and Mila', '']) })
  const host = { people: [ROBIN, MILA] }, mila = { you: 3, people: [ROBIN, MILA] }
  it.each([
    ['nothing yet', host, null, 'Press play when everybody is here'], ['nothing yet', mila, null, 'You can pause and jump too'], ['nothing yet', { ...mila, may: false }, null, 'Only Robin can pause and jump'],
    ['play', host, said(ROBIN, 'play'), 'You pressed play'], ['play', mila, said(ROBIN, 'play'), 'Robin pressed play'], ['pause', host, said(MILA, 'pause'), 'Mila pressed pause'], ['pause', mila, said(MILA, 'pause'), 'You pressed pause'],
    ['jump', host, said(MILA, 'jump', { at: 252 }), 'Mila jumped to 4:12'], ['jump', mila, said(MILA, 'jump', { at: 252 }), 'You jumped to 4:12'],
    ['in', host, said(MILA, 'in'), 'Mila is here'], ['in', mila, said(MILA, 'in'), 'You can pause and jump too'], ['out', host, said(MILA, 'out'), 'Mila is gone'], ['lost', host, said(MILA, 'lost'), 'Mila lost the connection'], ['taken', host, said(MILA, 'taken'), 'Mila was taken out'],
    ['video', host, said(ROBIN, 'video'), 'Everybody came along'], ['video', { people: [ROBIN] }, said(ROBIN, 'video'), 'Press play when everybody is here'], ['video', mila, said(ROBIN, 'video'), 'Robin opened another video'],
    ['looking', { ...mila, looking: true }, said(ROBIN, 'looking'), 'Robin is looking for another video'], ['back from looking', mila, said(ROBIN, 'looking'), 'You can pause and jump too'], ['back from looking', host, said(ROBIN, 'looking'), 'Press play when everybody is here'],
    ['may', host, said(ROBIN, 'may'), 'Everybody may pause and jump'], ['may not', { ...host, may: false }, said(ROBIN, 'may'), 'Only you can pause and jump now'], ['may', mila, said(ROBIN, 'may'), 'You can pause and jump too'], ['may not', { ...mila, may: false }, said(ROBIN, 'may'), 'Only Robin can pause and jump now'],
  ] as [string, Partial<State>, State['said'], string][])('%s', (_, how, by, text) => { expect(happened(state({ ...how, said: by }))).toBe(text) })
})

describe('the strip', () => {
  it('of the host: alone, and with others', async () => {
    await open(); expect(strip().getByText('Waiting for the others')).toBeTruthy(); expect(strip().getByRole('status')).toHaveTextContent('Press play when everybody is here'); expect(strip().queryByRole('button', { name: 'Copy link' })).toBeNull()
    await hear({ people: [ROBIN, MILA], said: said(MILA, 'in') }); expect(strip().getByText('2 watching together')).toBeTruthy(); expect(strip().getByRole('status')).toHaveTextContent('Mila is here'); expect(s.place).toBe('#watch/boat')
  })
  it('of who watches along', async () => {
    await open({ you: 3, people: [ROBIN, SAM, MILA] }, { how: 'guest' }); expect(strip().getByText('Watching with Robin and Sam')).toBeTruthy(); expect(strip().queryByRole('button', { name: 'Stop' })).toBeNull()
    await hear({ people: [ROBIN, SAM, MILA, one(4, 'Jules', 'guest'), one(5, 'Alex', 'guest')] }); expect(strip().getByText('5 watching together')).toBeTruthy(); expect(strip().getByText('+1')).toBeTruthy()
  })
  it('ties the player, and lets go of it', async () => { await open(); expect(s.tied).toBe(true); expect(p.tied).toBeTruthy(); act(() => { render(<i />); s.leave() }); expect(p.tied).toBeUndefined() })
  it('copies the link, and says the password that goes with it', async () => {
    await open({}, { link: 'https://tube.example.com/together/CODE', password: 'kelp' }); const copied: string[] = []; vi.stubGlobal('navigator', new Proxy(navigator, { get: (is, k) => k === 'clipboard' ? { writeText: async (t: string) => { copied.push(t) } } : Reflect.get(is, k, is) }))
    await userEvent.click(strip().getByRole('button', { name: 'Copy link' })); expect(await strip().findByRole('button', { name: 'Copied' })).toBeTruthy(); expect(copied).toEqual(['https://tube.example.com/together/CODE'])
    await userEvent.click(strip().getByRole('button', { name: 'Who is here' })); expect(strip().getByText('The password is kelp')).toBeTruthy()
  })
  it('stops for everybody, or only for oneself', async () => { await open(); await userEvent.click(strip().getByRole('button', { name: 'Stop' })); expect([room.left, s.end.value]).toEqual([1, 'left']); cleanup(); const left = vi.fn(); await open({ you: 3 }, { how: 'guest' }, left); await userEvent.click(strip().getByRole('button', { name: 'Leave' })); expect(left).toHaveBeenCalledOnce() })
  it('who is here, who was asked, and what the host may do', async () => {
    await open({ people: [ROBIN, SAM, MILA], asked: [{ id: 2, name: 'Noor', role: 'member', shape: '', tint: 0, photo: 0 }] }); const all = strip().getByRole('button', { name: 'Who is here' }); expect(all).toHaveAttribute('aria-expanded', 'false'); expect(strip().queryByRole('listitem')).toBeNull(); await userEvent.click(all)
    expect(strip().getAllByRole('listitem').map(l => l.textContent)).toEqual(['RYouShares the video', 'SSamUses UnTubeRemove', 'MMilaCame in with the linkRemove', 'NNoorAsked, not here yet'])
    await userEvent.click(within(strip().getAllByRole('listitem')[2]!).getByRole('button', { name: 'Remove' })); await userEvent.click(strip().getByRole('switch', { name: 'Others may pause and jump' })); await waitFor(() => expect(room.did).toEqual([{ what: 'remove', who: 3 }, { what: 'may', may: false }]))
  })
  it('somebody else only sees who is here', async () => { await open({ you: 2, people: [ROBIN, SAM] }, { how: 'member' }); await userEvent.click(strip().getByRole('button', { name: 'Who is here' })); expect(strip().getAllByRole('listitem').map(l => l.textContent)).toEqual(['RRobinShares the video', 'SYouUses UnTube']); expect(strip().queryByRole('switch')).toBeNull(); expect(strip().queryByRole('button', { name: 'Remove' })).toBeNull() })
  it('asks for no photo of who has only the link', async () => { await open({ people: [{ ...ROBIN, photo: 7 }, { ...MILA, photo: 0 }] }); expect([...document.querySelectorAll('.tog img')].map(i => i.getAttribute('src'))).toEqual(['/api/people/1/face?7']) })
})

describe('over the picture', () => {
  const notice = () => document.querySelector('.tog-said')?.textContent ?? ''
  it('what somebody else did, for a moment', async () => {
    await open({ people: [ROBIN, MILA], said: said(MILA, 'in') }); expect(notice(), 'that was before').toBe(''); vi.useFakeTimers({ shouldAdvanceTime: true }); await hear({ said: said(MILA, 'pause', { n: 2 }) }); await waitFor(() => expect(notice()).toContain('Mila pressed pause')); await later(4100); expect(notice()).toBe('')
  })
  it('nothing about oneself', async () => { await open({ people: [ROBIN, MILA], said: said(MILA, 'in') }); await hear({ said: said(ROBIN, 'pause', { n: 2 }) }); expect(notice()).toBe('') })
  it('the host is not heard, looks for another video, or loads', async () => {
    await open({ you: 3, people: [ROBIN, MILA], quiet: 3 }, { how: 'guest' }); expect(notice()).toBe(''); await hear({ quiet: 8 }); expect(notice()).toBe('Robin lost the connection. Waiting 22 s'); await hear({ quiet: 0, looking: true }); expect(notice()).toBe('Robin is looking for another video')
    vi.useFakeTimers({ shouldAdvanceTime: true }); await hear({ looking: false, waits: true }); expect(notice(), 'it may be short').toBe(''); await later(1700); expect(notice()).toBe('Waiting for Robin'); await hear({ waits: false }); expect(notice()).toBe('')
  })
  it('the host hears none of that', async () => { await open({ people: [ROBIN, MILA], quiet: 9, looking: true, waits: true }); expect(notice()).toBe('') })
  it('UnTube does not answer', async () => { await open(); act(() => { s.lost.value = true }); expect(notice()).toBe('No connection to UnTube') })
  it('somebody tries what is up to the host', async () => { await open({ you: 3, people: [ROBIN, MILA], may: false }, { how: 'guest' }); act(() => { p.pause() }); expect(notice()).toBe('Only Robin can pause and jump') })
  it('the browser wants a tap', async () => {
    await open({ you: 3, people: [ROBIN, MILA] }, { how: 'guest' }); const blocked = vi.spyOn(s, 'blocked', 'get').mockReturnValue(true), play = vi.spyOn(p, 'play').mockImplementation(() => {}); act(() => { room.hear({ n: 2 }) })
    await userEvent.click(await screen.findByRole('button', { name: 'Press play to watch along' })); expect(play).toHaveBeenCalledOnce(); blocked.mockRestore()
  })
})
