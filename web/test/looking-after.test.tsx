/** Who may look after children, and what an admin does with a Kids profile. */
import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { dialog, FINN, ROBIN, toast } from './finn'
import { refuse, video, type Answer } from './library'
import { openApp } from './open'
import { answer, ANSWERS } from './settingsServer'

const GB = 1024 ** 3, LOU = { ...FINN, id: 5, name: 'Lou', shape: 'c6', tint: 2 }
const NOOR = { ...ROBIN, id: 2, name: 'Noor', role: 'member', may_look: false, others: [] as object[], children: [] as object[] }
const person = (who: { id: number; role: string }, more: object = {}) => ({ id: who.id, name: (who as { name?: string }).name, role: who.role, shape: '', tint: 0, photo: 0, space: { used: GB, most: 20 }, only: 0, quality: '', asks: false, last_here: '', devices: 1, pin: false, first: who.id === 1, may_look: who.role === 'admin', cared: [], ...more })
const ALL = [person(ROBIN), person(NOOR, { may_look: true }), person(FINN, { cared: ['Noor', 'Robin'] }), person(LOU, { cared: ['Noor'] })]
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

const row = (title: string) => within(screen.getByText(title, { selector: '.opt strong' }).closest<HTMLElement>('.opt')!), titles = () => [...document.querySelectorAll('.person .opt strong')].map(e => e.textContent)
/** The page of one person, for Robin. The server keeps what it is told. */
async function one(id: number, answers: Record<string, Answer> = {}, rows: ReturnType<typeof person>[] = ALL, who: object = ROBIN) {
  localStorage.setItem('untube_me', JSON.stringify(who)); let now = rows
  const change = (of: number, patch: object) => { now = now.map(p => p.id === of ? { ...p, ...patch } : p); return now.find(p => p.id === of)! }
  const s = await openApp([video('x')], `#admin/people?at=${id}`, { answers: {
    ...ANSWERS, 'GET /api/me': () => who, 'GET /api/admin/people': () => now, [`PUT /api/admin/people/${id}`]: c => change(id, c.body as object), [`POST /api/admin/people/${id}/look-after`]: () => { change(id, { cared: ['Noor', 'Robin'] }); return { ok: true } },
    [`POST /api/admin/people/${id}/member`]: () => { change(id, { role: 'member', cared: [], asks: true }); return { ok: true, person: id, name: 'Finn', password: 'kettle-harbour-52-moss' } }, ...answers } })
  await screen.findByRole('heading', { level: 2, name: rows.find(p => p.id === id)!.name! }); return s
}

describe('who may look after children', () => {
  const SWITCH = 'May look after children', flip = async () => userEvent.click(row(SWITCH).getByRole('switch'))
  it('an admin gives it to a member, without a question', async () => {
    const s = await one(2, {}, [person(ROBIN), person(NOOR)]); expect(titles()).toEqual(['Role', 'Most space', 'Highest quality', 'New channels', SWITCH, 'Password', 'Devices', 'Remove Noor']); row(SWITCH).getByText('Adds Kids profiles, and answers their questions.')
    expect(row(SWITCH).getByRole('switch')).not.toBeChecked(); await flip(); await waitFor(() => expect(s.sent('PUT', '/api/admin/people/2').map(c => c.body)).toEqual([{ may_look: true }])); expect(row(SWITCH).getByRole('switch')).toBeChecked()
  })
  it('taking it away says whom it is about, and who looks after them then', async () => {
    const s = await one(2); await flip(); const d = await dialog('Noor no longer looks after children?'); d.getByText('Noor no longer gets to the pages of Finn and Lou. Nobody else looks after Lou, so you will.'); await answer('Cancel'); expect(s.sent('PUT', '/api/admin/people/2')).toEqual([]); expect(row(SWITCH).getByRole('switch')).toBeChecked()
    await flip(); await answer('Take away'); await waitFor(() => expect(s.sent('PUT', '/api/admin/people/2').map(c => c.body)).toEqual([{ may_look: false }])); expect(row(SWITCH).getByRole('switch')).not.toBeChecked()
  })
  it('one child whom somebody else looks after too', async () => { await one(2, {}, ALL.slice(0, 3)); await flip(); (await dialog('Noor no longer looks after children?')).getByText('Noor no longer gets to the page of Finn.') })
  it('without children it is just off', async () => { const s = await one(2, {}, [person(ROBIN), person(NOOR, { may_look: true })]); await flip(); await waitFor(() => expect(s.sent('PUT', '/api/admin/people/2')).toHaveLength(1)); expect(screen.queryByRole('dialog')).toBeNull() })
  it('Cinema is let open the same way, where there are films', async () => {
    const s = await one(2, {}, [person(ROBIN), person(NOOR)], { ...ROBIN, films: true, shelves: [] }); expect(titles()).toContain('Cinema'); row('Cinema').getByText('May watch the films and series of this server.')
    expect(row('Cinema').getByRole('switch')).not.toBeChecked(); await userEvent.click(row('Cinema').getByRole('switch')); await waitFor(() => expect(s.sent('PUT', '/api/admin/people/2').map(c => c.body)).toEqual([{ cinema: true }])); expect(row('Cinema').getByRole('switch')).toBeChecked()
  })
  it('an admin always may, so there is nothing to choose', async () => { await one(1); expect(titles()).not.toContain(SWITCH) })
})

describe('a Kids profile, for an admin', () => {
  it('of somebody else: one can look after it too', async () => {
    const s = await one(5); row('Kids profile').getByText('Looked after by Noor'); expect(row('Kids profile').queryByRole('link')).toBeNull(); await userEvent.click(row('Kids profile').getByRole('button', { name: 'Look after' }))
    await toast('You look after Lou too'); expect(s.sent('POST', '/api/admin/people/5/look-after')).toHaveLength(1); await waitFor(() => expect(row('Kids profile').getByRole('link', { name: 'Open' })).toHaveAttribute('href', '#child/5')); row('Kids profile').getByText('Looked after by you and Noor')
  })
  it('it does not work: says so', async () => { await one(5, { 'POST /api/admin/people/5/look-after': () => refuse(404, { error: 'This is no Kids profile.' }) }); await userEvent.click(row('Kids profile').getByRole('button', { name: 'Look after' })); await toast('Not changed: This is no Kids profile.') })
  it('becomes a member after a question, and its password shows once', async () => {
    const s = await one(4); expect(titles()).toEqual(['Kids profile', 'Most space', 'Highest quality', 'Old enough', 'Remove Finn']); await userEvent.click(row('Old enough').getByRole('button', { name: 'Make a member' }))
    const d = await dialog('Make Finn a member?'); d.getByText('Finn keeps all videos, favourites and channels, gets a password, and sees everything that waited for you. There is no watching time any more. A member cannot become a Kids profile again.'); await answer('Cancel'); expect(s.sent('POST', '/api/admin/people/4/member')).toEqual([])
    await userEvent.click(row('Old enough').getByRole('button')); await answer('Make a member'); const once = await dialog('Finn can sign in now'); once.getByText('kettle-harbour-52-moss'); await userEvent.click(once.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(titles()).toContain('May look after children')); expect(titles()).not.toContain('Old enough'); expect(row('New channels').getByRole('radio', { name: 'Ask' })).toBeChecked()
  })
})

describe('under Settings, You', () => {
  const you = async (me: object, answers: Record<string, Answer> = {}) => { localStorage.setItem('untube_me', JSON.stringify(me)); const s = await openApp([video('x')], '#settings/you', { answers: { ...ANSWERS, 'GET /api/me': () => me, 'GET /api/me/devices': () => [], 'GET /api/me/space': () => ({ used: 0, most: 0, full: false, videos: [] }), ...answers } }); await screen.findByRole('heading', { name: 'Signing in' }); return s }
  const region = () => within(screen.getByRole('region', { name: 'Kids profiles' }))
  it('the children one looks after, each with its page', async () => { await you({ ...NOOR, may_look: true, children: [FINN, LOU], others: [FINN, LOU] }); expect(region().getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([['Finn', '#child/4'], ['Lou', '#child/5']]) })
  it('somebody who may adds one, and comes to its page', async () => {
    const s = await you({ ...NOOR, may_look: true }, { 'POST /api/children': () => ({ person: 7, name: 'Tess' }) }); region().getByText('None yet'); await userEvent.click(region().getByRole('button', { name: 'Add' })); const d = await dialog('Add a Kids profile')
    expect(d.queryByRole('radiogroup', { name: 'Role' })).toBeNull(); expect(d.queryByText('Most space')).toBeNull(); await userEvent.type(d.getByLabelText('Name'), 'Tess'); await userEvent.click(d.getByRole('radio', { name: 'Nederlands' })); await userEvent.click(d.getByRole('button', { name: 'Add Tess' }))
    await waitFor(() => expect(location.hash).toBe('#child/7')); expect(s.sent('POST', '/api/children').map(c => c.body)).toEqual([{ name: 'Tess', language: 'nl' }]); expect(s.sent('GET', '/api/admin/settings')).toEqual([])
  })
  it('a name that is there already: says so and stays', async () => { await you({ ...NOOR, may_look: true }, { 'POST /api/children': () => refuse(400, { error: 'There is somebody with this name already.' }) }); await userEvent.click(region().getByRole('button', { name: 'Add' })); const d = await dialog('Add a Kids profile'); await userEvent.type(d.getByLabelText('Name'), 'Finn{Enter}'); expect(await d.findByRole('alert')).toHaveTextContent('There is somebody with this name already.') })
  it('not for others, nor in the search', async () => {
    await you(NOOR); expect(screen.queryByRole('region', { name: 'Kids profiles' })).toBeNull(); const { search } = await import('../src/pages/settings/catalog'), found = (kids: boolean) => search('kids', { several: true, admin: false, kids }, []).map(h => h.title); expect([found(false), found(true)]).toEqual([[], ['Kids profiles']])
  })
})
