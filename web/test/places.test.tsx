/** Where each setting is: alone as in 2.3.0, and once people sign in for a member and for an admin. */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CHANNEL_ITEMS, ITEMS, placeOf, search, SECTIONS } from '../src/pages/settings/catalog'
import { homeOf } from '../src/pages/settings/find'
import { ADMIN_TABS, href, parse, TABS } from '../src/shell/router'
import { choices } from './choose'
import { sameDay } from './clock'
import { drawn } from './drawn'
import { refuse, video, type Answer } from './library'
import { openApp } from './open'
import { ANSWERS, DEFAULTS, inRow, openSettings, press, row } from './settingsServer'
import TABS_230 from './tabs-2.3.0.json'

const ROBIN = { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 0, asks: false, password_at: '', shared: false, others: [] as object[] }, NOOR = { ...ROBIN, id: 2, name: 'Noor', role: 'member' }
const as = (who: object) => localStorage.setItem('untube_me', JSON.stringify(who))
const ON = { door_skin: 'expressive', quiet_hours_enabled: true, auto_pause_failed_channels: true, smart_retention_days: 5, sponsorblock_enabled: true, dearrow_enabled: true }
/** What the server keeps for everybody; the rest of the settings is one's own. */
const SERVER = 'together_links convert_with pieces_folder door_skin door_theme door_accent codec_preference check_interval max_concurrent check_fetch_count downloads_paused download_rate_limit_kbps quiet_hours_enabled quiet_hours_start quiet_hours_end verify_downloads latest_recover_hours subtitle_langs subtitle_backfill min_free_gb notify_failures notify_disk notify_channel_errors auto_pause_failed_channels auto_pause_after stale_part_days auto_cleanup_parts backup_enabled backup_keep webhook_url ntfy_server app_url highest_quality bin_days take_turns space_new skip_shorts max_video_duration'.split(' ')
const ALL = { ...DEFAULTS, ...ON, highest_quality: '1080', bin_days: 7, take_turns: true, space_new: 50 } as Record<string, unknown>
const part = (of: (name: string) => boolean) => Object.fromEntries(Object.entries(ALL).filter(([k]) => of(k)))
/** UnTube as somebody has it open. The server's settings have a book of their own. */
async function open(who: object, hash: string, answers: Record<string, Answer> = {}, own: object = {}, phone = false) {
  as(who); let server: object = part(k => SERVER.includes(k))
  const s = await openApp([video('x')], hash, { phone, settings: { ...part(k => !SERVER.includes(k)), highest_quality: '1080', downloads_paused: false, quiet_hours_end: '07:00', bin_days: 7, ...own }, answers: {
    ...ANSWERS, 'GET /api/admin/settings': () => server, 'PUT /api/admin/settings': c => (server = { ...server, ...c.body as object }), 'GET /api/admin/people': () => [], ...answers,
  } })
  return s
}
const rows = () => [...document.querySelectorAll('[data-at]')].map(e => e.getAttribute('data-at')!)
beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

/** Alone, for a member, for an admin; "-": nowhere. */
const HOMES: [string, string, string, string][] = [
  ['-', 'settings/you', 'settings/you', 'signing_in kids_profiles your_space your_devices your_data picture pin my_outside password biggest always_me my_data seen_now my_messages my_phone'],
  ['dashboard?at=watch_time', 'dashboard?at=watch_time', 'dashboard?at=watch_time', 'watch_time'],
  ['settings/downloads', 'settings/channels', 'settings/channels', 'get add_video import_list quality cleaning auto_delete_days smart_retention_days smart_retention_protect_liked rejected_retention_days skipped'],
  ['settings/system', 'settings/channels', 'settings/channels', 'import_opml import_takeout'],
  ['settings/downloads', '-', 'settings/channels', 'check_now'], ['settings/downloads', '-', 'admin/downloads', 'skip_shorts max_video_duration'],
  ['-', 'settings/channels', 'settings/channels', 'elsewhere asked'],
  ['-', '-', 'admin/requests', 'answered'],
  ['settings/playback', 'settings/playback', 'settings/playback', 'player captions sponsors dearrow below player_mode auto_quality playback_quality playback_quality_mobile player_rounded autoplay loop_video playlist_countdown subtitle_size subtitle_bg sponsorblock_enabled sponsorblock_categories dearrow_enabled dearrow_titles dearrow_thumbnails comments_enabled'],
  ['settings/channels', 'settings/channels', 'settings/channels', 'channel_list'], ['settings/tags', 'settings/tags', 'settings/tags', 'tag_list'], ['settings/rules', 'settings/rules', 'settings/rules', 'rule_list'],
  ['-', 'settings/appearance', 'settings/appearance', 'door_calm'],
  ['-', '-', '-', 'whole_screen'], // on Android alone, see whole.test.tsx
  ['settings/appearance', 'settings/you', 'settings/you', 'privacy incognito'],
  ['settings/playback', 'settings/playback', 'settings/playback', 'intros intro_skip ending_skip'], // for a member with Cinema
  ['settings/downloads', '-', 'admin/films', 'film_folders film_details films_key film_intros films_intros'],
  ['-', '-', 'admin/sign-in', 'ways_in without_use idle_who idle_password login_screen door_skin door_theme door_accent copy_over service who_is_what new_people passwords_on outside_on outside_try outside_address outside_issuer outside_client outside_secret outside_name outside_new'],
  ['settings/appearance', 'settings/appearance', 'settings/appearance', 'speech look cards on_phone language skin expressive_colours dot_colours glass_tint glass_colours glass_strength dot_mono theme accent view_mode card_density thumbnail_size watched_style new_badge_days feed_add_button'],
  ['settings/downloads', '-', 'admin/downloads', 'downloads_paused codec_preference verify_downloads checking check_interval check_fetch_count latest_recover_hours auto_pause_failed_channels auto_pause_after speed max_concurrent download_rate_limit_kbps quiet_hours_enabled quiet_hours_start quiet_hours_end subtitles subtitle_langs subtitle_backfill missing_subtitles cookies cookies_file'],
  ['-', '-', 'admin/downloads', 'for_all check_all highest_quality take_turns refused'],
  ['settings/downloads', '-', 'admin/storage', 'min_free_gb pieces_folder stale_part_days auto_cleanup_parts unfinished_files unknown_files file_permissions channel_limits library_check'],
  ['settings/system', '-', 'admin/system', 'about version metadata_refresh api_key converting convert_with together together_links ytdlp backups backup_enabled backup_keep backup_now backup_restore import log'],
  ['settings/downloads', '-', 'admin/system', 'notifications ntfy_token webhook_url app_url notify_failures notify_disk notify_channel_errors notify_test'],
  ['settings/system', '-', '-', 'several set_up'],
  ['-', '-', 'admin/storage', 'several_have room bin_rules disk_files the_bin bin_days space_new'],
  ['settings/downloads', '-', 'settings/you', 'ntfy_url'], ['-', '-', 'admin/system', 'ntfy_server'],
  // A member has something of their own instead.
  ['settings/downloads', 'dashboard', 'admin/downloads', 'queue'], ['settings/downloads', 'settings/channels?at=quality', 'admin/downloads', 'files'], ['settings/downloads', 'settings/you?at=your_space', 'admin/storage', 'storage'],
  ['settings/system', 'settings/channels?at=elsewhere', 'admin/system', 'transfer'], ['settings/system', 'settings/you?at=my_data', 'admin/system', 'export'],
]
const NAMES = [...Object.keys(SECTIONS), ...Object.keys(ITEMS)]
const written = (to: string, name: string) => to === '-' ? null : `#${to}${to.includes('/') && !to.includes('?') ? `?at=${name}` : ''}`

describe('every row has a home', () => {
  it('stands in the table, once', () => { const all = HOMES.flatMap(h => h[3].split(' ')); expect(new Set(all).size).toBe(all.length); expect([...all].sort()).toEqual([...NAMES].sort()) })
  it.each([['alone', 0, false, false], ['for a member', 1, true, false], ['for an admin', 2, true, true]] as const)('%s', (_, n, several, admin) => {
    const is = (name: string) => { const to = placeOf(name, several, admin); return to && href(to) }
    expect(Object.fromEntries(NAMES.map(name => [name, is(name)]))).toEqual(Object.fromEntries(HOMES.flatMap(h => h[3].split(' ').map(name => [name, written(h[n], name)]))))
  })
  it('knows nothing else', () => { expect(placeOf('toString', true, true)).toBeNull(); expect(placeOf('UC123', false, true)).toBeNull() })
  it('a row stands where the one that turns it on does', () => { for (const [name, i] of Object.entries(ITEMS)) if ('under' in i) for (const admin of [true, false]) { const page = (n: string) => { const to = placeOf(n, true, admin); return to && 'tab' in to ? `${to.page}/${to.tab}` : to }; expect(page(name), name).toEqual(page(i.under)) } })
})

describe('an address of 2.3.0', () => {
  const OLD = HOMES.flatMap(([alone, , , names]) => !alone.startsWith('settings/') ? [] : names.split(' ').map(n => [`#${alone}?at=${n}`, n] as const)), to = (hash: string, admin: boolean) => href(homeOf(parse(hash), true, admin))
  it('of a row leads to that row, or to where the rest of its page went', () => {
    for (const [hash, name] of OLD) for (const admin of [true, false]) {
      const place = placeOf(name, true, admin), page = hash.split('?')[0]!
      expect(to(hash, admin), `${hash} ${admin}`).toBe(place ? href(place) : { '#settings/downloads': admin ? '#admin/downloads' : '#settings/channels', '#settings/system': admin ? '#admin/system' : '#settings/you' }[page] ?? hash)
    }
  })
  it('of a row that moved since leads to it too, also under Admin', () => {
    expect(['#settings/playback?at=watch_time', '#settings/appearance?at=incognito', '#admin/system?at=door_skin', '#admin/downloads?at=app_url', '#admin/storage?at=take_turns', '#admin/downloads?at=quiet_hours_start', '#admin/people?at=2', '#admin/films?at=convert_with', '#admin/films?at=nothing'].map(h => to(h, true)))
      .toEqual(['#dashboard?at=watch_time', '#settings/you?at=incognito', '#admin/sign-in?at=door_skin', '#admin/system?at=app_url', '#admin/downloads?at=take_turns', '#admin/downloads?at=quiet_hours_start', '#admin/people?at=2', '#admin/system?at=convert_with', '#admin/films?at=nothing'])
  })
  it('of a page leads to its new home', () => {
    for (const t of TABS) { const same = `#settings/${t}`, gone = { downloads: ['#admin/downloads', '#settings/channels'], system: ['#admin/system', '#settings/you'] }[t as string]; expect([to(same, true), to(same, false)], t).toEqual(gone ?? [same, same]) }
    expect([to('#settings/bogus', true), to('#settings', false)]).toEqual(['#admin/downloads', '#settings/channels']); expect(to('#settings/channels?at=UC1', false)).toBe('#settings/channels?at=UC1'); expect(to('#admin/system?at=log', true)).toBe('#admin/system?at=log')
  })
  it.each([['a member', NOOR, '#settings/you'], ['nobody', null, '#settings/downloads']])('waits for who it is before it leaves the page You: %s', async (_, who, there) => {
    const s = await openApp([video('x')], '#feed', { answers: ANSWERS }), { me } = await import('../src/data/me'); act(() => { s.lib.loaded.value = false; location.hash = '#settings/you' }); await screen.findByRole('heading', { level: 1, name: 'Settings' }); await new Promise(r => setTimeout(r, 60)); expect(location.hash).toBe('#settings/you')
    act(() => { me.value = who as typeof me.value; s.lib.loaded.value = true }); await waitFor(() => expect(location.hash).toBe(there)); await waitFor(() => expect(within(screen.getByRole('navigation', { name: 'Settings' })).getByRole('link', { current: 'page' })).toHaveTextContent(who ? 'You' : 'Downloads'))
  })
  it('stays what it was while nobody signs in', () => { for (const [hash] of OLD) expect(href(homeOf(parse(hash), false, false))).toBe(hash); expect(href(homeOf(parse('#settings/you'), false, false))).toBe('#settings/downloads') })
  it('brings one to the time one watched, on the dashboard', async () => {
    await open(NOOR, '#feed'); location.hash = '#settings/playback?at=watch_time'; await waitFor(() => expect(location.hash).toBe('#dashboard?at=watch_time')); await waitFor(() => expect(document.querySelector('.dash [data-at=watch_time]')).toHaveFocus(), { timeout: 4000 })
  })
  it.each([[ROBIN, '#admin/downloads?at=app_url', '#admin/system?at=app_url', '#settings/appearance?at=incognito', '#settings/you?at=incognito'], [NOOR, '#settings/downloads?at=quality', '#settings/channels?at=quality', '#rejected', '#rejected'], [ROBIN, '#settings/system?at=log', '#admin/system?at=log', '#library', '#library']])('$name goes on from there, and is not brought back: %s', async (who, from, there, next, end) => {
    await open(who, '#feed'); location.hash = from; await waitFor(() => expect(location.hash).toBe(there)); await waitFor(() => row(there.split('=')[1]!)); location.hash = next; await waitFor(() => expect(location.hash).toBe(end)); await new Promise(r => setTimeout(r, 400)); expect(location.hash).toBe(end)
  })
  it('brings one there, and Back does not return to it', async () => {
    await open(NOOR, '#feed'); const steps = history.length; location.hash = '#settings/downloads?at=quality'; await waitFor(() => expect(location.hash).toBe('#settings/channels?at=quality')); await waitFor(() => expect(row('quality')).toHaveFocus()); expect(history.length).toBe(steps + 1)
  })
  it.each([[ROBIN, '#admin/system?at=door_skin', '#admin/sign-in?at=door_skin', 'door_skin'], [ROBIN, '#settings/system?at=log', '#admin/system?at=log', 'log'], [ROBIN, '#settings/downloads?at=quiet_hours_start', '#admin/downloads?at=quiet_hours_start', 'quiet_hours_start'], [NOOR, '#settings/downloads?at=storage', '#settings/you?at=your_space', 'your_space']])('$name: %s %s', async (who, from, there, at) => {
    await open(who, from); await waitFor(() => expect(location.hash).toBe(there)); await waitFor(() => expect(row(at)).toHaveFocus())
  })
})

describe('alone', () => {
  sameDay()
  it.each(Object.entries(TABS_230))('%s says what it said in 2.3.0', async (tab, was) => {
    await openSettings(tab, ON); await new Promise(r => setTimeout(r, 150)); let now = drawn(screen.getByRole('main'))
    if (tab === 'system') now = [...now.slice(0, now.indexOf('Several people')), ...now.slice(now.indexOf('This UnTube'))]
    // The language came with 4.0.0, above everything else: its section, and the line in the contents.
    if (tab === 'appearance') { const at = now.indexOf('Language'), next = now.indexOf('Theme and colour'); expect(next).toBeGreaterThan(at); expect(at).toBeGreaterThan(0); now.splice(at, next - at); now = now.filter(l => l !== 'Language') }
    // What came since then: the colours of the videos in Expressive, and square corners.
    const since = ({ appearance: 'Colours of your videos', playback: 'Round corners' } as Record<string, string>)[tab]
    if (since) { const at = now.indexOf(since); expect(at).toBeGreaterThan(0); now = now.filter((_, i) => i < at || i > at + 2) }
    if (tab === 'downloads') { const at = now.indexOf('Folder for converting'), next = now.indexOf('Unfinished files are old after'); expect(next).toBeGreaterThan(at); expect(at).toBeGreaterThan(0); now.splice(at, next - at); const token = now.indexOf('Access token for ntfy'), hook = now.indexOf('Webhook address'); expect(token).toBeGreaterThan(0); expect(hook).toBeGreaterThan(token); now.splice(token, hook - token) }
    // Films came with 4.0.0: its three sections, and the three lines in the contents.
    if (tab === 'downloads') { const at = now.indexOf('Folders with films and series'); now.splice(at, now.indexOf('Notifications') - at); const line = now.indexOf('Folders with films and series'); expect(now.splice(line, 3)).toEqual(['Folders with films and series', 'Intros and endings', 'Posters and descriptions']) }
    // What converts, the graphics cards, and watching together came with 4.7.0.
    if (tab === 'system') { const at = now.indexOf('Converting'), next = now.indexOf('yt-dlp'); expect(at).toBeGreaterThan(0); expect(next).toBeGreaterThan(at); now.splice(at, next - at) }
    // Skipping intros came with 4.3.0: its section, and the line in the contents.
    if (tab === 'playback') { const at = now.lastIndexOf('Intros and endings'), next = now.lastIndexOf('Titles and pictures'); expect(next).toBeGreaterThan(at); expect(at).toBeGreaterThan(0); now.splice(at, next - at); now = now.filter(l => l !== 'Intros and endings') }
    // Since 4.9.0 there is a quality for Wi-Fi and one for mobile data, where one quality stood.
    if (tab === 'playback') { const cut = (lines: readonly string[], from: string) => { const at = lines.indexOf(from), next = lines.indexOf('Start by itself'); expect(at).toBeGreaterThan(0); expect(next).toBeGreaterThan(at); return [...lines.slice(0, at), ...lines.slice(next)] }; now = cut(now, 'Automatic quality'); was = cut(was, 'Playback quality') }
    // The time one watched is on the dashboard since 4.3.1, and one of the two addresses of UnTube has another name.
    if (tab === 'playback') { const at = was.indexOf('Watch time'); expect(at).toBeGreaterThan(0); expect(now).not.toContain('Watch time'); was = was.slice(0, at) }
    if (tab === 'downloads') { expect(now).toContain('Address in messages'); now = now.map(l => l.replaceAll('Address in messages', 'Address of UnTube')) }
    // Since 4.7.0 "Skip Shorts" says that Shorts come when it is off.
    if (tab === 'downloads') { const more = ' When this is off, the Shorts of your channels come too.'; expect(now.some(l => l.includes(more))).toBe(true); now = now.map(l => l.replace(more, '')) }
    // Google makes a table of the subscriptions since then, no longer a page.
    if (tab === 'system') { expect(now).toContain('Choose subscriptions.csv'); now = now.map(l => l.replace('subscriptions.csv, with the names of your channels.', 'subscriptions.html.').replace('Choose subscriptions.csv', 'Choose subscriptions.html').replace('[subscriptions.csv]', '[subscriptions.html]')) }
    // A card says when a video came, no longer how often it was watched.
    // A sentence is one text since there is another language, no longer pieces: what counts is what one reads.
    const read = (lines: readonly string[]) => lines.join(' ').replace(/ ([.,])/g, '$1')
    expect(read(now)).toBe(read(was.flatMap(line => line === '1.2K views, 4 days ago' ? [',', '4 days ago'] : [line])))
  })
})

describe('once people sign in', () => {
  const at = (page: string, n: 1 | 2) => HOMES.filter(h => h[n] === page).flatMap(h => h[3].split(' ')), THEMES = ['glass_tint', 'glass_colours', 'glass_strength', 'dot_colours', 'dot_mono']
  const seen = async (who: object, hash: string) => { const s = await open(who, `#${hash}`); await waitFor(() => { if (document.querySelector('.wait')) throw new Error('still loading') }); await new Promise(r => setTimeout(r, 60)); return { s, names: () => rows().filter(n => NAMES.includes(n)).sort() } }
  it.each(['you', 'playback', 'channels', 'tags', 'rules', 'appearance'])('a member finds all of Settings, %s, and nothing of the server', async tab => {
    const { s, names } = await seen({ ...NOOR, may_look: true, films: true }, `settings/${tab}`); await waitFor(() => expect(names()).toEqual(at(`settings/${tab}`, 1).filter(n => !THEMES.includes(n) && n !== 'asked' && n !== 'my_outside').sort())) // "You asked for" is there once something was asked, authentik once an admin turned it on
    expect(within(screen.getByRole('navigation', { name: 'Settings' })).getAllByRole('link').map(a => a.textContent)).toEqual(['You', 'Playback', 'Channels', 'Tags', 'Rules', 'Appearance'])
    const SERVERS = /^\/api\/(admin|backups|export|import$|version|ytdlp|storage\/|settings\/cookies|subtitles\/missing|library)/; expect(s.calls.map(c => c.path).filter(p => SERVERS.test(p))).toEqual([])
  })
  it('a member without Cinema finds nothing about intros', async () => { const { names } = await seen(NOOR, 'settings/playback'); await waitFor(() => expect(names()).toContain('autoplay')); expect(names().filter(n => /intro|ending/.test(n))).toEqual([]) })
  it.each(['storage', 'films', 'downloads', 'sign-in', 'system'])('an admin finds the rest under Admin, %s', async tab => {
    const { names } = await seen(ROBIN, `admin/${tab}`); await waitFor(() => expect(names()).toEqual(at(`admin/${tab}`, 2).sort())); const nav = within(screen.getByRole('navigation', { name: 'Admin' }))
    expect(nav.getAllByRole('link').map(a => a.textContent)).toEqual(['People', 'Requests', 'Storage', 'Cinema', 'Downloads', 'Sign-in', 'System']); expect(nav.getByRole('link', { current: 'page' })).toHaveTextContent(new RegExp(tab === 'films' ? 'Cinema' : tab, 'i')); expect(ADMIN_TABS).toContain(tab)
  })
  it('Settings, Channels goes from getting videos to subscriptions from elsewhere', async () => { await open(NOOR, '#settings/channels'); const h2 = () => within(screen.getByRole('main')).getAllByRole('heading', { level: 2 }).map(h => h.textContent); await waitFor(() => expect(h2().slice(0, 5)).toEqual(['Get videos', 'Cleaning up', 'Channels', 'Skipped videos', 'Subscriptions from elsewhere'])) })
})

describe('the two books of settings', () => {
  it('what is one\'s own is saved for oneself', async () => { const s = await open(ROBIN, '#settings/channels'); await userEvent.click(inRow('smart_retention_protect_liked').getByRole('switch')); await waitFor(() => expect(s.sent('PUT', '/api/settings').map(c => c.body)).toEqual([{ smart_retention_protect_liked: false }])); expect(s.sent('PUT', '/api/admin/settings')).toEqual([]) })
  it('what is the server\'s is saved for everybody', async () => {
    const s = await open(ROBIN, '#admin/downloads'), sw = () => inRow('verify_downloads').getByRole('switch'); await waitFor(sw); expect(sw()).toHaveAttribute('aria-checked', 'true'); await userEvent.click(sw()); expect(sw()).toHaveAttribute('aria-checked', 'false')
    await waitFor(() => expect(s.sent('PUT', '/api/admin/settings').map(c => c.body)).toEqual([{ verify_downloads: false }])); expect(s.sent('PUT', '/api/settings')).toEqual([])
  })
  it('goes back when the server refuses it', async () => {
    await open(ROBIN, '#admin/storage', { 'PUT /api/admin/settings': () => new Error('Disk full') }); const sw = () => inRow('auto_cleanup_parts').getByRole('switch'); await waitFor(sw); await userEvent.click(sw()); expect(await screen.findByRole('alert')).toHaveTextContent('Not saved: Disk full'); expect(sw()).toHaveAttribute('aria-checked', 'true')
  })
  it('hears what another admin changed', async () => {
    let every = 180; const s = await open(ROBIN, '#admin/downloads', { 'GET /api/admin/settings': () => ({ ...part(k => SERVER.includes(k)), check_interval: every }) }), field = () => inRow('check_interval').getByRole('spinbutton'); await waitFor(() => expect(field()).toHaveValue('180 minutes'))
    every = 240; s.lib.topics.value = { ...s.lib.topics.value, settings: 'other' }; await waitFor(() => expect(field()).toHaveValue('240 minutes'))
  })
  it('says when they could not be loaded, and tries again', async () => {
    let up = false; await open(ROBIN, '#admin/system', { 'GET /api/admin/settings': () => up ? part(k => SERVER.includes(k)) : new Error('No') }); expect(await screen.findByText('The settings of the server could not be loaded.')).toBeInTheDocument(); up = true; await press('Try again'); await waitFor(() => row('backup_enabled'))
  })
  it('the server for messages and the webhook stand there, the own phone stands under You', async () => {
    const s = await open(ROBIN, '#admin/system'), type = async (at: string, text: string) => { await userEvent.type(inRow(at).getByRole('textbox'), `${text}{Enter}`) }; await waitFor(() => row('ntfy_server')); expect(document.querySelector('[data-at=ntfy_url]')).toBeNull(); expect(inRow('notifications').getByRole('heading')).toHaveTextContent('Messages about the server')
    await type('ntfy_server', 'https://ntfy.invalid'); await type('webhook_url', 'https://hook.invalid'); await waitFor(() => expect(s.sent('PUT', '/api/admin/settings').map(c => c.body)).toEqual([{ ntfy_server: 'https://ntfy.invalid' }, { webhook_url: 'https://hook.invalid' }])); expect(s.sent('PUT', '/api/settings')).toEqual([]); expect(inRow('notify_test').getByRole('button')).toBeEnabled(); expect(row('notify_test')).toHaveTextContent('Sends a test message to your phone and the webhook.')
  })
})

describe('the playback quality', () => {
  const offered = async (own: object, channel?: object) => { cleanup(); const s = await open(NOOR, '#settings/playback', {}, own); if (channel) await act(async () => { s.lib.channels.value = [channel as never] }); await waitFor(() => row('playback_quality')); return { s, list: inRow('playback_quality').getByRole('combobox') } }
  it('is not better than what is downloaded', async () => {
    expect(await choices((await offered({ quality: '720', highest_quality: '1080' })).list)).toEqual(['Original', '720p', '480p', '360p']); expect(await choices((await offered({ quality: 'best', highest_quality: '480' })).list)).toEqual(['Original', '480p', '360p'])
    expect(await choices((await offered({ quality: 'best', highest_quality: '' })).list)).toEqual(['Original', '1080p', '720p', '480p', '360p']); expect(await choices((await offered({ quality: '480', highest_quality: '720' }, { id: 'a', name: 'A', quality: '2160' })).list)).toEqual(['Original', '720p', '480p', '360p'])
  })
  it('what was chosen before becomes the best there is', async () => { const { list } = await offered({ quality: '720', highest_quality: '720', playback_quality: '1080' }); expect(list).toHaveTextContent('720p') })
})

describe('for everybody', () => {
  it('an admin pauses and checks everything there', async () => {
    const s = await open(ROBIN, '#admin/downloads'); await waitFor(() => row('for_all')); await press('Check all', 'check_all'); await waitFor(() => expect(s.sent('POST', '/api/check-now').map(c => c.body)).toEqual([{ all: true }])); expect(await screen.findByText('Checking the channels of everybody', { selector: '.toast span' })).toBeInTheDocument()
    await userEvent.click(inRow('downloads_paused').getByRole('switch')); await waitFor(() => expect(s.sent('POST', '/api/downloads/pause')).toHaveLength(1))
  })
  it('Shorts and the longest video, once for everybody', async () => {
    const s = await open(ROBIN, '#admin/downloads'); await waitFor(() => row('skip_shorts')); await userEvent.click(inRow('skip_shorts').getByRole('switch')); expect(row('max_video_duration')).toHaveTextContent('Longest video')
    await waitFor(() => expect(s.sent('PUT', '/api/admin/settings')).toHaveLength(1)); expect(Object.keys(s.sent('PUT', '/api/admin/settings')[0]!.body as object)).toEqual(['skip_shorts']); expect(s.sent('PUT', '/api/settings')).toEqual([])
  })
  it('a member does none of that, an admin also for their own channels', async () => {
    await open(NOOR, '#settings/channels'); await waitFor(() => row('get')); expect(rows()).toEqual(expect.arrayContaining(['add_video', 'quality'])); for (const n of ['check_now', 'skip_shorts', 'max_video_duration']) expect(rows()).not.toContain(n)
    expect(screen.queryByRole('button', { name: 'Check now' })).toBeNull(); cleanup(); const s = await open(ROBIN, '#settings/channels'); await press('Check now'); await waitFor(() => expect(s.sent('POST', '/api/check-now').map(c => c.body)).toEqual([undefined])); expect(rows()).not.toContain('skip_shorts')
  })
  it('what YouTube gives nobody stands apart from what somebody skipped', async () => {
    const all = [{ video_id: 'mine', reason: 'longer than 60 min', channel_id: 'a', refused: false }, { video_id: 'members', reason: 'Members only', channel_id: 'a', refused: true }], answers = { 'GET /api/skipped/details': () => all }
    const s = await open(ROBIN, '#admin/downloads', answers); await waitFor(() => expect(row('refused')).toHaveTextContent('Members only')); expect(row('refused')).not.toHaveTextContent('Longer'); expect(inRow('refused').queryByRole('button', { name: 'Allow the long ones' })).toBeNull()
    await press('Try all again', 'refused'); await userEvent.click(within(await screen.findByRole('dialog', { name: 'Try all of these again?' })).getByRole('button', { name: 'Try all again' })); await waitFor(() => expect(s.sent('POST', '/api/skipped/clear').map(c => c.body)).toEqual([{ of: 'nobody' }]))
    location.hash = '#settings/channels'; await waitFor(() => expect(row('skipped')).toHaveTextContent('Longer than 60 min')); expect(row('skipped')).not.toHaveTextContent('Members'); await press('Allow the long ones', 'skipped'); await waitFor(() => expect(s.sent('POST', '/api/skipped/unskip-duration').map(c => c.body)).toEqual([{ of: 'me' }]))
  })
})

describe('quality', () => {
  it('goes up to the highest there is for this person', async () => { await open(NOOR, '#settings/channels'); expect(await choices(inRow('quality').getByRole('combobox'))).toEqual(['360p', '480p', '720p', '1080p']) })
  it('has all of them without a highest one', async () => { await open(NOOR, '#settings/channels', {}, { highest_quality: '' }); expect(await choices(inRow('quality').getByRole('combobox'))).toHaveLength(7) })
  it('shows what one really gets when more was chosen before', async () => { await open(NOOR, '#settings/channels', {}, { quality: 'best' }); expect(inRow('quality').getByRole('combobox')).toHaveTextContent('1080p') })
  it('an admin chooses the highest, or none', async () => { await open(ROBIN, '#admin/downloads'); await waitFor(() => row('highest_quality')); const list = inRow('highest_quality').getByRole('combobox'); expect(list).toHaveTextContent('1080p'); expect(await choices(list)).toEqual(['360p', '480p', '720p', '1080p', '1440p', '4K', 'No limit']) })
})

describe('the options of one channel', () => {
  const shown = async (who: object) => { const s = await open(who, '#settings/channels?at=a'); await waitFor(() => expect(document.querySelector('.chan-more')).not.toBeNull()); return { s, names: [...document.querySelectorAll('.chan-more strong')].map(e => e.textContent!) } }
  it('a member has all but what only an admin may set', async () => { const { names } = await shown(NOOR); expect(names).toEqual(Object.entries(CHANNEL_ITEMS).filter(([n]) => !['rate_limit_kbps', 'url', 'max_video_duration', 'skip_shorts'].includes(n)).map(([, i]) => i.title)) })
  it('an admin has all', async () => { const { names } = await shown(ROBIN); expect(names).toEqual(Object.entries(CHANNEL_ITEMS).filter(([n]) => n !== 'skip_shorts').map(([, i]) => i.title)) })
  it('its Shorts, once they are not skipped for everybody', async () => {
    const s = await open(NOOR, '#settings/channels?at=a', {}, { skip_shorts: false }); const flip = await screen.findByRole('switch', { name: 'Skip Shorts' }); expect(flip).not.toBeChecked(); await userEvent.click(flip); await waitFor(() => expect(s.sent('PUT', '/api/channels/a').map(c => c.body)).toEqual([{ skip_shorts: true }]))
    expect([true, false].map(shorts => search('skip shorts', { several: true, admin: false, shorts }, []).map(h => h.key).filter(k => k.startsWith('of ')))).toEqual([['of skip_shorts'], []])
  })
  it('follow the ones above, up to the highest quality', async () => { await shown(NOOR); const list = within(document.querySelector<HTMLElement>('.chan-more')!).getByRole('combobox', { name: 'Quality' }); expect(await choices(list)).toEqual(['As for all channels (720p)', '360p', '480p', '720p', '1080p']) })
})

describe('Find a setting', () => {
  const find = (q: string, admin: boolean) => search(q, { several: true, admin }, []).map(h => `${h.where}: ${h.title}`)
  it('Admin, Cinema is found by what is in it', () => { for (const q of ['cinema', 'films', 'series']) expect(find(q, true), q).toContain('Admin, Cinema: Cinema'); expect(find('films', false).filter(h => h.startsWith('Admin'))).toEqual([]) })
  it('shows what this person can open, and where it is', () => {
    expect(find('quality', false)).toContain('Channels: Quality'); expect(find('quality', false)).not.toContain('Admin, Downloads: Highest quality'); expect(find('quality', true)).toContain('Admin, Downloads: Highest quality'); expect(find('backup', false)).toEqual(['You: Take it along'])
    expect(find('backup', true)).toContain('Admin, System: Backups'); expect(find('several', true)).toEqual(['Admin, Storage: Videos that several people have']); expect(find('speed limit', false)).toEqual([]); expect(find('speed limit', true)).toEqual(['Admin, Downloads: Speed limit', 'Channels: Speed limit, for one channel']); expect(find('people', true)).toContain('Admin, People: People')
  })
  it('goes there from Settings', async () => { await open(ROBIN, '#settings/you'); await userEvent.type(screen.getByRole('textbox', { name: 'Find a setting' }), 'quiet hours'); await waitFor(() => expect(document.querySelector('.hits')).toHaveTextContent('Admin, Downloads')); await userEvent.keyboard('{Enter}'); await waitFor(() => expect(location.hash).toBe('#admin/downloads?at=quiet_hours_enabled')); await waitFor(() => expect(row('quiet_hours_enabled')).toHaveFocus()) })
  it('stands on the admin pages too, and leads back', async () => { await open(ROBIN, '#admin/people'); await userEvent.type(screen.getByRole('textbox', { name: 'Find a setting' }), 'skip shorts'); fireEvent.click(await within(document.querySelector<HTMLElement>('main')!).findByRole('link', { name: /Skip Shorts/ })); await waitFor(() => expect(location.hash).toBe('#admin/downloads?at=skip_shorts')); await waitFor(() => expect(row('skip_shorts')).toHaveFocus()) })
  it('stands there on a phone as well', async () => {
    await open(ROBIN, '#admin/people', {}, {}, true); await userEvent.type(screen.getByRole('textbox', { name: 'Find a setting' }), 'quiet hours'); await waitFor(() => expect(document.querySelector('.hits')).toHaveTextContent('Downloads')); await userEvent.keyboard('{Enter}'); await waitFor(() => expect(location.hash).toBe('#admin/downloads?at=quiet_hours_enabled'))
  })
  it('a member who follows a link to the admin pages comes to the feed', async () => { await open(NOOR, '#admin/system'); await waitFor(() => expect(location.hash).toBe('#feed')) })
})

describe('putting a backup back', () => {
  const now = new Date().toISOString(), HAS = { 'GET /api/backups': () => [{ name: 'db-20261222-023000-daily.sqlite', size: 1024, created_at: now }] }
  const restore = async () => { await userEvent.click(await screen.findByRole('button', { name: /^Options for the backup/ })); await userEvent.click(within(await screen.findByRole('menu')).getByText('Restore')); await userEvent.click(within(await screen.findByRole('dialog', { name: 'Restore this backup?' })).getByRole('button', { name: 'Restore' })) }
  const watch = async () => { const { page } = await import('../src/pages/settings/restart'); page.reload = vi.fn(); return page.reload }
  it('asks when nobody signs in in it, and says what that means', async () => {
    const s = await open(ROBIN, '#admin/system', { ...HAS, 'POST /api/backups/restore': c => (c.body as { confirm?: string }).confirm ? { ok: true } : refuse(409, { error: 'In this backup nobody signs in.', ask: 'nobody-signs-in' }) }); await restore()
    const d = () => screen.findByRole('dialog', { name: 'Nobody signs in in this backup' }); expect(await d()).toHaveTextContent(/everybody who can open UnTube is the admin/); await userEvent.click(within(await d()).getByRole('button', { name: 'Cancel' })); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); expect(screen.queryByRole('alert')).toBeNull()
    await restore(); await userEvent.click(within(await d()).getByRole('button', { name: 'Restore anyway' })); expect(await screen.findByRole('dialog', { name: 'UnTube is restarting' })).toBeInTheDocument()
    expect(s.sent('POST', '/api/backups/restore').map(c => c.body)).toEqual([{ name: 'db-20261222-023000-daily.sqlite' }, { name: 'db-20261222-023000-daily.sqlite' }, { name: 'db-20261222-023000-daily.sqlite', confirm: 'nobody-signs-in' }])
  })
  it('ends at the door: the new server knows this device no longer, and that is an answer', async () => {
    let state: 'in' | 'old' | 'away' | 'new' = 'in'; const out = () => refuse(401, { error: 'Sign in first.', door: 'sign-in' }), answer: Answer = () => state === 'away' ? refuse(502, {}) : out()
    const s = await open(ROBIN, '#admin/system', { ...HAS, 'GET /api/backups': () => state === 'in' ? HAS['GET /api/backups']() : answer({} as never), 'POST /api/backups/restore': () => { state = 'old'; return { ok: true } }, 'GET /api/version': () => state === 'in' ? { app: '3', schema: 8, uptime_seconds: 5 } : answer({} as never) }), reload = await watch(); await restore()
    // The old server refuses this device already. The page waits all the same.
    expect(await screen.findByRole('dialog', { name: 'UnTube is restarting' })).toBeInTheDocument(); await new Promise(r => setTimeout(r, 1300)); expect(reload).not.toHaveBeenCalled(); expect(document.querySelector('.door')).toBeNull(); expect(s.sent('GET', '/api/version').length).toBeGreaterThan(1)
    state = 'away'; await new Promise(r => setTimeout(r, 1100)); expect(reload).not.toHaveBeenCalled(); state = 'new'; await waitFor(() => expect(reload).toHaveBeenCalledTimes(1), { timeout: 3000 })
  }, 10000)
})
