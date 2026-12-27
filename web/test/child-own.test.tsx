/** What is on its way to a child, and the channels one makes for it. */
import { act, fireEvent, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CHILD, dialog, gone, openFinn, press, region, toast } from './finn'
import { video, type Answer } from './library'

const comes = (id: string, title: string, more: object = {}) => ({ child: 4, id, title, thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`, duration: 300, status: 'queued', progress: 0, why: '', tries: 0, error: '', ...more })
const own = (id: number, name: string, more: object = {}) => ({ id, name, drawing: 'trains', tint: 1, photo: 0, videos: 0, ...more })
const single = (id: string, title: string, more: object = {}) => ({ id, title, thumbnail: '', duration: 2300, channel: 'Slow Rails', state: 'active', watched: false, own: [] as number[], ...more })
type Shown = Awaited<ReturnType<typeof openFinn>>
const tell = (s: { lib: Shown['lib'] }, ...what: object[]) => act(() => { s.lib.coming.value = what as typeof s.lib.coming.value })
const rows = async (name: string) => { await region(name); return [...screen.getByRole('region', { name }).querySelectorAll('.opt-text')].map(r => [...r.children].map(c => c.textContent)) }

describe('on its way', () => {
  it('stands on the page of the child, with how far it is or why it waits', async () => {
    const s = await openFinn(); await screen.findByRole('heading', { name: 'Watching time' }); expect(screen.queryByRole('region', { name: 'On its way to Finn' })).toBeNull()
    tell(s, comes('a', 'Kelp', { status: 'downloading', progress: 40 }), comes('b', 'Trains'), comes('c', 'Boats', { status: 'waiting', why: 'Your space is full' }), comes('d', 'Bikes', { status: 'waiting', why: 'Retry at 18:05', tries: 2, error: 'Connection reset' }),
      comes('e', 'Plants', { status: 'waiting', why: 'Quiet hours' }), comes('x', 'For Lou', { child: 5 }))
    expect(await rows('On its way to Finn')).toEqual([['Kelp', 'Downloading, 40%'], ['Trains', 'Starts soon'], ['Boats', 'Waits because Finn’s space is full'], ['Bikes', 'Did not work 2 times. Tries again at 18:05', 'Connection reset'], ['Plants', 'Waits until the quiet hours are over']])
    expect(screen.getByRole('progressbar', { name: 'Download of Kelp' })).toHaveAttribute('aria-valuenow', '40'); expect(document.querySelector('.coming img')).toHaveAttribute('src', expect.stringContaining('/api/thumb?url='))
    tell(s); await waitFor(() => expect(screen.queryByRole('region', { name: 'On its way to Finn' })).toBeNull())
  })
  it('is taken back', async () => {
    const s = await openFinn({ answers: { 'DELETE /api/children/4/videos/a': () => ({ ok: true }) } }); await screen.findByRole('heading', { name: 'Watching time' }); tell(s, comes('a', 'Kelp')); await press('Take back Kelp'); (await dialog('Take it back?')).getByText(/Finn does not get it/)
    await userEvent.click((await dialog('Take it back?')).getByRole('button', { name: 'Take back' })); await waitFor(() => expect(s.sent('DELETE', '/api/children/4/videos/a')).toHaveLength(1))
  })
  it('in the list of single videos it says how far', async () => {
    let list = [single('c', 'New one', { state: 'wanted', channel: '' })]; const s = await openFinn({ hash: '#child/4/videos', answers: { 'GET /api/children/4/videos': () => ({ videos: list }) } }); await screen.findByText('38:20, on its way')
    tell(s, comes('c', 'New one', { status: 'downloading', progress: 63 })); await screen.findByText('38:20, downloading, 63%'); expect(screen.getByRole('progressbar', { name: 'Download of New one' })).toBeInTheDocument()
    list = [single('c', 'New one')]; tell(s); await screen.findByText('Slow Rails, 38:20')
  })
})

describe('channels of one’s own', () => {
  const at = '/api/children/4/own', KELP = { id: 'b', title: 'Kelp', thumbnail: '', duration: 600, channel: 'Tidewatch', there: true }
  it('stand with what it can watch', async () => {
    await openFinn({ child: { own: [own(7, 'Trains', { videos: 12 }), own(8, 'Sea', { drawing: 'sea', photo: 99 })] } }); const r = await region('Channels you made for Finn'), links = r.getAllByRole('link')
    expect(links.map(l => [l.getAttribute('href'), l.textContent])).toEqual([['#child/4/own/7', 'Trains12 videos'], ['#child/4/own/8', 'SeaNo videos yet']]); expect(links[0]!.querySelector('.drawing')).not.toBeNull(); expect(links[1]!.querySelector('.skin img')).toHaveAttribute('src', `${at}/8/picture?99`)
  })
  it('a new one starts with a drawing and a colour that no other one has', async () => {
    await openFinn({ child: { own: [own(7, 'Trains', { tint: 0 })] } }); await press('New channel'); const d = await dialog('New channel'); expect(d.getByRole('radio', { name: 'The sea' })).toBeChecked(); expect(d.getByRole('radio', { name: 'Orange' })).toBeChecked()
  })
  it('a new one: name, drawing and colour, and then its page', async () => {
    const s = await openFinn({ answers: { [`POST ${at}`]: ({ body }) => ({ ...CHILD, own: [{ ...own(9, ''), ...body as object }], made: 9 }) } }); (await region('Channels you made for Finn')).getByText(/A channel with videos you choose yourself/); await press('New channel')
    const d = await dialog('New channel'); expect(d.getByRole('button', { name: 'Make it' })).toBeDisabled(); await userEvent.type(d.getByRole('textbox', { name: 'Name' }), ' Boats '); await userEvent.click(d.getByRole('radio', { name: 'Boats' })); await userEvent.click(d.getByRole('radio', { name: 'Blue' }))
    s.now.child = { ...s.now.child, own: [own(9, 'Boats')] } as never; await userEvent.click(d.getByRole('button', { name: 'Make it' })); await waitFor(() => expect(s.sent('POST', at).map(c => c.body)).toEqual([{ name: 'Boats', drawing: 'boats', tint: 5 }])); await screen.findByRole('heading', { level: 1, name: 'Boats' }); expect(location.hash).toBe('#child/4/own/9')
    await press('Back'); await region('Channels you made for Finn'); expect(location.hash).toBe('#child/4')
  })
  it('with a photo of one’s own', async () => {
    vi.doMock('../src/lib/photo', () => ({ square: () => Promise.resolve(new Blob(['x'], { type: 'image/jpeg' })) })); URL.createObjectURL = () => 'blob:one'; URL.revokeObjectURL = () => {}
    try {
      const s = await openFinn({ answers: { [`POST ${at}`]: () => ({ ...CHILD, own: [own(9, 'Boats')], made: 9 }), [`PUT ${at}/9/picture`]: () => ({ ...CHILD, own: [own(9, 'Boats', { photo: 5 })] }) } }); await press('New channel'); const d = await dialog('New channel'); await userEvent.type(d.getByRole('textbox', { name: 'Name' }), 'Boats')
      const file = document.querySelector<HTMLInputElement>('input[type=file]')!; fireEvent.change(file, { target: { files: [new File(['x'], 'x.png', { type: 'image/png' })] } }); await d.findByRole('button', { name: 'Remove the photo' }); expect(document.querySelector('[role=dialog] .skin img, dialog .skin img')).toHaveAttribute('src', 'blob:one'); expect(d.queryByRole('radiogroup', { name: 'Drawing' })).toBeNull()
      await userEvent.click(d.getByRole('button', { name: 'Make it' })); await waitFor(() => expect(s.sent('PUT', `${at}/9/picture`)).toHaveLength(1))
    } finally { vi.doUnmock('../src/lib/photo') }
  })
  it('one that is refused stays open', async () => {
    await openFinn({ answers: { [`POST ${at}`]: () => new Error('Give the channel a name of at most 40 letters.') } }); await press('New channel'); const d = await dialog('New channel'); await userEvent.type(d.getByRole('textbox', { name: 'Name' }), 'x'); await userEvent.click(d.getByRole('button', { name: 'Make it' })); await waitFor(() => expect(d.getAllByText(/at most 40 letters/).length).toBeGreaterThan(0)); expect(d.getByRole('button', { name: 'Make it' })).toBeEnabled()
  })

  describe('its page', () => {
    let inside: ReturnType<typeof single>[] = []
    beforeEach(() => { inside = [single('a', 'The last steam depot', { own: [7] })] })
    const open = (answers: Record<string, Answer> = {}) => openFinn({ hash: '#child/4/own/7', child: { own: [own(7, 'Trains', { videos: 1 }), own(8, 'Night')] }, answers: { [`GET ${at}/7/videos`]: () => ({ videos: inside }), ...answers } })
    it('shows what is in it', async () => { await open(); await screen.findByRole('heading', { level: 1, name: 'Trains' }); await screen.findByText('The last steam depot'); expect(screen.getByRole('textbox', { name: 'Find something for Trains' })).toBeInTheDocument() })
    it('nothing in it yet', async () => { inside = []; await open(); await screen.findByText('Nothing in Trains yet'); await screen.findByText('Finn sees the channel once a video in it is ready to watch.') })
    it('adds what the child has already, one’s own and one of YouTube', async () => {
      const s = await open({ 'GET /api/children/4/find': () => [{ ...KELP, id: 'a', title: 'The last steam depot' }, KELP], 'GET /api/children/4/find/youtube': () => [{ ...KELP, id: 'yt', title: 'Snow', there: false }], 'POST /api/children/4/videos': () => ({ ok: true }) }); await screen.findByText('The last steam depot')
      await userEvent.type(screen.getByRole('textbox', { name: 'Find something for Trains' }), 'e{Enter}'); await press('Add Kelp'); await screen.findByRole('button', { name: 'Add Snow' }); expect(screen.queryByRole('button', { name: 'Add The last steam depot' })).toBeNull(); expect(screen.getAllByText('In Trains')).toHaveLength(2)
      await press('Add Snow'); await waitFor(() => expect(s.sent('POST', '/api/children/4/videos').map(c => c.body)).toEqual([{ video: 'b', title: 'Kelp', duration: 600, own: 7 }, { video: 'yt', title: 'Snow', duration: 600, own: 7 }]))
    })
    it('takes one out, and the child keeps it', async () => {
      const s = await open({ [`DELETE ${at}/7/videos/a`]: () => { inside = []; return { ok: true } } }); await press('Options for The last steam depot'); await userEvent.click(await screen.findByRole('menuitem', { name: 'Take out of Trains' })); await toast('Taken out of Trains. Finn still has it.'); await screen.findByText('Nothing in Trains yet'); expect(s.sent('DELETE', `${at}/7/videos/a`)).toHaveLength(1)
    })
    it('puts one in another one too, also from the single videos', async () => {
      const s = await openFinn({ hash: '#child/4/videos', child: { own: [own(7, 'Trains', { videos: 1 }), own(8, 'Night')] }, answers: { 'GET /api/children/4/videos': () => ({ videos: inside }), [`PUT ${at}/8/videos/a`]: () => ({ ok: true }), [`DELETE ${at}/7/videos/a`]: () => ({ ok: true }) } })
      await press('Options for The last steam depot'); const items = await screen.findAllByRole('menuitemcheckbox'); expect(items.map(i => [i.textContent, i.getAttribute('aria-checked')])).toEqual([['Trains', 'true'], ['Night', 'false']])
      await userEvent.click(items[1]!); await toast('Now in Night too'); expect(s.sent('PUT', `${at}/8/videos/a`)).toHaveLength(1); await press('Options for The last steam depot'); await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Trains' })); await waitFor(() => expect(s.sent('DELETE', `${at}/7/videos/a`)).toHaveLength(1))
    })
    it('gets another name, and goes', async () => {
      const s = await open({ [`PUT ${at}/7`]: ({ body }) => { s.now.child = { ...s.now.child, own: [{ ...own(7, 'Trains'), ...body as object }] } as never; return s.now.child }, [`DELETE ${at}/7`]: () => { s.now.child = { ...s.now.child, own: [] } as never; return s.now.child } })
      await press('Edit'); const d = await dialog('Name and picture'), name = d.getByRole('textbox', { name: 'Name' }); expect(name).toHaveValue('Trains'); await userEvent.clear(name); await userEvent.type(name, 'Rails'); await userEvent.click(d.getByRole('button', { name: 'Save' })); await gone('Name and picture'); expect(s.sent('PUT', `${at}/7`).map(c => c.body)).toEqual([{ name: 'Rails' }]); await screen.findByRole('heading', { level: 1, name: 'Rails' })
      await press('Delete the channel'); (await dialog('Delete Rails?')).getByText('Finn keeps the videos that are in it.'); await userEvent.click((await dialog('Delete Rails?')).getByRole('button', { name: 'Delete' })); await waitFor(() => expect(location.hash).toBe('#child/4')); expect(s.sent('DELETE', `${at}/7`)).toHaveLength(1)
    })
    it('one that is gone says so', async () => { await openFinn({ hash: '#child/4/own/12', child: { own: [] } }); await screen.findByText('This channel is not here') })
  })

  it('sending a video can put it in one', async () => {
    const s = await openFinn({ child: { own: [own(7, 'Trains')] }, answers: { 'POST /api/children/4/videos': () => ({ ok: true }) } }), { sending } = await import('../src/data/actions'); act(() => { sending.value = video('x') as never }); const d = await dialog('Send to')
    await userEvent.click(await d.findByRole('combobox', { name: 'In a channel' })); await userEvent.click(await screen.findByRole('option', { name: 'Trains' })); await userEvent.click(d.getByRole('button', { name: 'Send' })); await waitFor(() => expect(s.sent('POST', '/api/children/4/videos').map(c => c.body)).toEqual([{ video: 'x', own: 7 }]))
  })
  it('and also in one of YouTube that the child has', async () => {
    const s = await openFinn({ child: { own: [own(7, 'Trains')] }, answers: { 'POST /api/children/4/videos': () => ({ ok: true }) } }), { sending } = await import('../src/data/actions'); act(() => { sending.value = video('x') as never }); const d = await dialog('Send to')
    await userEvent.click(await d.findByRole('combobox', { name: 'In a channel' })); expect((await screen.findAllByRole('option')).map(o => o.textContent)).toEqual(['None', 'Trains', 'Slow Rails', 'Low Orbit']); await userEvent.click(screen.getByRole('option', { name: 'Low Orbit' })); await userEvent.click(d.getByRole('button', { name: 'Send' })); await toast('Now in Low Orbit of Finn'); expect(s.sent('POST', '/api/children/4/videos').map(c => c.body)).toEqual([{ video: 'x', under: 'UCc' }])
  })
})
