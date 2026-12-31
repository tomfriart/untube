/** What several people share: what becomes of a file when somebody lets go of it. */
import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { refuse, video, type Answer } from './library'
import { openApp } from './open'
import { watch } from './watching'

const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0 }, SAM = { ...ROBIN, id: 3, name: 'Sam', role: 'member' }
const NOOR = { ...ROBIN, id: 2, name: 'Noor', role: 'member', pin: 0, asks: false, password_at: '', shared: false, others: [ROBIN, SAM] }
const ME: Record<string, Answer> = { 'GET /api/me': () => NOOR }
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))
const pick = async (menu: string, item: string) => { await press(menu); await userEvent.click(await screen.findByRole('menuitem', { name: item })) }
const dialog = async (name: string) => within(await screen.findByRole('dialog', { name }))
const toast = (text: string | RegExp) => screen.findByText(text, { selector: '.toast span' })
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); localStorage.setItem('untube_me', JSON.stringify(NOOR)) })

describe('a removed video', () => {
  it('is called that in the feed too', async () => {
    await openApp([video('a'), video('g', { ghost: true })], '#feed', { answers: ME }); await pick('View', 'Hide removed videos'); await press('View'); expect(await screen.findByRole('menuitem', { name: 'Show removed videos' })).toBeInTheDocument()
  })
  it('its own page: can be taken back at once', async () => {
    const s = await watch({ videos: [video('x', { ghost: true, there: true })], answers: { ...ME, 'POST /api/videos/x/restore': () => ({ ok: true, there: true }) } })
    expect(await screen.findByText('You removed this video')).toBeInTheDocument(); expect(screen.getByText('Its file is still there, so you can have it back at once.')).toBeInTheDocument()
    await press('Take back'); expect(s.sent('POST', '/api/videos/x/restore')).toHaveLength(1); await toast('Back in your videos')
  })
  it('its own page, without a file: can be downloaded again', async () => {
    await watch({ videos: [video('x', { ghost: true })], answers: ME }); expect(await screen.findByText('This video was removed')).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Download again' })).toBeInTheDocument()
  })
  it('the page of a video says Remove', async () => { await watch({ answers: ME }); expect(await screen.findByRole('button', { name: 'Remove' })).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull() })
  it('Browse says Removed', async () => {
    await openApp([video('x')], '#browse/a', { answers: { ...ME, 'GET /api/channels/a/browse': ({ query }) => query.shorts ? [] : [{ id: 'v3', title: 'Film', duration: 65, thumbnail: '', status: 'deleted' }] } }); expect(await screen.findByText('Removed')).toBeInTheDocument(); expect(screen.queryByText('Deleted')).toBeNull()
  })
})

describe('removing a channel', () => {
  it.each([
    [{ videos: 12, others: 0, days: 7 }, 'Nobody else has its 12 videos. Their files go to the bin and are deleted after 7 days. Until then, adding the channel again brings them back without a download.'],
    [{ videos: 12, others: 12, days: 7 }, 'Someone else still has its 12 videos, so the files stay. Adding the channel again brings them back without a download.'],
    [{ videos: 12, others: 5, days: 7 }, 'Someone else still has 5 of its 12 videos, so those files stay. The others go to the bin and are deleted after 7 days.'],
    [{ videos: 12, others: 5, days: 0 }, 'Someone else still has 5 of its 12 videos, so those files stay. The others are deleted from disk.'],
    [{ videos: 12, others: 0, days: 0 }, 'Its 12 videos are deleted from disk.'],
    [{ videos: 1, others: 0, days: 1 }, 'Nobody else has its 1 video. Its file goes to the bin and is deleted after 1 day. Until then, adding the channel again brings it back without a download.'],
    [{ videos: 1, others: 1, days: 7 }, 'Someone else still has its 1 video, so the file stays. Adding the channel again brings it back without a download.'],
    [{ videos: 1, others: 0, days: 0 }, 'Its 1 video is deleted from disk.'],
  ])('says what happens to its videos: %o', async (kept, text) => {
    const s = await openApp([video('a')], '#feed/a', { answers: { ...ME, 'GET /api/channels/a/kept': () => kept } }); await press('Remove this channel'); const d = await dialog('Remove channel?')
    expect(d.getByText(text)).toBeInTheDocument(); expect(d.getByLabelText('Keep its videos, under Uncategorized')).not.toBeChecked(); await userEvent.click(d.getByRole('button', { name: 'Remove channel' })); await toast('Channel removed'); expect(s.sent('DELETE', '/api/channels/a')).toHaveLength(1)
  })
  it('without videos there is nothing to keep', async () => {
    await openApp([video('a')], '#feed/a', { answers: { ...ME, 'GET /api/channels/a/kept': () => ({ videos: 0, others: 0, days: 7 }) } }); await press('Remove this channel'); const d = await dialog('Remove channel?')
    expect(d.getByText('You have no videos of it. UnTube stops looking for new ones for you.')).toBeInTheDocument(); expect(d.queryByRole('checkbox')).toBeNull()
  })
  it('does not ask when the server does not answer', async () => {
    await openApp([video('a')], '#feed/a', { answers: { ...ME, 'GET /api/channels/a/kept': () => new Error('busy') } }); await press('Remove this channel'); await toast('Could not remove the channel: busy'); expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('adding what is already there', () => {
  const RAILS = { id: 'UCrails', name: 'Slow Rails', thumbnail: '' }, HERE = { ...RAILS, there: 38, mine: false }
  const open = async (answers: Record<string, Answer> = {}, what = 'Channel') => {
    const admin = { ...NOOR, role: 'admin' }; if (localStorage.getItem('untube_me')) localStorage.setItem('untube_me', JSON.stringify(admin))
    const s = await openApp([], '#rejected', { answers: { 'GET /api/me': () => admin, 'GET /api/channels/look': () => HERE, 'POST /api/channels': () => ({ ...RAILS, taken: 38 }), ...answers } }); await press('Add a channel or a video'); await press(new RegExp(`^${what}`))
    const d = within(await screen.findByRole('dialog')); return Object.assign(s, { d, field: d.getByRole('textbox'), add: () => d.getByRole('button', { name: /^(Add|Download)$/ }) })
  }
  const looks = (s: { sent: (method: string, path: string) => { query: Record<string, string> }[] }) => s.sent('GET', '/api/channels/look').map(c => c.query.url)
  it('shows the channel and what is ready', async () => {
    const s = await open(); await userEvent.type(s.field, '@slowrails'); expect(await s.d.findByText('Slow Rails')).toBeInTheDocument()
    expect(s.d.getByText('Already on this server')).toBeInTheDocument(); expect(s.d.getByText('38 videos are ready for you now, without a download.')).toBeInTheDocument()
    expect(within(s.d.getByRole('radiogroup', { name: 'Which videos' })).getAllByRole('radio').map(r => r.textContent)).toEqual(['All 38', 'Only new ones', 'Older too'])
    expect(s.d.getByRole('radio', { name: 'All 38' })).toBeChecked(); expect(s.d.queryByRole('spinbutton')).toBeNull(); expect(s.d.queryByRole('radiogroup', { name: 'Download' })).toBeNull(); expect(looks(s)).toEqual(['@slowrails'])  // once, not for every letter
    await userEvent.click(s.add()); await toast('Slow Rails added, with 38 videos'); expect(s.sent('POST', '/api/channels')[0]!.body).toEqual({ url: 'https://www.youtube.com/channel/UCrails', take: 'there', max_days_old: 0 })
  })
  it('only new ones', async () => {
    const s = await open({ 'POST /api/channels': () => ({ ...RAILS, taken: 0 }) }); await userEvent.type(s.field, '@slowrails'); await userEvent.click(await s.d.findByRole('radio', { name: 'Only new ones' })); await userEvent.click(s.add())
    await toast('Slow Rails added'); expect(s.sent('POST', '/api/channels')[0]!.body).toMatchObject({ take: 'new' })
  })
  it('older ones too, not older than asked', async () => {
    const s = await open(); await userEvent.type(s.field, '@slowrails'); await userEvent.click(await s.d.findByRole('radio', { name: 'Older too' })); const days = s.d.getByRole('spinbutton'); await userEvent.clear(days); await userEvent.type(days, '30'); await userEvent.click(s.add())
    await waitFor(() => expect(s.sent('POST', '/api/channels')[0]!.body).toEqual({ url: 'https://www.youtube.com/channel/UCrails', take: 'older', max_days_old: 30 }))
  })
  it('one video', async () => { const s = await open({ 'GET /api/channels/look': () => ({ ...HERE, there: 1 }) }); await userEvent.type(s.field, '@slowrails'); expect(await s.d.findByText('1 video is ready for you now, without a download.')).toBeInTheDocument(); expect(s.d.getByRole('radio', { name: 'This one' })).toBeChecked() })
  it('finds out only when YouTube is asked', async () => {
    let asked = 0
    const s = await open({ 'GET /api/channels/look': () => ({}), 'POST /api/channels': () => asked++ ? { ...RAILS, taken: 3 } : refuse(409, { error: 'Already on this server', there: 3, channel: RAILS }) }); await userEvent.type(s.field, '@slowrails')
    await waitFor(() => expect(looks(s)).toHaveLength(1)); expect(s.d.getByRole('radiogroup', { name: 'Download' })).toBeInTheDocument(); await userEvent.click(s.add())
    expect(await s.d.findByRole('radio', { name: 'All 3' })).toBeChecked(); expect(s.d.queryByRole('alert')).toBeNull(); await userEvent.click(s.add()); await toast('Slow Rails added, with 3 videos'); expect(s.sent('POST', '/api/channels')).toHaveLength(2)
  })
  it('another link is another channel', async () => {
    const s = await open({ 'GET /api/channels/look': c => c.query.url === '@slowrails' ? HERE : {} }); await userEvent.type(s.field, '@slowrails'); await s.d.findByText('Slow Rails'); await userEvent.type(s.field, 'x'); expect(s.d.queryByText('Slow Rails')).toBeNull(); expect(s.d.getByRole('radiogroup', { name: 'Download' })).toBeInTheDocument()
  })
  it('one that somebody follows already', async () => {
    const s = await open({ 'GET /api/channels/look': () => ({ ...HERE, there: 0, mine: true }) }); await userEvent.type(s.field, '@slowrails'); expect(await s.d.findByText('Slow Rails is one of your channels already.')).toBeInTheDocument(); expect(s.add()).toBeDisabled()
    await userEvent.click(s.d.getByRole('button', { name: 'Open it' })); await waitFor(() => expect(location.hash).toBe('#feed/UCrails')); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('goes on as ever when the server does not say', async () => { const s = await open({ 'GET /api/channels/look': () => new Error('busy') }); await userEvent.type(s.field, '@slowrails'); await waitFor(() => expect(looks(s)).toHaveLength(1)); expect(s.d.queryByRole('alert')).toBeNull(); expect(s.add()).toBeEnabled() })
  it('a video by its link', async () => {
    const s = await open({ 'POST /api/downloads/oneoff': () => ({ ok: true, video_id: 'dQw4w9WgXcQ', title: 'Boat', there: true }) }, 'Video by URL'); await userEvent.type(s.field, 'youtu.be/dQw4w9WgXcQ'); expect(looks(s)).toEqual([]); await userEvent.click(s.add())
    await toast('In your feed now: Boat'); await press('Watch'); await waitFor(() => expect(location.hash).toBe('#watch/dQw4w9WgXcQ'))
  })
  it('alone nobody looks', async () => { localStorage.clear(); const s = await open({ 'GET /api/me': () => null }); await userEvent.type(s.field, '@slowrails'); await new Promise(r => setTimeout(r, 400)); expect(looks(s)).toEqual([]); expect(s.d.getByRole('radiogroup', { name: 'Download' })).toBeInTheDocument() })
})
