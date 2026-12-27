/** Single videos under the YouTube channels of a child: put there, sent right into one, and taken out. */
import { screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { CHILD, dialog, openFinn, press, toast } from './finn'
import type { Answer } from './library'

const single = (id: string, title: string, more: object = {}) => ({ id, title, thumbnail: '', duration: 2300, channel: 'Tidewatch', state: 'active', watched: false, own: [] as number[], under: '' as string | null, ...more })
const at = '/api/children/4/videos', PAGE = '#child/4/channel/UCa/videos'
let list: ReturnType<typeof single>[]
const open = (hash = '#child/4/videos', answers: Record<string, Answer> = {}, child: object = {}) => openFinn({ hash, child, answers: { [`GET ${at}`]: () => ({ videos: list }), [`PUT ${at}/a/channel`]: c => { list = [{ ...list[0]!, under: (c.body as { channel: string }).channel }]; return { ok: true } }, ...answers } })
const items = async () => (await screen.findAllByRole('menuitemcheckbox')).map(i => [i.textContent, i.getAttribute('aria-checked')])
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); list = [single('a', 'Hello world')] })

describe('from the list of single videos', () => {
  it('goes under a channel that the child has, and to another one', async () => {
    const s = await open(); await press('Options for Hello world'); expect(await items()).toEqual([['Slow Rails', 'false'], ['Low Orbit', 'false']]); screen.getByText('In a channel') // not Tidewatch, which Finn does not have
    await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Slow Rails' })); await toast('Now in Slow Rails'); await screen.findByText('Tidewatch, 38:20, in Slow Rails')
    await press('Options for Hello world'); expect(await items()).toEqual([['Slow Rails', 'true'], ['Low Orbit', 'false']]); await userEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Low Orbit' })); await toast('Now in Low Orbit')
    expect(s.sent('PUT', `${at}/a/channel`).map(c => c.body)).toEqual([{ channel: 'UCa' }, { channel: 'UCc' }])
  })
  it('and out again, and the child keeps it', async () => {
    list = [single('a', 'Hello world', { under: 'UCa' })]; const s = await open(); await press('Options for Hello world'); await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Slow Rails' })); await toast('Taken out of Slow Rails. Finn still has it.'); expect(s.sent('PUT', `${at}/a/channel`).map(c => c.body)).toEqual([{ channel: '' }])
  })
  it('beside the channels made for the child', async () => {
    await open(undefined, {}, { own: [{ id: 7, name: 'Trains', drawing: 'trains', tint: 1, photo: 0, videos: 0 }] }); await press('Options for Hello world'); expect((await items()).map(i => i[0])).toEqual(['Trains', 'Slow Rails', 'Low Orbit']); expect(screen.getAllByText('In a channel')).toHaveLength(1)
  })
  it('one that came with its channel stays there', async () => { list = [single('a', 'Hello world', { under: null })]; await open(); await press('Take back Hello world'); await dialog('Take it back?') })
  it('without any channel it can only be taken back', async () => { await open(undefined, {}, { channels: CHILD.channels.filter(c => c.how === 'no') }); await screen.findByRole('button', { name: 'Take back Hello world' }); expect(screen.queryByRole('button', { name: 'Options for Hello world' })).toBeNull() })
})

describe('the page of a channel', () => {
  it('is one tap away from its options', async () => {
    await open('#child/4'); await press('Options for Slow Rails'); const d = await dialog('Slow Rails'); d.getByText('Videos from elsewhere that you put in this channel.'); expect(d.getByRole('link', { name: 'Add videos' })).toHaveAttribute('href', PAGE)
  })
  it('shows what was put in it, and takes it out', async () => {
    list = [single('a', 'Hello world', { under: 'UCa' }), single('b', 'Kelp')]; const s = await open(PAGE); await screen.findByRole('heading', { level: 1, name: 'Slow Rails' }); await screen.findByText('Hello world'); expect(screen.queryByText('Kelp')).toBeNull()
    await press('Options for Hello world'); await userEvent.click(await screen.findByRole('menuitem', { name: 'Take out of Slow Rails' })); await toast('Taken out of Slow Rails. Finn still has it.'); expect(s.sent('PUT', `${at}/a/channel`).map(c => c.body)).toEqual([{ channel: '' }])
    await screen.findByText('Nothing put in Slow Rails yet'); await press('Back'); await waitFor(() => expect(location.hash).toBe('#child/4'))
  })
  it('adds one’s own, what the child has already, and one of YouTube', async () => {
    const KELP = { id: 'b', title: 'Kelp', thumbnail: '', duration: 600, channel: 'Tidewatch', there: true }; list = [single('a', 'Hello world', { under: 'UCa' })]
    const s = await open(PAGE, { 'GET /api/children/4/find': () => [{ ...KELP, id: 'a', title: 'Hello world' }, KELP], 'GET /api/children/4/find/youtube': () => [{ ...KELP, id: 'yt', title: 'Snow', there: false, channel_id: 'UCq' }], [`POST ${at}`]: () => ({ ok: true }) })
    await userEvent.type(await screen.findByRole('textbox', { name: 'Find something for Slow Rails' }), 'e{Enter}'); await press('Add Kelp', 'Add Snow'); expect(screen.queryByRole('button', { name: 'Add Hello world' })).toBeNull()
    await waitFor(() => expect(s.sent('POST', at).map(c => c.body)).toEqual([{ video: 'b', title: 'Kelp', duration: 600, under: 'UCa' }, { video: 'yt', title: 'Snow', duration: 600, channel: 'UCq', under: 'UCa' }]))
  })
  it('what the channel itself brought is in it already', async () => {
    const TRAIN = { id: 't', title: 'Night train', thumbnail: '', duration: 600, channel: 'Slow Rails', there: true, stands: 'UCa' }; await open(PAGE, { 'GET /api/children/4/find': () => [TRAIN], 'GET /api/children/4/find/youtube': () => [] })
    await userEvent.type(await screen.findByRole('textbox', { name: 'Find something for Slow Rails' }), 'e'); await screen.findByText('In Slow Rails'); expect(screen.queryByRole('button', { name: 'Add Night train' })).toBeNull()
  })
  it('what came with another channel stays there', async () => {
    const TRAIN = { id: 't', title: 'Moon', thumbnail: '', duration: 600, channel: 'Low Orbit', there: true, stands: 'UCc', fixed: true }; await open(PAGE, { 'GET /api/children/4/find': () => [TRAIN], 'GET /api/children/4/find/youtube': () => [] })
    await userEvent.type(await screen.findByRole('textbox', { name: 'Find something for Slow Rails' }), 'e'); await screen.findByText('In Low Orbit'); expect(screen.queryByRole('button', { name: 'Add Moon' })).toBeNull()
  })
  it('of a channel the child has no more there is nothing', async () => { await open('#child/4/channel/UCb/videos'); await screen.findByText('This channel is not here') })
})
