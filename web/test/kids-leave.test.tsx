import { act, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hill, openKids, time } from './kids'
import { refuse } from './library'

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (...names: (string | RegExp)[]) => { for (const n of names) await userEvent.click(await button(n)) }
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const clock = () => vi.useFakeTimers({ shouldAdvanceTime: true })
beforeEach(() => { sessionStorage.clear() })

describe('the night and the way out', () => {
  const night = (more: object = {}) => hill({ time: time(0), videos: [], ...more })
  it('says when the sun is back', async () => { await openKids(night()); await screen.findByRole('heading', { name: 'All done for today' }); expect(screen.getByText('The sun is back tomorrow morning at 7.')).toBeInTheDocument() })
  it('before it opens', async () => { await openKids(night({ time: time(0, { why: 'early', back: { days: 0, weekday: 3, at: '07:00' } }) })); await screen.findByRole('heading', { name: 'It is still night' }); expect(screen.getByText('The sun comes up at 7.')).toBeInTheDocument() })
  it('in Dutch', async () => { await openKids(night({ language: 'nl' })); await screen.findByRole('heading', { name: 'Klaar voor vandaag' }); expect(screen.getByText('Morgenochtend om 7 uur is de zon er weer.')).toBeInTheDocument(); await button('Voor grote mensen') })
  it('more time is there within a moment', async () => { clock(); const s = await openKids(night()); await screen.findByRole('heading', { name: 'All done for today' }); s.now.hill = hill({ sign: 'two', time: time(15) }); await later(16_000); await button('Watch The night train') })

  const inside = () => ({ ok: true, at: 'who' })
  const toLeave = async () => { await press('Finn', 'For grown-ups') }
  it('through the own page, with the PIN', async () => {
    const s = await openKids(hill(), { answers: { 'POST /api/kids/leave': inside } }); await toLeave(); await screen.findByRole('heading', { name: 'For grown-ups' }); const ok = await button('OK'); await press('1', '3', '5'); expect(ok).toBeDisabled(); await press('7', 'OK')
    await waitFor(() => expect(s.page.reload).toHaveBeenCalledTimes(1)); expect(s.sent('POST', '/api/kids/leave').map(c => c.body)).toEqual([{ pin: '1357' }]); expect(JSON.parse(localStorage.getItem('untube_door')!)).toBe('who')
  })
  it('with a keyboard, and at night', async () => { const s = await openKids(night(), { answers: { 'POST /api/kids/leave': inside } }); await press('For grown-ups'); await button('OK'); await userEvent.keyboard('246810{Enter}'); await waitFor(() => expect(s.sent('POST', '/api/kids/leave').map(c => c.body)).toEqual([{ pin: '246810' }])) })
  it('a wrong one, and too many', async () => {
    let left = 1; await openKids(hill({ language: 'nl' }), { answers: { 'POST /api/kids/leave': () => left ? refuse(403, { error: 'Wrong PIN.', left: left-- }) : refuse(429, { error: 'Too many wrong tries.', wait: 30 }) } }); await press('Finn', 'Voor grote mensen'); await button('OK'); await userEvent.keyboard('1111{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Dat klopt niet. Nog 1 keer proberen.'); await userEvent.keyboard('1111{Enter}'); await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Te vaak fout. Over 30 seconden kan het weer.')); expect(await button('1')).toBeDisabled()
  })
  it('without a PIN: the password of who signed in here', async () => {
    const s = await openKids(hill({ leave: { pin: false, people: [{ id: 1, name: 'Robin' }, { id: 2, name: 'Noor' }] } }), { answers: { 'POST /api/kids/leave': () => ({ ok: true, at: 'who' }), 'GET /api/door': () => ({ on: true, at: 'who', shared: true, people: [], admin: '' }) } }); await toLeave()
    await userEvent.click(await screen.findByRole('radio', { name: 'Noor' })); await userEvent.type(screen.getByLabelText('Password'), 'a long password{Enter}'); await waitFor(() => expect(s.sent('POST', '/api/kids/leave').map(c => c.body)).toEqual([{ person: 2, password: 'a long password' }]))
    await waitFor(() => expect(s.page.reload).toHaveBeenCalledTimes(1)); expect(JSON.parse(localStorage.getItem('untube_door')!)).toBe('who')
  })
  it('who is watching comes on a new page, which has the look of the device', async () => {
    const s = await openKids(hill(), { answers: { 'POST /api/kids/leave': () => ({ ok: true, at: 'who' }) } }); await toLeave(); await button('OK'); await userEvent.keyboard('2468{Enter}')
    await waitFor(() => expect(s.page.reload).toHaveBeenCalledTimes(1)); expect(JSON.parse(localStorage.getItem('untube_door')!)).toBe('who')
  })
  it('without storage it comes at once, and not again and again', async () => {
    const s = await openKids(hill(), { answers: { 'POST /api/kids/leave': () => ({ ok: true, at: 'who' }), 'GET /api/door': () => ({ on: true, at: 'who', shared: true, people: [{ id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 4 }], admin: 'Robin' }) } }); await toLeave(); await button('OK')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') }); try { await userEvent.keyboard('2468{Enter}'); await screen.findByRole('heading', { name: 'Who’s watching?' }); expect(s.page.reload).not.toHaveBeenCalled() } finally { vi.restoreAllMocks() }
  })
  it('the password instead of the PIN', async () => { await openKids(); await toLeave(); await press('Password instead'); expect(await screen.findByLabelText('Password')).toHaveAttribute('type', 'password'); expect(screen.queryByRole('radio')).toBeNull(); await press('Back'); await button('OK') })
  it('nobody here has a password: only the PIN', async () => { await openKids(hill({ leave: { pin: true, people: [] } })); await toLeave(); await button('OK'); expect(screen.queryByRole('button', { name: 'Password instead' })).toBeNull() })
  it('back to the videos', async () => { await openKids(); await toLeave(); await press('Back', 'Back to all videos'); await button('Watch The night train') })
  it('nobody touched it: the question is gone again', async () => { clock(); await openKids(); await press('Finn'); await press('For grown-ups'); await button('OK'); await later(61_000); await button('Watch The night train') })
})
