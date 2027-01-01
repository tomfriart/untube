import { act, render, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { button, CHILD, dialog, FINN, openFinn, press, ROBIN } from './finn'
import { time } from './kids'
import { refuse, server, video, type Answer } from './library'
import { openApp } from './open'
import { answer, ANSWERS, DEFAULTS } from './settingsServer'
import { fakeDevice } from './setup'

const as = (who: object) => localStorage.setItem('untube_me', JSON.stringify(who))
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

/** The page of Finn, with what only these tests change. */
async function openChild({ child = {}, answers = {}, me = ROBIN as object }: { child?: object; answers?: Record<string, Answer>; me?: object } = {}) {
  const s = await openFinn({ child, me, answers: { 'POST /api/children/4/more': () => (s.now.child = { ...s.now.child, time: time(55, { watched: 1200 }) }), 'POST /api/children/4/reset': () => (s.now.child = { ...s.now.child, time: time(60, { watched: 0 }) }), 'POST /api/children/4/stop': () => (s.now.child = { ...s.now.child, time: time(0, { why: 'stopped' }) }),
    'PUT /api/children/4/pin': c => (s.now.child = { ...s.now.child, leave_digits: (c.body as { pin: string }).pin.length }), ...answers } })
  return Object.assign(s, { saves: () => s.sent('PUT', '/api/children/4').map(c => c.body) })
}

describe('the page of a child', () => {
  it('is in the menu of who looks after it, and of nobody else', async () => {
    as(ROBIN); await openApp([video('x')], '#feed', { phone: true, answers: { 'GET /api/children/4': () => CHILD } }); await press('Robin, your menu'); await userEvent.click(await screen.findByRole('menuitem', { name: 'Finn' })); await screen.findByRole('heading', { level: 1, name: 'Finn' }); expect(location.hash).toBe('#child/4')
  })
  it('its colour is that of its figure, wherever it stands', async () => {
    const { tintOf } = await import('../src/ui/Face'), { ofChild } = await import('../src/kids/looks'), like: Record<string, number> = { '#b394ff': 3, '#ff9d42': 0, '#35d6c7': 6, '#c4e84f': 4, '#ff8a6b': 2, '#5b9dff': 1, '#ff8ccb': 7, '#ffcb2e': 5 }
    for (let tint = 0; tint < 8; tint++) expect(tintOf({ ...FINN, tint, role: 'child' }), String(tint)).toBe(like[ofChild({ id: 4, shape: '', tint }).colour])
  })
  it('a member without children sees nothing new', async () => { as({ ...ROBIN, role: 'member', children: undefined }); await openApp([video('x')], '#feed', { phone: true }); await press('Robin, your menu'); expect((await screen.findAllByRole('menuitem')).map(i => i.textContent)).toEqual(['My account', 'Switch person', 'Sign out']) })
  it('says how much time is left', async () => { await openChild(); await screen.findByText('40 minutes'); expect(screen.getByText('left today, 20 of 60 watched')).toBeInTheDocument(); expect(document.title).toContain('Finn') })
  it('gives more time, and stops for today', async () => {
    const s = await openChild(); await press('15 minutes more'); await screen.findByText('55 minutes'); screen.getByText('left today, 20 of 75 watched'); expect(s.sent('POST', '/api/children/4/more').map(c => c.body)).toEqual([{ minutes: 15 }])
    await press('Reset today’s time'); await screen.findByText('60 minutes'); screen.getByText('left today, 0 of 60 watched'); expect(s.sent('POST', '/api/children/4/reset')).toHaveLength(1); expect(screen.queryByRole('button', { name: 'Reset today’s time' })).toBeNull()
    await press('Stop for today'); await screen.findByText('Stopped for today'); expect(s.sent('POST', '/api/children/4/stop')).toHaveLength(1); expect(screen.queryByRole('button', { name: 'Stop for today' })).toBeNull(); await button('15 minutes more'); await button('Reset today’s time')
  })
  it.each([['minutes', 'No time left today'], ['hours', 'The day is over'], ['early', 'The day has not begun']])('no time: %s', async (why, words) => { await openChild({ child: { ...CHILD, time: time(0, { why }) } }); await screen.findByText(words) })
  it('the minutes, a quarter of an hour at a time', async () => {
    const s = await openChild(); await press('School days: more', 'Weekends: less'); await waitFor(() => expect(s.saves()).toEqual([{ school: 75 }, { weekend: 75 }])); expect(screen.getByRole('spinbutton', { name: 'School days' })).toHaveValue('75 minutes')
  })
  it('the hours, or none', async () => {
    const s = await openChild(); await button('From: 07:00'); await button('To: 19:00'); await userEvent.click(screen.getByRole('switch', { name: 'Only between' })); await waitFor(() => expect(s.saves()).toEqual([{ opens: '', closes: '' }])); await waitFor(() => expect(screen.queryByRole('button', { name: /^From/ })).toBeNull())
    await userEvent.click(screen.getByRole('switch', { name: 'Only between' })); await waitFor(() => expect(s.saves().at(-1)).toEqual({ opens: '07:00', closes: '19:00' }))
  })
  it('the hours stand under the switch, which stays where every switch is', async () => {
    await openChild(); await button('From: 07:00'); const row = screen.getByRole('switch', { name: 'Only between' }).parentElement!; expect(row).toHaveClass('opt'); expect([...row.children].map(e => e.className.split(' ')[0])).toEqual(['opt-text', expect.anything(), 'from-to'])
  })
  it('the last video, reading aloud and the language', async () => {
    const s = await openChild(); await userEvent.click(await screen.findByRole('switch', { name: 'Finish the last video' })); await userEvent.click(screen.getByRole('switch', { name: 'Read titles aloud' })); await userEvent.click(screen.getByRole('radio', { name: 'Nederlands' })); await waitFor(() => expect(s.saves()).toEqual([{ finish: false }, { aloud: false }, { language: 'nl' }]))
  })
  it('refused: says why and shows what it was', async () => { await openChild({ answers: { 'PUT /api/children/4': () => new Error('Choose a number of minutes, at most a day.') } }); await press('School days: more'); await screen.findByText(/Not saved: Choose a number/); expect(screen.getByRole('spinbutton', { name: 'School days' })).toHaveValue('60 minutes') })
  it('the PIN to leave: typed twice, and taken away', async () => {
    const s = await openChild(); await press('Set a PIN'); await dialog('PIN to leave'); await userEvent.keyboard('2468{Enter}2468'); await waitFor(() => expect(s.sent('PUT', '/api/children/4/pin').map(c => c.body)).toEqual([{ pin: '2468' }])); await button('Change'); expect(screen.queryByRole('dialog')).toBeNull(); await press('Take away'); await waitFor(() => expect(s.sent('PUT', '/api/children/4/pin').at(-1)!.body).toEqual({ pin: '' })); await button('Set a PIN')
  })
  it('opens UnTube for the child here, in no theme', async () => {
    const s = await openChild({ answers: { 'POST /api/door/open': () => ({ ok: true, person: 4, look: { theme: 'light', accent: 'teal' } }) } }); await press('Open as Finn'); await waitFor(() => expect(s.page.reload).toHaveBeenCalledTimes(1)); expect(s.sent('POST', '/api/door/open').map(c => c.body)).toEqual([{ person: 4 }])
    expect(JSON.parse(localStorage.getItem('untube_me')!)).toMatchObject({ id: 4, name: 'Finn', role: 'child' }); expect(localStorage.getItem('untube_theme') ?? '').not.toContain('teal')
  })
  it('of somebody else: not there', async () => { await openChild({ answers: { 'GET /api/children/4': () => refuse(404, { error: 'Not found' }) }, me: { ...ROBIN, children: [] } }); await screen.findByText('You do not look after this child') })
})

describe('adding a child', () => {
  const row = (who: object, more: object = {}) => ({ ...who, space: { used: 0, most: 50 }, only: 0, quality: '', asks: false, last_here: '', devices: 0, pin: false, first: false, cared: [], ...more })
  const people = async (answers: Record<string, Answer> = {}, hash = '#admin/people') => { as(ROBIN); return openApp([video('x')], hash, { phone: true, answers: { ...ANSWERS, 'GET /api/admin/settings': () => ({ ...DEFAULTS, space_new: 50 }), 'GET /api/admin/people': () => [row(ROBIN, { first: true }), row(FINN, { cared: ['Robin'] })], 'GET /api/children/7': () => ({ ...CHILD, id: 7, name: 'Lou' }), ...answers } }) }
  it('asks for a language and gives no password', async () => {
    const s = await people({ 'POST /api/admin/people': () => ({ ok: true, person: 7, name: 'Lou' }) }); await press('Add'); const d = await dialog('Add a person'); await userEvent.type(d.getByLabelText('Name'), 'Lou'); await userEvent.click(d.getByRole('radio', { name: 'Kids' })); expect(d.queryByText('Channels the server does not have yet')).toBeNull()
    d.getByText('You look after a Kids profile yourself. It has no password.'); await userEvent.click(d.getByRole('radio', { name: 'Nederlands' })); await userEvent.click(d.getByRole('button', { name: 'Add Lou' })); await screen.findByRole('heading', { level: 1, name: 'Lou' })
    expect(s.sent('POST', '/api/admin/people').map(c => c.body)).toEqual([{ name: 'Lou', role: 'child', language: 'nl', space_gb: 50 }]); expect(location.hash).toBe('#child/7'); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('what an admin can do with one', async () => {
    const s = await people({ 'DELETE /api/admin/people/4': () => ({ ok: true }) }, '#admin/people?at=4'); await screen.findByText('Looked after by you'); for (const no of ['Password', 'PIN', 'Devices', 'New channels']) expect(screen.queryByText(no), no).toBeNull(); expect(screen.queryByRole('radiogroup', { name: 'Role' })).toBeNull(); expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute('href', '#child/4')
    await press('Remove'); await answer('Remove'); await waitFor(() => expect(s.sent('DELETE', '/api/admin/people/4')).toHaveLength(1))
  })
  it.each([[['Robin'], 'Jij zorgt ervoor'], [['Noor', 'Robin'], 'Jij en Noor zorgen ervoor'], [['Noor'], 'Noor zorgt ervoor']])('by whom, in Dutch: %o', async (cared, says) => {
    as(ROBIN); await people({ 'GET /api/admin/people': () => [row(ROBIN), row(FINN, { cared })] }, '#feed'); const { speak } = await import('../src/lib/words'), { default: DUTCH } = await import('../src/words/nl')
    act(() => { speak('nl', DUTCH); location.hash = '#admin/people?at=4' }); await screen.findByText(says)
  })
  it('one that others look after', async () => { as(ROBIN); await people({ 'GET /api/admin/people': () => [row(ROBIN), row({ ...FINN, id: 9, name: 'Lou' }, { cared: ['Noor', 'Sam'] })] }, '#admin/people?at=9'); await screen.findByText('Looked after by Noor and Sam'); expect(screen.queryByRole('link', { name: 'Open' })).toBeNull() })
})

describe('who is watching, with a child', () => {
  const PEOPLE = [{ ...ROBIN, pin: 4 }, { ...FINN, pin: 0 }]
  async function knock(open: Answer) {
    vi.resetModules(); fakeDevice(true, true); history.replaceState(null, '', '#feed'); const s = server([], { 'GET /api/door': () => ({ on: true, at: 'who', shared: true, people: PEOPLE, admin: '' }), 'POST /api/door/open': open })
    const who = await import('../src/data/me'), { page } = await import('../src/data/update'), { App } = await import('../src/app'); page.reload = vi.fn(); who.knock('who'); render(<App />); await button('Finn'); return Object.assign(s, { page })
  }
  it('a tap opens it, without a PIN and in no theme', async () => {
    localStorage.setItem('untube_theme', JSON.stringify({ theme: 'dark', accent: 'blue', hex: '', vars: null })); const s = await knock(() => ({ ok: true, person: 4, look: { accent: 'teal' } })); expect((await button('Finn')).querySelector('.fig')).not.toBeNull(); expect((await button('Robin')).querySelector('.fig')).toBeNull()
    await press('Finn'); await waitFor(() => expect(s.page.reload).toHaveBeenCalledTimes(1)); expect(s.sent('POST', '/api/door/open').map(c => c.body)).toEqual([{ person: 4 }]); expect([JSON.parse(localStorage.getItem('untube_theme')!).accent, JSON.parse(localStorage.getItem('untube_me')!).name]).toEqual(['blue', 'Finn'])
  })
  it('it does not open: the page stays and looks again', async () => { const s = await knock(() => refuse(404, { error: 'x' })); await press('Finn'); await waitFor(() => expect(s.sent('GET', '/api/door')).toHaveLength(2)); expect(s.page.reload).not.toHaveBeenCalled() })
})
