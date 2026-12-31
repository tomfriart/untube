import { fireEvent, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { choices, choose } from './choose'
import { describe, expect, it, vi } from 'vitest'
import { TABS } from '../src/shell/router'
import { CHANNEL_ITEMS, ITEMS, placeOf, search, SECTIONS } from '../src/pages/settings/catalog'
import { inRow, openSettings, press, row } from './settingsServer'

/** Everything a setting can hide behind is turned on. */
const ALL_ON = { sponsorblock_enabled: true, dearrow_enabled: true, glass_colours: true, auto_pause_failed_channels: true, quiet_hours_enabled: true, smart_retention_days: 30 }
const field = (at: string, name = ITEMS[at as keyof typeof ITEMS].title) => inRow(at).getByRole('spinbutton', { name })
const type = async (el: HTMLElement, text: string) => { await userEvent.click(el); await userEvent.clear(el); await userEvent.type(el, `${text}{Enter}`) }

const ALONE = { several: false, admin: false }
/** Rows that only one theme has. */
const OF_ONE: Record<string, string> = { expressive_colours: 'expressive', glass_tint: 'glass', glass_colours: 'glass', glass_strength: 'glass', dot_colours: 'dot', dot_mono: 'dot' }

describe('the catalogue and the pages', () => {
  it.each(TABS)('%s shows all of its sections and rows, once, and nothing unknown', async tab => {
    if (tab === 'you') localStorage.setItem('untube_me', JSON.stringify({ id: 2, name: 'Noor', role: 'member', shape: '', tint: 0, photo: 0, pin: 4, asks: false, password_at: '', shared: false, may_look: true, others: [], outside: { name: 'authentik', as: null, since: null } }))
    await openSettings(tab, ALL_ON); localStorage.removeItem('untube_me'); const shown = [...document.querySelectorAll('[data-at]')].map(e => e.getAttribute('data-at')!).filter(a => a !== 'a' && a !== 'b').sort()
    const here = (n: string) => { const to = placeOf(n, tab === 'you', false); return !!to && 'tab' in to && to.tab === tab && to.at === n }
    expect(shown).toEqual([...Object.keys(SECTIONS), ...Object.keys(ITEMS)].filter(n => here(n) && (OF_ONE[n] ?? 'expressive') === 'expressive').sort())
  })
  it.each(Object.entries(OF_ONE))('shows %s in %s only', async (name, skin) => {
    await openSettings('appearance', { ...ALL_ON, skin }); await waitFor(() => expect(row(name)).toBeInTheDocument()); for (const [other, its] of Object.entries(OF_ONE)) if (its !== skin) expect(document.querySelector(`[data-at=${other}]`)).toBeNull()
    localStorage.clear(); await (await import('../src/theme/theme')).setSkin('expressive')
  })
  it('has no name twice', () => { expect(Object.keys(SECTIONS).filter(n => n in ITEMS)).toEqual([]) })
  it('points at rows that are always there', () => { for (const [n, i] of Object.entries(ITEMS)) if ('under' in i) { expect(ITEMS[i.under as keyof typeof ITEMS], n).toBeDefined(); expect('under' in ITEMS[i.under as keyof typeof ITEMS], n).toBe(false) } })
})

describe('each setting', () => {
  const SWITCHES: [string, string, boolean][] = [
    ['downloads', 'skip_shorts', false], ['downloads', 'verify_downloads', false], ['downloads', 'auto_pause_failed_channels', false], ['downloads', 'quiet_hours_enabled', false], ['downloads', 'subtitle_backfill', false], ['downloads', 'smart_retention_protect_liked', false],
    ['downloads', 'auto_cleanup_parts', false], ['downloads', 'notify_failures', false], ['downloads', 'notify_disk', false], ['downloads', 'notify_channel_errors', true], ['playback', 'autoplay', false], ['playback', 'loop_video', true], ['playback', 'player_rounded', false], ['playback', 'sponsorblock_enabled', false],
    ['playback', 'dearrow_enabled', false], ['playback', 'dearrow_titles', false], ['playback', 'dearrow_thumbnails', true], ['playback', 'comments_enabled', true], ['appearance', 'incognito', true], ['appearance', 'feed_add_button', false], ['system', 'backup_enabled', false],
  ]
  it.each(SWITCHES)('%s: %s is switched to %s', async (tab, at, to) => {
    const s = await openSettings(tab, ALL_ON), sw = inRow(at).getByRole('switch', { name: ITEMS[at as keyof typeof ITEMS].title }); expect(sw).toHaveAttribute('aria-checked', String(!to))
    await userEvent.click(sw); expect(sw).toHaveAttribute('aria-checked', String(to)); await waitFor(() => expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ [at]: to }]))
  })
  // The ranges are those of version 1.5.8.
  const NUMBERS: [string, string, number, number, string, string?][] = [
    ['downloads', 'max_video_duration', 0, 1440, '60 minutes', 'No limit'], ['downloads', 'check_interval', 1, 1440, '180 minutes'], ['downloads', 'check_fetch_count', 1, 200, '100 videos'], ['downloads', 'latest_recover_hours', 0, 720, '72 hours', 'Off'],
    ['downloads', 'auto_pause_after', 1, 100, '5 failures'], ['downloads', 'max_concurrent', 1, 10, '1 download'], ['downloads', 'download_rate_limit_kbps', 0, 10000000, 'No limit', 'No limit'], ['downloads', 'auto_delete_days', 0, 3650, 'Never', 'Never'],
    ['downloads', 'smart_retention_days', 0, 365, '30 days', 'Never'], ['downloads', 'rejected_retention_days', 0, 365, 'Never', 'Never'], ['downloads', 'min_free_gb', 0, 10000, '5 GB', 'Off'], ['downloads', 'stale_part_days', 0, 3650, '14 days', 'Never'],
    ['playback', 'playlist_countdown', 0, 30, '5 seconds', 'None'], ['appearance', 'new_badge_days', 0, 30, '2 days', 'Off'], ['system', 'backup_keep', 1, 100, '7 backups'],
  ]
  it.each(NUMBERS)('%s: %s goes from %i to %i', async (tab, at, min, max, shown, none) => {
    const s = await openSettings(tab, ALL_ON); expect(field(at)).toHaveValue(shown)
    await type(field(at), String(max + 5)); await type(field(at), '0'); await userEvent.tab(); expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ [at]: max }, { [at]: min }]); if (none) expect(field(at)).toHaveValue(none)
  })
  const CHOICES: [string, string, string, unknown][] = [
    ['downloads', 'quality', 'Best', 'best'], ['downloads', 'quality', '4K', '2160'], ['downloads', 'codec_preference', 'Small', 'efficiency'], ['playback', 'player_mode', 'Browser', 'default'], ['playback', 'playback_quality', '480p', '480'],
    ['playback', 'subtitle_size', 'Large', 'large'], ['playback', 'subtitle_bg', 'Solid', 'solid'],
  ]
  it.each(CHOICES)('%s: %s can be %s', async (tab, at, name, value) => {
    const s = await openSettings(tab), list = inRow(at).queryByRole('combobox')
    if (list) await choose(list, name); else await userEvent.click(inRow(at).getByRole('radio', { name }))
    await waitFor(() => expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ [at]: value }]))
  })
  it('offers every quality of version 1', async () => { await openSettings('downloads'); expect(await choices(inRow('quality').getByRole('combobox'))).toEqual(['360p', '480p', '720p', '1080p', '1440p', '4K', 'Best']) })
  it('warns about settings that look like a robot', async () => {
    await openSettings('downloads', { check_interval: 20, max_concurrent: 4 }); expect(inRow('check_interval').getByText(/YouTube may block/)).toBeInTheDocument(); expect(inRow('max_concurrent').getByText(/YouTube may block/)).toBeInTheDocument()
    await type(field('check_interval'), '30'); await type(field('max_concurrent'), '3'); expect(screen.queryByText(/YouTube may block/)).toBeNull()
  })
  it('shows what depends on a setting only when that is on', async () => {
    await openSettings('playback'); expect(document.querySelector('[data-at=sponsorblock_categories]')).toBeNull(); await userEvent.click(inRow('sponsorblock_enabled').getByRole('switch')); expect(row('sponsorblock_categories')).toBeInTheDocument()
  })
  it('SponsorBlock keeps at least one kind', async () => {
    const s = await openSettings('playback', { sponsorblock_enabled: true, sponsorblock_categories: 'sponsor,intro' }), kind = (name: string) => inRow('sponsorblock_categories').getByRole('button', { name })
    expect(within(row('sponsorblock_categories')).getAllByRole('button').map(b => b.textContent)).toEqual(['Sponsor', 'Self-promotion', 'Interaction', 'Intro', 'Outro', 'Non-music'])
    await userEvent.click(kind('Outro')); await userEvent.click(kind('Intro')); await userEvent.click(kind('Outro')); await userEvent.click(kind('Sponsor'))
    await waitFor(() => expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual(['sponsor,intro,outro', 'sponsor,outro', 'sponsor'].map(c => ({ sponsorblock_categories: c })))); expect(kind('Sponsor')).toHaveAttribute('aria-pressed', 'true')
  })
  it('a refused one goes back and says so', async () => {
    await openSettings('playback', {}, { 'PUT /api/settings': () => new Error('Disk full') }); await userEvent.click(inRow('autoplay').getByRole('switch')); expect(await screen.findByRole('alert')).toHaveTextContent('Not saved: Disk full'); expect(inRow('autoplay').getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  })
  it('says how long one watched, on the dashboard', async () => { await openSettings('playback'); expect(document.querySelector('[data-at=watch_time]')).toBeNull(); location.hash = '#dashboard'; const times = await waitFor(() => { const all = inRow('watch_time').getAllByRole('definition'); expect(all).toHaveLength(4); expect(all[0]).not.toHaveTextContent('–'); return all }); expect(times.map(d => d.textContent)).toEqual(['25 min', '2 h 30 min', '11 h 6 min', '111 h 6 min']) })
  it('waits for the settings of the server, and says when they do not come', async () => {
    const s = await openSettings('playback'); s.lib.settings.value = { theme: 'auto' }; await waitFor(() => expect(document.querySelector('[data-at=autoplay]')).toBeNull()); s.lib.online.value = false; expect(await screen.findByText('Your settings could not be loaded')).toBeInTheDocument()
  })
})

describe('finding a setting', () => {
  const box = () => screen.getByRole('textbox', { name: 'Find a setting' }), hits = () => screen.queryAllByRole('link', { name: /./ }).filter(a => a.closest('.hits')).map(a => a.querySelector('strong')!.textContent)
  it('finds by title, other words, page and channel', () => {
    const find = (q: string) => search(q, ALONE, [{ id: 'UC1', name: 'Slow Rails' }]).map(h => 'at' in h.to && h.to.at || h.key), all = (q: string, ...want: string[]) => { for (const w of want) expect(find(q), q).toContain(w) }
    all('quality', 'quality', 'playback_quality', 'of quality'); all('disk', 'storage', 'min_free_gb'); all('1080', 'quality', 'playback_quality'); all('part', 'unfinished_files'); all('download url', 'add_video'); all('slow rails', 'UC1'); all('OPML', 'import_opml'); all('ffprobe', 'verify_downloads'); all('system', 'system', 'backups')
    expect(find('quality')[0]).toBe('quality'); expect(find('   ')).toEqual([]); expect(find('zzz')).toEqual([])
  })
  it('knows every word the search of version 1 knew', () => {
    const words = `quality resolution 720 1080 best|duration length limit minutes|shorts skip|interval schedule check frequency|concurrent parallel downloads|cookies login age restricted members|subtitle captions vtt languages backfill|recovery latest missed hours|disk free space cleanup part|queue retry failed priority|pause resume quiet hours speed limit|playlist import channel url preview|verify integrity ffprobe corrupt|notifications ntfy webhook discord address|backup restore upload|version schema|missing untracked duplicate reconcile scan|keep last storage quota|quality original 720|autoplay|player custom native|subtitles size background|loop repeat|sponsor skip categories|channel health error|url handle link|density compact comfortable spacious|grid list thumbnail size|watched dim strike|incognito history progress|ytdlp update version restart|import export opml takeout json`
    for (const w of words.split(/[| ]/)) expect(search(w, ALONE, []).length, w).toBeGreaterThan(0)
  })
  it('opens the first with Enter, goes to its row and marks it', async () => {
    await openSettings('playback'); const seen: string[] = []; HTMLElement.prototype.scrollIntoView = function () { seen.push(this.dataset.at ?? '') }
    await userEvent.type(box(), 'quiet hours'); await waitFor(() => expect(hits()[0]).toBe('Quiet hours')); expect(screen.queryByRole('navigation', { name: 'Settings' })).toBeNull(); await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(location.hash).toBe('#settings/downloads?at=quiet_hours_enabled')); await waitFor(() => expect(row('quiet_hours_enabled')).toHaveFocus()); expect(seen).toContain('quiet_hours_enabled'); expect(row('quiet_hours_enabled')).toHaveClass('arrived'); expect(box()).toHaveValue('')
  })
  it('goes to where a hidden one is turned on', async () => { await openSettings('downloads?at=quiet_hours_start'); await waitFor(() => expect(row('quiet_hours_enabled')).toHaveFocus()) })
  it('finds the same one twice', async () => {
    await openSettings('playback?at=autoplay'); await waitFor(() => expect(row('autoplay')).toHaveFocus()); await userEvent.type(box(), 'start by itself'); await waitFor(() => expect(hits()).toHaveLength(1)); expect(row.bind(null, 'autoplay')).toThrow()
    await userEvent.keyboard('{Enter}'); await waitFor(() => expect(row('autoplay')).toHaveFocus())
  })
  it('says when nothing matches', async () => { await openSettings('playback'); await userEvent.type(box(), 'zebra'); expect(await screen.findByText('No setting matches')).toBeInTheDocument(); await press('Clear the search'); expect(row('autoplay')).toBeInTheDocument() })
  it('Back returns to where one was, without jumping again', async () => {
    await openSettings('downloads?at=quality'); await waitFor(() => expect(row('quality')).toHaveFocus()); fireEvent.click(screen.getByRole('link', { name: 'Playback' })); await waitFor(() => row('autoplay')); const jump = vi.fn(); HTMLElement.prototype.scrollIntoView = jump
    history.back(); await waitFor(() => row('quality')); await new Promise(r => setTimeout(r, 80)); expect(jump.mock.contexts.some(e => (e as HTMLElement).dataset.at === 'quality')).toBe(false)
  })
  it('names what each channel can have for itself', () => { expect(Object.keys(CHANNEL_ITEMS)).toHaveLength(15) })
})

it('saving a setting does not move the page', async () => {
  await openSettings('playback'); await waitFor(() => screen.getByRole('switch', { name: /Skip sponsored parts/ })); const was = HTMLElement.prototype.scrollIntoView, seen = vi.fn(); HTMLElement.prototype.scrollIntoView = seen
  try { for (const s of screen.getAllByRole('switch')) await userEvent.click(s); await new Promise(r => setTimeout(r, 50)); expect(seen).not.toHaveBeenCalled() } finally { HTMLElement.prototype.scrollIntoView = was }
})
