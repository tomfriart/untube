import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { choices, choose } from './choose'
import { describe, expect, it } from 'vitest'
import type { Answer } from './library'
import { channel } from './open'
import { answer, inRow, openSettings, press, row } from './settingsServer'

const FULL = { download_mode: 'all' as const, max_days_old: 30, quality: null, rate_limit_kbps: 0, keep_last_n: 0, max_storage_gb: 0, max_video_duration: null, auto_delete_days: null, playback_speed: 1, notify: false, error_count: 0, last_error: '', last_checked: '2026-12-22T09:00:00+00:00' }
const LIST = [channel('a', 'Slow Rails', { ...FULL, url: 'https://www.youtube.com/@rails' }), channel('b', 'Tidewatch', { ...FULL, enabled: false, download_mode: 'latest' }), channel('c', 'Café Zürich', { ...FULL, error_count: 3, last_error: 'HTTP Error 404: Not Found' }), channel('uncategorized', 'Uncategorized')]
async function open(answers: Record<string, Answer> = {}, settings: object = {}, tab = 'channels') {
  const s = await openSettings(tab, settings, { 'GET /api/storage': () => ({ 'Slow Rails': 3 * 1024 ** 3, 'Café Zürich': 2048 }), 'PUT /api/channels/a': ({ body }) => ({ ...LIST[0], ...body as object }), ...answers })
  await act(async () => { s.lib.channels.value = LIST }); return s
}
const names = () => [...row('channel_list').querySelectorAll('.chan-name')].map(e => e.textContent)
const show = async (name = 'Slow Rails') => { await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}`) })) }
const puts = (s: Awaited<ReturnType<typeof open>>) => s.sent('PUT', '/api/channels/a').map(c => c.body)
const pick = async (of: string, item: string) => { await userEvent.click(screen.getByRole('button', { name: `Options for ${of}` })); await userEvent.click(within(await screen.findByRole('menu')).getByText(item)) }

describe('the list', () => {
  it('has the failing ones first, then by name, and sums each one up', async () => {
    await open(); expect(names()).toEqual(['Café Zürich', 'Slow Rails', 'Tidewatch'])
    expect(row('c')).toHaveTextContent('Failed 3 times: HTTP Error 404: Not Found'); await waitFor(() => expect(row('c')).toHaveTextContent('2 KB')); expect(row('a')).toHaveTextContent('Not older than 30 days, 3 GB'); expect(row('b')).toHaveTextContent('Paused, only the newest video')
  })
  it('names its own limits', async () => { const s = await open(); await act(async () => { s.lib.channels.value = [channel('a', 'Slow Rails', { ...FULL, max_days_old: 0, quality: '1080', rate_limit_kbps: 500, keep_last_n: 20, max_storage_gb: 10, max_video_duration: 0, auto_delete_days: 7 })] }); expect(row('a')).toHaveTextContent('All videos, 1080p, 500 KB/s, any length, keeps 20, at most 10 GB, deleted after 7 days') })
  it('can be searched', async () => { await open(); await userEvent.type(screen.getByRole('textbox', { name: 'Find a channel' }), 'cafe'); await waitFor(() => expect(names()).toEqual(['Café Zürich'])); await userEvent.type(screen.getByRole('textbox', { name: 'Find a channel' }), 'x'); expect(await screen.findByText('No channel matches')).toBeInTheDocument() })
  it('is empty at first', async () => { const s = await open(); await act(async () => { s.lib.channels.value = [] }); expect(inRow('channel_list').getByText(/No channels yet/)).toBeInTheDocument(); await press('Add channel', 'channel_list'); expect(await screen.findByRole('dialog', { name: 'Add a channel' })).toBeInTheDocument() })
})

describe('one channel', () => {
  it('opens by its address, and closes again', async () => { await open({}, {}, 'channels?at=a'); await waitFor(() => expect(screen.getByRole('switch', { name: 'Look for new videos' })).toBeInTheDocument()); await waitFor(() => expect(row('a')).toHaveFocus()); await show(); expect(screen.queryByRole('switch', { name: 'Look for new videos' })).toBeNull() })
  it('saves switches and choices', async () => {
    const s = await open(); await show(); await userEvent.click(screen.getByRole('switch', { name: 'Look for new videos' })); await userEvent.click(screen.getByRole('switch', { name: 'Message for new videos' })); await choose(screen.getByRole('combobox', { name: 'Quality' }), '1080p'); await choose(screen.getByRole('combobox', { name: 'Quality' }), 'As in Downloads (720p)'); await choose(screen.getByRole('combobox', { name: 'Playback speed' }), '1.5×')
    await userEvent.click(screen.getByRole('radio', { name: 'Newest' })); await waitFor(() => expect(puts(s)).toEqual([{ enabled: false }, { notify: true }, { quality: '1080' }, { quality: '' }, { playback_speed: 1.5 }, { download_mode: 'latest' }])); expect(screen.queryByRole('spinbutton', { name: 'Not older than' })).toBeNull()
  })
  it.each([['Not older than', 'max_days_old', '14', 14], ['Speed limit', 'rate_limit_kbps', '250', 250], ['Keep the newest', 'keep_last_n', '12', 12], ['Most space', 'max_storage_gb', '2,5', 2.5]])('saves the number for %s', async (name, key, text, value) => {
    const s = await open(); await show(); const f = screen.getByRole('spinbutton', { name }); await userEvent.click(f); await userEvent.clear(f); await userEvent.type(f, `${text}{Enter}`); await waitFor(() => expect(puts(s)).toEqual([{ [key]: value }]))
  })
  it('can follow Downloads, have no limit, or its own', async () => {
    const s = await open(); await show(); const list = screen.getByRole('combobox', { name: 'Longest video' }); expect(await choices(list)).toEqual(['As in Downloads (60 minutes)', 'No limit', 'Its own']); expect(list).toHaveTextContent('As in Downloads (60 minutes)')
    await choose(list, 'No limit'); await choose(list, 'Its own'); const n = await screen.findByRole('spinbutton', { name: 'Longest video' }); expect(n).toHaveValue('60 minutes'); await choose(list, 'As in Downloads (60 minutes)')
    await waitFor(() => expect(puts(s)).toEqual([{ max_video_duration: 0 }, { max_video_duration: 60 }, { max_video_duration: null }]))
  })
  it('deletes its videos by its own rule', async () => { const s = await open(); await show(); const list = screen.getByRole('combobox', { name: 'Delete videos after' }); expect(await choices(list)).toEqual(['As in Downloads (Never)', 'Never', 'Its own']); await choose(list, 'Its own'); await waitFor(() => expect(puts(s)).toEqual([{ auto_delete_days: 30 }])) })
  it('goes back when it is refused', async () => {
    await open({ 'PUT /api/channels/a': () => new Error('That is a video URL; enter the channel URL instead') }); await show(); const f = screen.getByRole('textbox', { name: 'Address' }); await userEvent.clear(f); await userEvent.type(f, 'https://youtu.be/abc{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('That is a video URL'); expect(f).toHaveValue('https://www.youtube.com/@rails'); await userEvent.click(screen.getByRole('switch', { name: 'Look for new videos' })); await waitFor(() => expect(screen.getByRole('switch', { name: 'Look for new videos' })).toHaveAttribute('aria-checked', 'true'))
  })
  it('does not save an empty address', async () => { const s = await open(); await show(); const f = screen.getByRole('textbox', { name: 'Address' }); await userEvent.clear(f); await userEvent.keyboard('{Enter}'); expect(puts(s)).toEqual([]); expect(f).toHaveValue('https://www.youtube.com/@rails') })
  it('has tags', async () => {
    let on = [{ id: 2, name: 'Trains', color: '#00f' }]; const all = [{ id: 1, name: 'Sea', color: '#0ff' }, { id: 2, name: 'Trains', color: '#00f' }]
    const s = await open({ 'GET /api/tags': () => all, 'GET /api/channels/a/tags': () => on, 'POST /api/channels/a/tags': () => { on = all; return { ok: true } } }); await show(); const tag = (name: string) => screen.getByRole('button', { name }); await waitFor(() => expect(tag('Trains')).toHaveAttribute('aria-pressed', 'true')); expect(tag('Sea')).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(tag('Sea')); await waitFor(() => expect(tag('Sea')).toHaveAttribute('aria-pressed', 'true')); expect(s.sent('POST', '/api/channels/a/tags')[0]!.body).toEqual({ tag_id: 1 }); await userEvent.click(tag('Trains')); await waitFor(() => expect(s.sent('DELETE', '/api/channels/a/tags/2')).toHaveLength(1))
  })
  it('says so when there are no tags', async () => { await open({ 'GET /api/channels/a/tags': () => [] }); await show(); expect(await screen.findByRole('link', { name: 'Make a tag' })).toHaveAttribute('href', '#settings/tags') })
  it('is checked, tested, paused, browsed and removed from its menu', async () => {
    const s = await open({ 'GET /api/channels/a/health': () => ({ ok: true, name: 'Slow Rails' }) }); await pick('Slow Rails', 'Check for new videos'); await waitFor(() => expect(s.sent('POST', '/api/channels/a/check')).toHaveLength(1)); await pick('Slow Rails', 'Test the connection'); expect(await screen.findByText('Slow Rails can be reached')).toBeInTheDocument()
    await pick('Slow Rails', 'Pause'); await waitFor(() => expect(puts(s)).toEqual([{ enabled: false }])); expect(row('a')).toHaveTextContent('Paused'); await pick('Slow Rails', 'Remove'); await answer('Remove channel'); await waitFor(() => expect(s.sent('DELETE', '/api/channels/a')).toHaveLength(1)); await pick('Slow Rails', 'Browse all videos'); await waitFor(() => expect(location.hash).toBe('#browse/a'))
  })
  it('tells why it cannot be reached', async () => { await open({ 'GET /api/channels/a/health': () => ({ ok: false, error: 'Could not reach channel' }) }); await pick('Slow Rails', 'Test the connection'); expect(await screen.findByRole('alert')).toHaveTextContent('Slow Rails cannot be reached: Could not reach channel') })
})

describe('tags', () => {
  const TAGS = [{ id: 1, name: 'Sea', color: '#00bcd4', video_count: 12, channel_count: 1 }, { id: 2, name: 'Trains', color: '#3f51b5', video_count: 0, channel_count: 0 }]
  const dialog = (name: string) => within(screen.getByRole('dialog', { name }))
  it('are listed with their use', async () => { await open({ 'GET /api/tags': () => TAGS }, {}, 'tags'); expect(await screen.findByText('12 videos, 1 channel')).toBeInTheDocument(); expect(screen.getByText('Not used yet')).toBeInTheDocument() })
  it('are made, changed and deleted', async () => {
    const s = await open({ 'GET /api/tags': () => TAGS }, {}, 'tags'); await press('New tag'); await userEvent.type(dialog('New tag').getByRole('textbox', { name: 'Name' }), ' Mountains '); await userEvent.click(dialog('New tag').getByRole('button', { name: 'Create' })); await waitFor(() => expect(s.sent('POST', '/api/tags').map(c => c.body)).toEqual([{ name: 'Mountains', color: '#6366f1' }]))
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Sea' })); const f = dialog('Edit tag').getByRole('textbox', { name: 'Name' }); await userEvent.clear(f); await userEvent.type(f, 'Ocean'); await userEvent.click(dialog('Edit tag').getByRole('button', { name: 'Save' })); await waitFor(() => expect(s.sent('PUT', '/api/tags/1').map(c => c.body)).toEqual([{ name: 'Ocean', color: '#00bcd4' }]))
    await userEvent.click(screen.getByRole('button', { name: 'Delete Sea' })); await answer('Delete'); await waitFor(() => expect(s.sent('DELETE', '/api/tags/1')).toHaveLength(1))
  })
  it('need a name of their own', async () => { const s = await open({ 'GET /api/tags': () => TAGS }, {}, 'tags'); await press('New tag'); const d = dialog('New tag'); expect(d.getByRole('button', { name: 'Create' })).toBeDisabled(); await userEvent.type(d.getByRole('textbox', { name: 'Name' }), 'sea'); expect(d.getByText('There is already a tag with this name.')).toBeInTheDocument(); expect(d.getByRole('button', { name: 'Create' })).toBeDisabled(); expect(s.sent('POST', '/api/tags')).toEqual([]) })
  it('says when there are none', async () => { await open({}, {}, 'tags'); expect(await screen.findByText(/No tags yet/)).toBeInTheDocument() })
})

describe('rules', () => {
  const TAGS = [{ id: 2, name: 'Trains', color: '#3f51b5', video_count: 0, channel_count: 0 }]
  const RULES = [{ id: 1, name: 'No ads', pattern: 'sponsored', match_type: 'contains', field: 'both', action: 'reject', tag_id: null, enabled: 1 }, { id: 2, name: '', pattern: '^Night', match_type: 'regex', field: 'title', action: 'tag', tag_id: 2, enabled: 0 }, { id: 3, name: '', pattern: 'live', match_type: 'contains', field: 'description', action: 'tag', tag_id: 9, enabled: 1 }]
  const all = { 'GET /api/rules': () => RULES, 'GET /api/tags': () => TAGS }, dialog = (name: string) => within(screen.getByRole('dialog', { name }))
  it('are said in words', async () => {
    await open(all, {}, 'rules'); expect(await screen.findByText('When the title or description contains "sponsored": move to Rejected')).toBeInTheDocument(); expect(screen.getByText('When the title matches the pattern "^Night": add the tag Trains')).toBeInTheDocument(); expect(screen.getByText('When the description contains "live": add a tag that no longer exists')).toBeInTheDocument(); expect(screen.getByText('No ads')).toBeInTheDocument()
  })
  it('are switched, changed and deleted', async () => {
    const s = await open(all, {}, 'rules'); await userEvent.click(await screen.findByRole('switch', { name: 'No ads' })); await waitFor(() => expect(s.sent('PUT', '/api/rules/1').map(c => c.body)).toEqual([{ enabled: false }]))
    await userEvent.click(screen.getByRole('button', { name: 'Edit No ads' })); const d = dialog('Edit rule'); expect(d.getByRole('textbox', { name: 'Text to look for' })).toHaveValue('sponsored'); await choose(d.getByRole('combobox', { name: 'Then' }), 'Never reject it by a rule'); await userEvent.click(d.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(s.sent('PUT', '/api/rules/1')[1]!.body).toEqual({ name: 'No ads', pattern: 'sponsored', match_type: 'contains', field: 'both', action: 'keep', tag_id: null })); await userEvent.click(screen.getByRole('button', { name: 'Delete No ads' })); await answer('Delete'); await waitFor(() => expect(s.sent('DELETE', '/api/rules/1')).toHaveLength(1))
  })
  it('on a phone have one button for both, so that the sentence keeps its room', async () => {
    const s = await openSettings('rules', {}, { ...all, 'DELETE /api/rules/1': () => ({ ok: true }) }, { phone: true }); await screen.findByText('No ads'); expect(screen.queryByRole('button', { name: 'Edit No ads' })).toBeNull(); screen.getByRole('switch', { name: 'No ads' })
    await pick('No ads', 'Edit'); expect(dialog('Edit rule').getByRole('textbox', { name: 'Text to look for' })).toHaveValue('sponsored'); await userEvent.click(dialog('Edit rule').getByRole('button', { name: 'Cancel' }))
    await pick('No ads', 'Delete'); await answer('Delete'); await waitFor(() => expect(s.sent('DELETE', '/api/rules/1')).toHaveLength(1)); await press('Apply now'); screen.getByRole('dialog', { name: 'Apply the rules to all videos?' })
  })
  it('are made; a tag must be chosen', async () => {
    const s = await open(all, {}, 'rules'); await press('New rule'); const d = dialog('New rule'); await userEvent.type(d.getByRole('textbox', { name: 'Text to look for' }), 'steam'); expect(d.getByRole('button', { name: 'Create' })).toBeDisabled(); await choose(d.getByRole('combobox', { name: 'Tag' }), 'Trains'); await userEvent.click(d.getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(s.sent('POST', '/api/rules').map(c => c.body)).toEqual([{ name: '', pattern: 'steam', match_type: 'contains', field: 'title', action: 'tag', tag_id: 2 }]))
  })
  it('warns about a pattern that cannot work', async () => { await open(all, {}, 'rules'); await press('New rule'); const d = dialog('New rule'); await userEvent.click(d.getByRole('radio', { name: 'Pattern' })); await userEvent.type(d.getByRole('textbox', { name: 'Text to look for' }), '(night'); expect(d.getByText(/not a complete pattern/)).toBeInTheDocument() })
  it('are applied to all videos after a question', async () => { const s = await open({ ...all, 'POST /api/rules/apply': () => ({ ok: true, affected: 4 }) }, {}, 'rules'); await screen.findByText('No ads'); await press('Apply to all videos'); await answer('Apply'); expect(await screen.findByText('Rules applied, 4 videos moved to Rejected')).toBeInTheDocument(); expect(s.sent('POST', '/api/rules/apply')).toHaveLength(1) })
  it('says when there are none', async () => { await open({}, {}, 'rules'); expect(await screen.findByText(/No rules yet/)).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Apply to all videos' })).toBeNull() })
  it('a list that fails to load can be tried again', async () => { await open({ 'GET /api/rules': () => new Error('x') }, {}, 'rules'); expect(await inRow('rule_list').findByRole('button', { name: 'Try again' })).toBeInTheDocument() })
})
