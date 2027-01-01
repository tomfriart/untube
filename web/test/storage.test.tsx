/** Admin, Storage: who uses how much, what several people have, and the bin. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { leaves } from '../src/lib/format'
import { refuse, video, type Answer } from './library'
import { openApp } from './open'
import { answer, ANSWERS, DEFAULTS, inRow, row } from './settingsServer'

const GB = 1024 ** 3, ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [] as object[] }
const part = (id: number, name: string, gb: number) => ({ id, name, role: 'member', shape: '', tint: 0, photo: 0, bytes: gb * GB })
const SEVERAL = [{ id: 'train', title: 'The night train', channel: 'Slow Rails', size: 1.4 * GB, people: 3 }, { id: 'kelp', title: 'A kelp forest', channel: 'Tidewatch', size: 640 * 1024 ** 2, people: 2 }]
const STORED = { free: 35 * GB, total: 70 * GB, days_until_full: 90, people: [part(1, 'Robin', 14), part(2, 'Noor', 12), part(3, 'Sam', 6)], bin: { bytes: 3 * GB, videos: 12 }, saved: 11 * GB, several: SEVERAL }
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
const tonight = () => { const d = new Date(); d.setHours(23, 59, 59, 0); return d.toISOString() }
const BIN = [{ id: 'moon', title: 'A walnut moon', channel: 'Low Orbit Weekly', size: 520 * 1024 ** 2, goes: tonight() }, { id: 'boat', title: 'The rowing boat', channel: 'Harbour Workshop', size: 910 * 1024 ** 2, goes: inDays(1) }]
const SERVER = { ...DEFAULTS, bin_days: 7, take_turns: true, space_new: 50, highest_quality: '' }

async function open(stored: object = STORED, more: Record<string, Answer> = {}, phone = false) {
  localStorage.setItem('untube_me', JSON.stringify(ROBIN)); let server: object = SERVER, inside = BIN
  const s = await openApp([video('x')], '#admin/storage', { phone, answers: {
    ...ANSWERS, 'GET /api/admin/settings': () => server, 'PUT /api/admin/settings': c => (server = { ...server, ...c.body as object }), 'GET /api/admin/storage': () => ({ ...stored, bin: { bytes: 3 * GB, videos: inside.length ? 10 + inside.length : 0 } }),
    'GET /api/admin/bin': () => inside, 'POST /api/admin/bin/boat': () => { inside = inside.filter(v => v.id !== 'boat'); return { ok: true } }, 'DELETE /api/admin/bin/moon': () => { inside = inside.filter(v => v.id !== 'moon'); return { ok: true, deleted: 1, left: 1 } },
    'DELETE /api/admin/bin': () => { inside = []; return { ok: true, deleted: 2, left: 0 } }, ...more,
  } })
  await screen.findByRole('heading', { name: 'The bin' }); await waitFor(() => { if (document.querySelector('.wait')) throw new Error('still loading') })
  return s
}
const toast = (text: string | RegExp) => screen.findByText(text, { selector: '.toast span' }), panel = () => inRow('storage')
const look = async () => { await userEvent.click(inRow('the_bin').getByRole('button', { name: 'Look inside' })); const d = within(await screen.findByRole('dialog', { name: 'In the bin' })); await waitFor(() => expect(document.querySelector('dialog .wait')).toBeNull()); return d }
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

describe('who uses how much', () => {
  it('reads the bin aloud in Dutch too', async () => { await open(); const { speak } = await import('../src/lib/words'), { default: DUTCH } = await import('../src/words/nl'); await act(async () => { speak('nl', DUTCH); location.hash = '#feed' }); await waitFor(() => expect(screen.queryByRole('img', { name: /Robin 14 GB/ })).toBeNull()); await act(async () => { location.hash = '#admin/storage' }); await waitFor(() => expect(screen.getByRole('img', { name: /Robin 14 GB/ })).toHaveAccessibleName('Robin 14 GB, Noor 12 GB, Sam 6 GB, prullenbak 3 GB')) })
  it('a part for each and the bin, with names and sizes in words', async () => {
    await open(); panel().getByRole('heading', { name: '35 GB of videos' }); const bar = panel().getByRole('img'); expect(bar).toHaveAccessibleName('Robin 14 GB, Noor 12 GB, Sam 6 GB, bin 3 GB')
    const parts = [...bar.children] as HTMLElement[]; expect(parts.map(p => [p.textContent, p.style.flexGrow])).toEqual([['R', '0.4'], ['N', '0.342857'], ['S', '0.171429'], ['', '0.0857143']]); expect(new Set(parts.map(p => p.dataset.part)).size).toBe(4)
    expect(panel().getAllByRole('listitem').map(li => li.textContent)).toEqual(['Robin14 GB', 'Noor12 GB', 'Sam6 GB', 'Bin3 GB']); panel().getByText('11 GB saved'); panel().getByText(/^35 GB free of 70 GB\. At this pace it is full in about 90 days\.$/)
  })
  it('who has nothing stands in the words, not in the bar; and nothing saved is not said', async () => {
    await open({ ...STORED, people: [part(1, 'Robin', 4), part(2, 'Noor', 0)], saved: 0, several: [], days_until_full: 9000 }); expect(panel().getByRole('img')).toHaveAccessibleName('Robin 4 GB, Noor 0 GB, bin 3 GB'); expect(panel().getByRole('img').children).toHaveLength(2)
    expect(panel().queryByText(/saved/)).toBeNull(); panel().getByText('35 GB free of 70 GB.')
  })
  it('an empty library', async () => { await open({ ...STORED, people: [part(1, 'Robin', 0)], saved: 0, several: [], days_until_full: null }, { 'GET /api/admin/bin': () => [], 'GET /api/admin/storage': () => ({ ...STORED, people: [part(1, 'Robin', 0)], bin: { bytes: 0, videos: 0 }, saved: 0, several: [], days_until_full: null }) }); panel().getByRole('heading', { name: 'No videos yet' }); expect(panel().queryByRole('img')).toBeNull(); expect(inRow('the_bin').getByRole('button')).toBeDisabled(); inRow('the_bin').getByText('Empty') })
  it('leads here from an address of before', async () => { await open(); location.hash = '#settings/downloads?at=storage'; await waitFor(() => expect(location.hash).toBe('#admin/storage?at=storage')); await waitFor(() => expect(row('storage')).toHaveFocus()) })
})

describe('what several people have', () => {
  it('on a computer a table, without names', async () => {
    await open(); const table = screen.getByRole('table', { name: 'Videos that several people have' }); expect([...table.querySelectorAll('tr')].map(tr => [...tr.children].map(c => c.textContent))).toEqual([['Video', 'Who has it', 'Size'], ['The night trainSlow Rails', '3 people', '1.4 GB'], ['A kelp forestTidewatch', '2 people', '640 MB']])
    expect(table.querySelector('img')).toHaveAttribute('src', '/api/admin/videos/train/thumb?w=360'); inRow('several_have').getByText('Names stay private')
  })
  it('on a phone rows', async () => { await open(STORED, {}, true); expect(screen.queryByRole('table')).toBeNull(); expect([...row('several_have').querySelectorAll('.opt-text')].map(e => [...e.children].map(c => c.textContent))).toEqual([['The night train', 'Slow Rails, 3 people, 1.4 GB'], ['A kelp forest', 'Tidewatch, 2 people, 640 MB']]) })
  it.each([true, false])('five at first, and the rest when asked (phone: %s)', async phone => {
    const many = Array.from({ length: 7 }, (_, i) => ({ ...SEVERAL[0]!, id: `v${i}`, title: `Video ${i}` })); await open({ ...STORED, several: many }, {}, phone); const seen = () => inRow('several_have').getAllByText(/^Video \d$/).length; expect(seen()).toBe(5)
    await userEvent.click(inRow('several_have').getByRole('button', { name: 'Show all 7' })); expect(seen()).toBe(7); expect(inRow('several_have').queryByRole('button')).toBeNull()
  })
  it('nothing about it with two people', async () => { await open({ ...STORED, several: [] }); expect(document.querySelector('[data-at=several_have]')).toBeNull() })
})

describe('where converting happens', () => {
  const status = (pieces: object) => ({ total_gb: 1000, used_gb: 400, free_gb: 600, used_pct: 40, media_gb: 350, min_free_gb: 5, days_until_full: 90, puid: 99, pgid: 100, pieces }), here = () => inRow('pieces_folder'), field = () => here().getByRole<HTMLInputElement>('textbox', { name: 'Folder for converting' })
  it('says which folder it is now, and how much is free there', async () => { await open(); expect(field().value).toBe(''); expect(field()).toHaveAttribute('placeholder', '/app/data'); await waitFor(() => here().getByText(/600 GB free/)) })
  it('another folder: saved, and looked at again', async () => {
    let now = '/app/data'; const s = await open(STORED, { 'GET /api/storage/status': () => status({ folder: now, chosen: now, error: '', free: 900 * GB }) })
    await userEvent.type(field(), '/transcode{Enter}'); now = '/transcode'; await waitFor(() => expect(s.sent('PUT', '/api/admin/settings').map(c => c.body)).toEqual([{ pieces_folder: '/transcode' }])); await waitFor(() => here().getByText(/900 GB free/))
  })
  it('one that can not be is not kept, and one reads why', async () => {
    await open(STORED, { 'PUT /api/admin/settings': () => refuse(400, { error: 'There is no folder /nope in the container of UnTube.' }) }); await userEvent.type(field(), '/nope{Enter}'); await toast(/Not saved: There is no folder \/nope/); await waitFor(() => expect(field().value).toBe(''))
  })
  it('one that stopped working says so, and what is used meanwhile', async () => {
    await open(STORED, { 'GET /api/storage/status': () => status({ folder: '/app/data', chosen: '/transcode', error: 'There is no folder /transcode in the container of UnTube.', free: 600 * GB }) })
    const bad = await here().findByText(/There is no folder \/transcode/); expect(bad).toHaveClass('bad'); expect(bad).toHaveTextContent('Until then /app/data is used.')
  })
})

describe('cleaning up', () => {
  it('its rows, saved for the server', async () => {
    const s = await open(); expect([...row('bin_rules').querySelectorAll('[data-at]')].map(e => e.getAttribute('data-at'))).toEqual(['the_bin', 'bin_days']); inRow('the_bin').getByText('12 videos nobody has any more'); expect([...row('room').querySelectorAll('[data-at]')].map(e => e.getAttribute('data-at'))).toEqual(['min_free_gb', 'space_new'])
    expect(['room', 'bin_rules'].map(n => within(row(n)).getByRole('heading').textContent)).toEqual(['Space', 'The bin'])
    await userEvent.click(inRow('bin_days').getByRole('button', { name: 'Empty after: less' })); await userEvent.click(inRow('space_new').getByRole('button', { name: 'For a new person: less' })); await waitFor(() => expect(s.sent('PUT', '/api/admin/settings').map(c => c.body)).toEqual([{ bin_days: 6 }, { space_new: 45 }]))
  })
  it('looks inside: titles, sizes and when each goes', async () => {
    await open(); const d = await look(); expect(d.getAllByRole('listitem').map(li => [...li.querySelectorAll('.what > *')].map(e => e.textContent))).toEqual([['A walnut moon', 'Low Orbit Weekly, 520 MB, goes today'], ['The rowing boat', 'Harbour Workshop, 910 MB, goes tomorrow']])
  })
  it('takes one out, into one\'s own videos', async () => {
    const s = await open(), d = await look(), n = s.sent('GET', '/api/admin/storage').length; await userEvent.click(d.getByRole('button', { name: 'Take The rowing boat' })); await toast('In your videos now'); await waitFor(() => expect(d.queryByText('The rowing boat')).toBeNull()); await waitFor(() => expect(s.sent('GET', '/api/admin/storage').length).toBe(n + 1)); expect(s.sent('POST', '/api/admin/bin/boat')).toHaveLength(1)
  })
  it('deletes one now, after a question', async () => {
    const s = await open(), d = await look(); await userEvent.click(d.getByRole('button', { name: 'Delete A walnut moon now' })); within(await screen.findByRole('dialog', { name: 'Delete it now?' })).getByText(/A walnut moon/); await answerLast('Cancel'); expect(s.sent('DELETE', '/api/admin/bin/moon')).toEqual([])
    await userEvent.click(d.getByRole('button', { name: 'Delete A walnut moon now' })); await answerLast('Delete now'); await toast('Deleted'); await waitFor(() => expect(d.queryByText('A walnut moon')).toBeNull())
  })
  it('empties it, after a question', async () => {
    const s = await open(), d = await look(); await userEvent.click(d.getByRole('button', { name: 'Empty the bin' })); within(await screen.findByRole('dialog', { name: 'Empty the bin?' })).getByText(/2 videos/); await answerLast('Empty the bin'); await toast('The bin is empty'); await d.findByText('The bin is empty.'); expect(s.sent('DELETE', '/api/admin/bin')).toHaveLength(1); expect(d.queryByRole('button', { name: 'Empty the bin' })).toBeNull()
  })
  it('says when something stays because it is being watched', async () => { await open(STORED, { 'DELETE /api/admin/bin': () => ({ ok: true, deleted: 1, left: 1 }), 'DELETE /api/admin/bin/moon': () => ({ ok: true, deleted: 0, left: 2 }) }); const d = await look(); await userEvent.click(d.getByRole('button', { name: 'Delete A walnut moon now' })); await answerLast('Delete now'); await toast('Somebody is watching it. It goes later.'); await userEvent.click(d.getByRole('button', { name: 'Empty the bin' })); await answerLast('Empty the bin'); await toast('1 video deleted. 1 is being watched and goes later.') })
  it('one that is gone meanwhile: says so, and looks again', async () => { let there = BIN; await open(STORED, { 'GET /api/admin/bin': () => there, 'POST /api/admin/bin/boat': () => { there = [BIN[0]!]; return refuse(404, { error: 'This video is not in the bin any more.' }) } }); const d = await look(); await userEvent.click(d.getByRole('button', { name: 'Take The rowing boat' })); await toast('Not taken: This video is not in the bin any more.'); await waitFor(() => expect(d.queryByText('The rowing boat')).toBeNull()) })
})
const answerLast = async (button: string) => { const all = await screen.findAllByRole('dialog'); await userEvent.click(within(all.at(-1)!).getByRole('button', { name: button })) }

it('somebody new gets the space that is chosen here', async () => {
  localStorage.setItem('untube_me', JSON.stringify(ROBIN)); await openApp([video('x')], '#admin/people', { answers: { ...ANSWERS, 'GET /api/admin/settings': () => ({ ...SERVER, space_new: 25 }), 'GET /api/admin/people': () => [{ ...ROBIN, space: { used: 0, most: 0 }, quality: '', only: 0, last_here: '', devices: 1 }] } })
  await userEvent.click(await screen.findByRole('button', { name: 'Add a person' })); const d = within(await screen.findByRole('dialog')); await waitFor(() => expect(d.getByRole('spinbutton')).toHaveValue('25 GB')); await answer('Cancel')
})

describe('the day something goes', () => {
  const now = new Date(2026, 11, 24, 15)
  it.each([[new Date(2026, 11, 24, 23), 'today'], [new Date(2026, 11, 25, 1), 'tomorrow'], [new Date(2026, 11, 29, 1), 'on 29 December'], [new Date(2027, 0, 2), 'on 2 January 2027'], [new Date(2026, 11, 24, 14), 'within the hour'], [new Date(2026, 11, 20), 'within the hour']])('%s: %s', (d, says) => { expect(leaves(d.toISOString(), now)).toBe(says) })
  it('nothing for nonsense', () => { expect(leaves('', now)).toBe('') })
})
