/** "Only what I pick": the page with everything a channel has on YouTube, for a child. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { choose } from './choose'
import { CHILD, dialog, openFinn, press, ROBIN, toast } from './finn'
import type { Answer } from './library'

const ONLY = { id: 'UCc', name: 'Low Orbit', thumbnail: '', how: 'only', videos: 2, keep_last_n: 0, max_storage_gb: 0 }, AT = '/api/children/4/channels/UCc'
const tube = (id: string, title: string, status: string, more: object = {}) => ({ id, title, thumbnail: '', duration: 600, status, file: '', ...more })
const TUBE = [tube('a', 'Moon', 'downloaded', { file: 'Low Orbit/Moon [a].mp4' }), tube('b', 'Mars', 'available'), tube('c', 'Dust', 'downloading'), tube('d', 'Rings', 'single'), tube('e', 'Tides', 'available', { file: 'Low Orbit/Tides [e].mp4' })]
const HAS = [{ id: 'a', title: 'Moon', duration: 600, thumbnail: '', adult: false, there: true, waits: false, file: 'Low Orbit/Moon [a].mp4' }, { id: 'z', title: 'An old one', duration: 60, thumbnail: '', adult: false, there: true, waits: false, file: 'Low Orbit/old [z].mp4' }, { id: 'e', title: 'Tides', duration: 600, thumbnail: '', adult: false, there: false, waits: false, file: 'Low Orbit/Tides [e].mp4' }]
const open = async (answers: Record<string, Answer> = {}, me: object = ROBIN, hash = '#child/4/channel/UCc') => {
  const has = { now: HAS }, s = await openFinn({ hash, me, child: { channels: [...CHILD.channels.filter(c => c.id !== 'UCc'), ONLY] }, answers: { [`GET ${AT}/videos`]: () => has.now, [`POST ${AT}/picked`]: () => ({ given: 1, coming: 1, too_long: 0 }), ...answers, [`GET ${AT}/browse`]: c => c.query.shorts ? answers.shorts?.(c) ?? [] : (answers[`GET ${AT}/browse`] ?? (() => TUBE))(c) } })
  return Object.assign(s, { has })
}
const tube_ = () => screen.findByRole('list', { name: 'Videos on YouTube' }), rows = async () => [...(await tube_()).querySelectorAll('li')].map(l => [l.querySelector('.t2')!.textContent, l.querySelector('.browse-tag')?.textContent ?? '', !!l.querySelector('input')])
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

describe('choosing that way', () => {
  it('for a channel that was not shown: the page to pick from opens', async () => {
    const s = await openFinn({ answers: { 'GET /api/children/4/channels/UCb/browse': () => TUBE } }); await choose(await screen.findByRole('combobox', { name: 'Tidewatch' }), 'Only what I pick'); await waitFor(() => expect(s.sent('PUT', '/api/children/4/channels/UCb').map(c => c.body)).toEqual([{ how: 'only' }]))
    await waitFor(() => expect(location.hash).toBe('#child/4/channel/UCb'))
  })
  it('what it had stays, and one stays on the page', async () => { const s = await openFinn(); await choose(await screen.findByRole('combobox', { name: 'Slow Rails' }), 'Only what I pick'); await waitFor(() => expect(s.sent('PUT', '/api/children/4/channels/UCa').map(c => c.body)).toEqual([{ how: 'only' }])); expect(location.hash).toBe('#child/4') })
  it('the options lead to that page', async () => { await open({}, ROBIN, '#child/4'); await press('Options for Low Orbit'); expect((await dialog('Low Orbit')).getByRole('link', { name: 'Choose videos' })).toHaveAttribute('href', '#child/4/channel/UCc') })
})

describe('everything the channel has', () => {
  it('says what the child has, and what is on its way', async () => {
    await open(); await screen.findByRole('heading', { level: 1, name: 'Low Orbit' }); expect(await rows()).toEqual([['Moon', 'Finn has it', false], ['Mars', '', true], ['Dust', 'On its way', false], ['Rings', 'A single video', true], ['Tides', '', true]]); expect(screen.queryByRole('button', { name: 'Select all' })).toBeNull()
  })
  it('says how many of them the child has, when it has any', async () => {
    await open(); await screen.findByText('Tick what Finn may have. 1 of these Finn has already.')
  })
  it('and does not count when it has none', async () => { await open({ [`GET ${AT}/browse`]: () => [{ id: 'y', title: 'Dust storms', duration: 600, thumbnail: '', status: 'available' }] }); await screen.findByText('Tick what Finn may have.') })
  it('gives what is ticked', async () => {
    const s = await open(); await tube_(); await userEvent.click(screen.getByRole('checkbox', { name: /Mars/ })); await userEvent.click(screen.getByRole('checkbox', { name: /Tides/ })); await press('Give Finn 2 videos')
    await waitFor(() => expect(s.sent('POST', `${AT}/picked`).map(c => c.body)).toEqual([{ videos: [{ id: 'b', title: 'Mars', duration: 600 }, { id: 'e', title: 'Tides', duration: 600 }] }])); await toast('Finn has 1 video more, and 1 video is on its way'); await waitFor(() => expect(screen.queryByRole('button', { name: /^Give Finn/ })).toBeNull())
  })
  it('a Short goes along as one, so that YouTube is not asked how long it is', async () => {
    const s = await open({ shorts: () => [tube('q', 'Moon dust', 'available', { duration: null, short: true })] }); await userEvent.click(await screen.findByRole('checkbox', { name: /Moon dust/ })); await press('Give Finn 1 video'); await waitFor(() => expect(s.sent('POST', `${AT}/picked`).map(c => c.body)).toEqual([{ videos: [{ id: 'q', title: 'Moon dust', duration: null, short: true }] }]))
  })
  it.each([[{ given: 2, coming: 0, too_long: 0 }, 'Finn has 2 videos more'], [{ given: 0, coming: 3, too_long: 0 }, '3 videos are on their way'], [{ given: 0, coming: 1, too_long: 2 }, '1 video is on its way. 2 videos are longer than you allow'], [{ given: 0, coming: 0, too_long: 1 }, '1 video is longer than you allow']])('says what came of it: %j', async (answer, said) => {
    await open({ [`POST ${AT}/picked`]: () => answer }); await tube_(); await userEvent.click(screen.getByRole('checkbox', { name: /Mars/ })); await press('Give Finn 1 video'); await toast(said)
  })
  it('each can be watched first, also what is not here', async () => { await open(); const list = await tube_(); await userEvent.click(within(list).getByRole('button', { name: 'Watch Tides' })); expect((await dialog('Tides')).getByRole('button', { name: 'Close' })).toBeInTheDocument(); within(list).getByRole('button', { name: 'Watch Mars', hidden: true }) })
  it('takes one back', async () => {
    const s = await open({ 'DELETE /api/children/4/videos/a': () => { s.has.now = HAS.filter(v => v.id !== 'a'); return { ok: true } } }); await userEvent.click(within(await tube_()).getByRole('button', { name: 'Take back Moon' })); await userEvent.click((await dialog('Take it back?')).getByRole('button', { name: 'Take back' }))
    await waitFor(() => expect(s.sent('DELETE', '/api/children/4/videos/a')).toHaveLength(1)); await waitFor(async () => expect((await rows())[0]).toEqual(['Moon', '', true]))
  })
  it('what is given is there at once', async () => {
    const s = await open({ [`POST ${AT}/picked`]: () => { s.has.now = [...HAS, { ...HAS[0]!, id: 'b', title: 'Mars' }]; return { given: 1, coming: 0, too_long: 0 } } }), asked = () => [s.sent('GET', `${AT}/videos`).length, s.sent('GET', '/api/children/4').length]; await tube_(); const before = asked(); await userEvent.click(screen.getByRole('checkbox', { name: /Mars/ })); await press('Give Finn 1 video')
    await waitFor(async () => expect((await rows())[1]).toEqual(['Mars', 'Finn has it', false])); expect(asked()).toEqual(before.map(n => n + 1))
  })
  it('what is on its way says so, and does not go with what is ticked', async () => {
    const s = await open(), way = (...ids: string[]) => act(() => { s.lib.coming.value = ids.map(id => ({ child: 4, id, title: id, thumbnail: '', duration: 1, status: 'queued', progress: 0, why: '' })) as unknown as typeof s.lib.coming.value }); await tube_(); await userEvent.click(screen.getByRole('checkbox', { name: /Mars/ })); await userEvent.click(screen.getByRole('checkbox', { name: /Tides/ })); way('b')
    await waitFor(async () => expect((await rows())[1]).toEqual(['Mars', 'On its way', false])); await press('Give Finn 1 video'); await waitFor(() => expect(s.sent('POST', `${AT}/picked`).map(c => c.body)).toEqual([{ videos: [{ id: 'e', title: 'Tides', duration: 600 }] }]))
  })
  it('what arrived meanwhile says so by itself', async () => {
    const s = await open(); await tube_(); s.has.now = [...HAS, { ...HAS[0]!, id: 'c', title: 'Dust' }]; act(() => { s.lib.coming.value = [{ child: 4, id: 'c', title: 'Dust', thumbnail: '', duration: 1, status: 'queued', progress: 0, why: '' }] as unknown as typeof s.lib.coming.value }); act(() => { s.lib.coming.value = [] })
    await waitFor(async () => expect((await rows())[2]).toEqual(['Dust', 'Finn has it', false]))
  })
})

describe('what the child has of it', () => {
  it('stands apart, also the old ones', async () => { await open(); await userEvent.click(await screen.findByRole('radio', { name: /^Finn has/ })); const list = await screen.findByRole('list', { name: 'What Finn has' }); expect([...list.querySelectorAll('.t2')].map(e => e.textContent)).toEqual(['Moon', 'An old one']); within(list).getByRole('button', { name: 'Take back An old one' }) })
  it('also when YouTube does not answer', async () => { await open({ [`GET ${AT}/browse`]: () => new Error('YouTube does not answer. Try again in a moment.') }); await screen.findByRole('button', { name: 'Try again' }); await userEvent.click(await screen.findByRole('radio', { name: /^Finn has/ })); await screen.findByRole('list', { name: 'What Finn has' }) })
})

describe('a channel for the child alone', () => {
  it('is added by its address, and the page to pick from opens', async () => {
    const s = await openFinn({ answers: { 'POST /api/children/4/channels': () => ({ channel: 'UCz', child: { ...CHILD, channels: [...CHILD.channels, { ...ONLY, id: 'UCz', name: 'Tidepool Junior', videos: 0 }] } }), 'GET /api/children/4/channels/UCz/browse': () => [], 'GET /api/children/4/channels/UCz/videos': () => [] } })
    await press('Add a channel'); const d = await dialog('A channel for Finn'); await userEvent.type(d.getByRole('textbox', { name: 'Link to the channel' }), '@tidepool'); await userEvent.click(d.getByRole('button', { name: 'Add' })); await waitFor(() => expect(s.sent('POST', '/api/children/4/channels').map(c => c.body)).toEqual([{ url: '@tidepool' }])); await waitFor(() => expect(location.hash).toBe('#child/4/channel/UCz'))
  })
  it('says why not', async () => {
    await openFinn({ answers: { 'POST /api/children/4/channels': () => new Error('There is no such channel on YouTube.') } }); await press('Add a channel'); const d = await dialog('A channel for Finn'); expect(d.getByRole('button', { name: 'Add' })).toBeDisabled(); await userEvent.type(d.getByRole('textbox'), '@nobody{Enter}'); await d.findByText('There is no such channel on YouTube.')
  })
  it('who has to ask an admin first does not see it', async () => { await openFinn({ me: { ...ROBIN, role: 'member', asks: true } }); await screen.findByText('38 videos'); expect(screen.queryByRole('button', { name: 'Add a channel' })).toBeNull() })
})
