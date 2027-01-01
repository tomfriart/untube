import { fireEvent, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { video } from './library'
import { openApp, titles } from './open'
import { readLink } from '../src/add/link'
import type { Playlist } from '../src/data/types'

const pick = async (title: string, item: string) => { await userEvent.click(screen.getByRole('button', { name: `Options for ${title}` })); await userEvent.click(screen.getByRole('menuitem', { name: item })) }
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))

describe('Watch Later and Rejected', () => {
  it('takes a video out of Watch Later', async () => {
    const s = await openApp([video('x', { later: true }), video('y', { later: true }), video('z')], '#watch-later'); expect(titles()).toEqual(['Title of x', 'Title of y']); expect(screen.getByText('2 videos')).toBeInTheDocument()
    await pick('Title of x', 'Remove from Watch Later'); await waitFor(() => expect(titles()).toEqual(['Title of y'])); expect(s.sent('DELETE', '/api/watch-later/x')).toHaveLength(1)
  })
  it('restores a rejected video', async () => {
    const s = await openApp([video('rejected1')], '#rejected'); await pick('Title of rejected1', 'Restore to feed'); await screen.findByText('No rejected videos'); expect(s.sent('POST', '/api/videos/rejected1/restore')).toHaveLength(1)
  })
  it.each([['#watch-later', 'Nothing saved for later'], ['#rejected', 'No rejected videos']])('%s says what to do when empty', async (hash, text) => { await openApp([], hash); expect(screen.getByText(text)).toBeInTheDocument() })
  it('can try again', async () => { await openApp([], '#rejected', { down: true }); expect(await screen.findByText('Rejected could not be loaded')).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument() })
})

describe('playlist', () => {
  const p = { id: 'p1', name: 'Trains', description: 'By rail', video_count: 3 } as Playlist, three = [video('g', { ghost: true }), video('x'), video('y')]
  const open = (videos = three, answers = {}) => openApp(videos, '#playlist/p1', { playlists: [p], answers })
  const orders = (s: Awaited<ReturnType<typeof open>>) => s.sent('PUT', '/api/playlists/p1/reorder').map(c => (c.body as { order: string[] }).order.join(''))
  it('plays from the first video that is there', async () => { await open(); expect(screen.getByRole('link', { name: 'Play all' })).toHaveAttribute('href', '#watch/x?list=p1'); expect(screen.getByRole('link', { name: 'Title of y' })).toHaveAttribute('href', '#watch/y?list=p1'); expect(screen.getByText('By rail')).toBeInTheDocument(); expect(screen.getByText('3 videos')).toBeInTheDocument() })
  it('on a phone one adds with a plus, as the word has no room beside the other two', async () => {
    await openApp(three, '#playlist/p1', { playlists: [p], phone: true }); const acts = [...document.querySelectorAll('.head-acts :is(a, button)')].map(e => [e.getAttribute('aria-label') ?? e.textContent, e.classList.contains('ib')]); expect(acts).toEqual([['Play all', false], ['Add videos', true], ['Playlist options', true]])
    await press('Add videos'); await screen.findByRole('dialog', { name: 'Add to Trains' })
  })
  it('is edited', async () => {
    const s = await open(); await press('Edit name and description'); const name = await screen.findByLabelText('Name'); await userEvent.clear(name); expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled(); await userEvent.type(name, 'Railways'); await press('Save')
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Railways')); expect(s.sent('PUT', '/api/playlists/p1')[0]!.body).toEqual({ name: 'Railways', description: 'By rail' }); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('stays open when saving fails', async () => { await open(three, { 'PUT /api/playlists/p1': () => new Error('Full') }); await press('Edit name and description'); await press('Save'); expect(await screen.findByRole('alert')).toHaveTextContent('Playlist not saved: Full'); expect(screen.getByRole('dialog')).toBeInTheDocument() })
  it('is deleted after a question', async () => { const s = await open(); await press('Delete this playlist'); await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' })); await waitFor(() => expect(location.hash).toBe('#feed')); expect(s.sent('DELETE', '/api/playlists/p1')).toHaveLength(1) })
  it('loses a video, and gets it back in the same place', async () => {
    const s = await open(); await pick('Title of x', 'Remove from this playlist'); await waitFor(() => expect(titles()).toEqual(['Title of g', 'Title of y'])); await press('Undo')
    await waitFor(() => expect(orders(s)).toEqual(['gxy'])); expect(s.sent('POST', '/api/playlists/p1/videos')[0]!.body).toEqual({ video_ids: ['x'] })
  })
  it('gets videos by searching', async () => {
    const s = await open(); s.videos = [...three, video('new', { title: 'Boat' })]; await press('Add videos'); const d = await screen.findByRole('dialog', { name: 'Add to Trains' }); await userEvent.type(within(d).getByRole('textbox'), 'boat')
    await userEvent.click(await within(d).findByRole('button', { name: 'Add Boat' })); expect(await within(d).findByRole('button', { name: 'Already in the playlist: Boat' })).toBeDisabled(); expect(s.sent('POST', '/api/playlists/p1/videos')[0]!.body).toEqual({ video_ids: ['new'] })
  })
  it('changes its order with buttons', async () => {
    const s = await open(); await press('Change the order'); expect(screen.getByRole('button', { name: 'Move up: Title of g' })).toBeDisabled(); await press('Move down: Title of g'); expect(titles()).toEqual(['Title of x', 'Title of g', 'Title of y']); await press('Move up: Title of y'); await waitFor(() => expect(orders(s)).toEqual(['xgy', 'xyg']))
    await press('Turn the order around'); await waitFor(() => expect(orders(s).at(-1)).toBe('gyx'))
  })
  it('puts the order back when it was not saved', async () => { await open(three, { 'PUT /api/playlists/p1/reorder': () => new Error('Full') }); await press('Change the order'); await press('Move down: Title of g'); await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Order not saved')); expect(titles()).toEqual(['Title of g', 'Title of x', 'Title of y']) })
  it.each([[0, 75, 'xgy'], [0, 200, 'xyg'], [2, -200, 'ygx'], [1, 10, undefined]])('changes its order by dragging row %i by %i', async (row, by, order) => {
    const s = await open(); await press('Change the order'); const rows = [...document.querySelectorAll<HTMLElement>('.order .row')]; rows.forEach((r, i) => vi.spyOn(r, 'getBoundingClientRect').mockReturnValue({ top: 100 + i * 73, height: 70 } as DOMRect))
    const grip = rows[row]!.querySelector('.grip')!, at = (type: string, clientY: number) => fireEvent(grip, Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientY, button: 0, pointerId: 1 }))
    at('pointerdown', 300); at('pointermove', 300 + by); at('pointerup', 300 + by); await new Promise(r => setTimeout(r, 30)); expect(orders(s)[0]).toBe(order); expect(document.querySelector('.dragged')).toBeNull()
  })
  it('says when it is gone', async () => { await openApp([], '#playlist/none'); expect(screen.getByText('This playlist is gone')).toBeInTheDocument() })
})

describe('new playlist', () => {
  it('opens once it is made', async () => {
    const s = await openApp([], '#feed', { answers: { 'POST /api/playlists': () => ({ id: 'p9', name: 'Moons' }) } }); await press('New playlist'); await userEvent.type(await screen.findByLabelText('Name'), 'Moons'); await press('Create')
    await waitFor(() => expect(location.hash).toBe('#playlist/p9')); expect(await screen.findByRole('heading', { level: 1, name: 'Moons' })).toBeInTheDocument(); expect(s.sent('POST', '/api/playlists')[0]!.body).toEqual({ name: 'Moons', description: '' })
  })
})

describe('links', () => {
  const v = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
  it.each([['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10', v], ['youtu.be/dQw4w9WgXcQ?si=x', v], ['https://m.youtube.com/shorts/dQw4w9WgXcQ', v], ['https://www.youtube.com/live/dQw4w9WgXcQ', v], ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1', v]])('%s is a video', (t, url) => { expect(readLink(t)).toEqual({ kind: 'video', url, id: 'dQw4w9WgXcQ' }) })
  it.each([['@slowrails', '@slowrails'], [' https://www.youtube.com/@slowrails/videos ', 'https://www.youtube.com/@slowrails/videos'], ['youtube.com/channel/UC123', 'https://youtube.com/channel/UC123'], ['UCabcdefghijklmnopqrstuv', 'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv']])('%s is a channel', (t, url) => { expect(readLink(t)).toEqual({ kind: 'channel', url }) })
  it.each([['https://www.youtube.com/playlist?list=PL1', 'playlist'], ['', 'none'], ['https://vimeo.com/1', 'other'], ['https://evil.example/youtube.com/watch?v=dQw4w9WgXcQ', 'other'], ['two words', 'other'], ['https://www.youtube.com/', 'other'], ['javascript:alert(1)', 'other']])('%s is %s', (t, kind) => { expect(readLink(t).kind).toBe(kind) })
})

describe('adding', () => {
  const open = async (what: 'Channel' | 'Video by URL', answers = {}, phone = false) => { const s = await openApp([], phone ? '#feed' : '#rejected', { answers, phone }); await press('Add a channel or a video'); await press(what === 'Channel' ? /^Channel/ : /^Video by URL/); return Object.assign(s, { field: await screen.findByLabelText(what === 'Channel' ? 'Link to the channel' : 'Link to the video') }) }
  const add = () => within(screen.getByRole('dialog')).getByRole('button', { name: /^(Add|Download)$/ })
  const asks = () => screen.findByRole('dialog', { name: 'What do you want to add?' })
  it('asks what, with two big buttons that say what comes of them', async () => {
    await openApp([], '#rejected'); const button = screen.getByRole('button', { name: 'Add a channel or a video' }); await userEvent.click(button); const d = within(await asks())
    expect(d.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? [...b.querySelectorAll('strong, .mut')].map(e => e.textContent).join(': '))).toEqual(['Channel: Its new videos come by themselves.', 'Video by URL: One video, from its link.'])
    for (const b of d.getAllByRole('button')) { const drawn = b.querySelector('[aria-hidden=true]')!; expect(drawn.querySelectorAll('img').length).toBeGreaterThan(0); expect(b).not.toHaveAccessibleName(/slowrails|youtube/) }
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true })); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); expect(button).toHaveFocus()
  })
  it('one dialog follows the other, and the focus comes back to the button', async () => {
    await open('Channel'); expect(screen.getAllByRole('dialog')).toHaveLength(1); expect(screen.getByLabelText('Link to the channel')).toHaveFocus(); await press('Cancel'); expect(screen.queryByRole('dialog')).toBeNull(); expect(screen.getByRole('button', { name: 'Add a channel or a video' })).toHaveFocus()
  })
  it('stands beside its heading in the library of a phone too', async () => {
    await openApp([], '#library', { phone: true }); const box = within((await screen.findByRole('heading', { level: 2, name: 'Channels' })).closest('section')!); await userEvent.click(box.getByRole('button', { name: 'Add a channel or a video' })); await asks(); expect(screen.getAllByRole('button', { name: 'Add a channel or a video' })).toHaveLength(1)
  })
  it('works the same on a phone', async () => { await open('Video by URL', {}, true); expect(screen.getByRole('dialog', { name: 'Download a video' })).toBeInTheDocument() })
  it('downloads a video', async () => {
    const s = await open('Video by URL', { 'POST /api/downloads/oneoff': () => ({ title: 'Boat' }) }); expect(screen.queryByText('Not older than, in days')).toBeNull(); expect(add()).toBeDisabled(); await userEvent.type(s.field, 'youtu.be/dQw4w9WgXcQ'); await userEvent.click(add())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); expect(s.sent('POST', '/api/downloads/oneoff')[0]!.body).toEqual({ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }); expect(screen.getByText('Download started: Boat')).toBeInTheDocument()
  })
  it('adds a channel with its limits, and opens it', async () => {
    const s = await open('Channel', { 'POST /api/channels': () => ({ id: 'a', name: 'Slow Rails' }) }); await userEvent.type(s.field, '@slowrails'); await userEvent.click(screen.getByRole('radio', { name: 'All videos' })); const days = screen.getByRole('spinbutton'); await userEvent.clear(days); await userEvent.type(days, '30'); await userEvent.click(add())
    await waitFor(() => expect(s.sent('POST', '/api/channels')[0]!.body).toEqual({ url: '@slowrails', download_mode: 'all', max_days_old: 30 })); await press('Open'); await waitFor(() => expect(location.hash).toBe('#feed/a'))
  })
  it('takes only the latest video, unless one says so', async () => { const s = await open('Channel'); await userEvent.type(s.field, '@slowrails'); expect(within(screen.getByRole('radiogroup', { name: 'Download' })).getAllByRole('radio').map(r => r.textContent)).toEqual(['Only the latest', 'All videos']); expect(screen.getByRole('radio', { name: 'Only the latest' })).toBeChecked(); expect(screen.queryByRole('spinbutton')).toBeNull(); await userEvent.click(add()); await waitFor(() => expect(s.sent('POST', '/api/channels')[0]!.body).toMatchObject({ download_mode: 'latest', max_days_old: 0 })) })
  it('helps with a link of the other kind, keeping it', async () => {
    const s = await open('Channel'); await userEvent.type(s.field, 'youtu.be/dQw4w9WgXcQ'); expect(add()).toBeDisabled(); await press('Download this video instead'); expect(await screen.findByLabelText('Link to the video')).toHaveValue('youtu.be/dQw4w9WgXcQ'); await userEvent.click(add()); await waitFor(() => expect(s.sent('POST', '/api/downloads/oneoff')).toHaveLength(1)); expect(s.sent('POST', '/api/channels')).toHaveLength(0)
  })
  it('shows the server\'s reason and keeps the link', async () => { const s = await open('Channel', { 'POST /api/channels': () => new Error('Already added') }); await userEvent.type(s.field, '@slowrails'); await userEvent.click(add()); expect(await screen.findByRole('alert')).toHaveTextContent('Already added'); expect(s.field).toHaveValue('@slowrails'); expect(add()).toBeEnabled() })
  it.each([['https://vimeo.com/1', 'not a YouTube link'], ['https://www.youtube.com/playlist?list=PL1', 'a link to a playlist']])('explains why %s cannot be added', async (link, why) => { const s = await open('Video by URL'); await userEvent.type(s.field, link); expect(screen.getByRole('dialog')).toHaveTextContent(why); expect(add()).toBeDisabled() })
})
