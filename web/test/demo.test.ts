import { beforeEach, describe, expect, test } from 'vitest'
import { demo, type Demo } from '../demo/server'
import type { Base } from '../demo/world'

const table = (columns: string, ...rows: unknown[][]) => ({ columns: columns.split(' '), rows })
/** Recorded at noon on a Wednesday; the visitor comes 40 days and a bit later. */
const AT = '2026-12-02T12:00:00.000Z', NOW = Date.parse('2027-01-11T15:30:00Z')
const iso = (hours: number) => new Date(Date.parse(AT) - hours * 3600e3).toISOString().replace('Z', '000+00:00'), day = (days: number) => iso(days * 24).slice(0, 10).replaceAll('-', '')
const ids = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6']
const settings = { new_badge_days: 2, feed_filter: 'All', volume: 1, language: 'auto', bin_days: 7 }
const channel = (id: string, name: string) => ({ id, name, thumbnail: '', in_feed: true, latest_upload: '', keep_last_n: 0, max_storage_gb: 0 })
const base: Base = {
  at: AT, pictures: {},
  tables: {
    people: table('id name role shape tint photo', [1, 'Robin', 'admin', '', 0, 0], [3, 'Sam', 'member', '', 0, 0], [4, 'Finn', 'child', 'sun', 6, 0]),
    channels: table('id name thumbnail subscriber_count', ['A', 'Boats', '', 12], ['B', 'Trains', '', 9]),
    videos: table('id title description channel_id channel_name duration upload_date view_count like_count thumbnail file_path height codec size',
      ...ids.map((id, i) => [id, ['The keel', 'Night train', 'An old mast', 'Slow line', 'A sail', 'Gone'][i], 'About it', i % 2 ? 'B' : 'A', i % 2 ? 'Trains' : 'Boats', 100, day(i), 100 * i, i, '', id === 'v6' ? '' : `x/${id}.mp4`, 1080, 'h264', 1000])),
    library: table('person video state was channel placed since sent_by note sent_at wrapped',
      ...ids.map((id, i) => [1, id, id === 'v6' ? 'removed' : 'active', '', i % 2 ? 'B' : 'A', iso(i * 24 + 1), iso(i * 24 + 1), id === 'v5' ? 3 : null, id === 'v5' ? 'Look!' : '', id === 'v5' ? iso(1) : '', 0]),
      [3, 'v1', 'active', '', 'A', iso(1), iso(1), null, '', '', 0], ...ids.slice(0, 4).map((id, i) => [4, id, 'active', '', i % 2 ? 'B' : 'A', iso(i * 24 + 1), iso(i * 24 + 1), null, '', '', 0])),
    subscriptions: table('person channel in_feed', [1, 'A', 1], [1, 'B', 1], [4, 'A', 1], [4, 'B', 1]),
    watch_progress: table('person video_id time updated_at', [1, 'v2', 40, iso(3)], [1, 'v3', 99, iso(5)], [4, 'v2', 30, iso(4)]), watch_later: table('person video_id bucket scheduled_at', [1, 'v4', 'today', iso(1)]),
    seen_videos: table('person video_id'), playlists: table('id person name description created_at updated_at', ['p1', 1, 'Evenings', '', iso(9), iso(9)]),
    playlist_videos: table('playlist_id video_id position added_at', ['p1', 'v3', 0, iso(9)], ['p1', 'v1', 1, iso(9)]), playlist_films: table('playlist film position added_at'),
    films: table('id folder kind name year title says age poster backdrop', [1, 'films', 'film', 'The Ferry', 2024, 'The Ferry', '{"text":{"en":"A boat."},"genres":["Drama"],"minutes":80}', 6, 'ferry.jpg', 'boat-wide.jpg'],
      [2, 'series', 'series', 'Bram', 2020, 'Bram', '{"text":{"en":"He digs."},"genres":["Family"]}', 0, 'bram.jpg', 'plant-wide.jpg']),
    film_videos: table('id film season part episode until name changed added says quality seconds', ['f1', 1, null, '', 0, 0, '', 1, iso(20), '{}', 1080, 164], ['f2', 2, 1, '', 1, 1, 'Dig', 1, iso(20), '{"title":"Dig","minutes":11}', 1080, 74],
      ['f3', 2, 1, '', 2, 2, 'Dig on', 1, iso(20), '{"title":"Dig on","minutes":11}', 1080, 74]),
    film_folders: table('name kind shown', ['films', 'films', null], ['series', 'series', null]), film_progress: table('person video time duration seen at quiet', [1, 'f2', 0, 74, iso(30), iso(30), 0]), kid_films: table('child film star at', [4, 2, 0, iso(30)]),
    shelves: table('id person name drawing tint photo'), shelf_videos: table('shelf video'), watch_stats: table('person date seconds_watched'), games: table('person game open off', [4, 'puzzle', 3, 0]), drawings: table('id person made'),
    game_days: table('person game date seconds levels', [4, 'puzzle', '2026-12-01', 60, 1]), game_signs: table('person sign skill recent times at'), requests: table('id person kind subject facts made answer answered answered_by'),
  },
  said: {
    1: {
      '/api/me': { id: 1, name: 'Robin', role: 'admin', shape: '', tint: 0, photo: 0, pin: 4, language: 'auto', shared: false, others: [], children: [] }, '/api/channels?latest=1': [channel('A', 'Boats'), channel('B', 'Trains')], '/api/settings': settings,
      '/api/watch-stats': { today: 10, this_week: 10, this_month: 10, all_time: 10 }, '/api/activity': [{ id: 1, ts: iso(2), message: 'x' }, { id: 2, ts: iso(3), message: 'y' }], '/api/admin/settings': { max_concurrent: 1 }, '/api/tags': [{ id: 1, name: 'Sea', color: '#fff' }],
      '/api/children/4': { id: 4, name: 'Finn', school: 60, weekend: 60, opens: '', closes: '', finish: true, may_ask: true, look: 'younger', language: 'nl', aloud: true, games: true, games_time: 'together', games_minutes: 30, games_grow: true, games_aloud: true, games_sounds: true, films_over: 'tomorrow', wraps: true,
        leave_digits: 0, channels: [{ ...channel('A', 'Boats'), how: 'all' }, { ...channel('B', 'Trains'), how: 'all' }], guardians: [{ id: 1, name: 'Robin', called: '' }], could: [], space: { full: false, most: 0, used: 1 },
        play: { games: { puzzle: { level: 3, on: true }, counting: { level: 1, on: true } }, drawings: 0, left: 1, played: 0 } },
      '/api/door': { on: true, at: 'in', admin: 'Robin', shared: false, always: null, people: [] },
    },
    3: { '/api/me': { id: 3, name: 'Sam', role: 'member', others: [], children: [] }, '/api/channels?latest=1': [channel('A', 'Boats')], '/api/settings': settings },
  },
}

let now = NOW, d: Demo
beforeEach(() => { now = NOW; d = demo(structuredClone(base), { now: () => now, language: () => 'en' }) })
/* eslint-disable @typescript-eslint/no-explicit-any */
const get = (path: string): any => { const r = d.answer('GET', path); expect(r.status, `${path} ${JSON.stringify(r.body)}`).toBe(200); return r.body }
const send = (method: string, path: string, body?: unknown): any => { const r = d.answer(method, path, body); expect(r.status, `${path} ${JSON.stringify(r.body)}`).toBeLessThan(300); return r.body }
const feed = (q = '') => get(`/api/feed?${q}`).videos.map((v: { id: string }) => v.id)

describe('the lists', () => {
  test('are as the server gives them: the newest first, and what somebody sent apart', () => {
    expect(feed()).toEqual(['v1', 'v2', 'v3', 'v4', 'v6'])
    expect(feed('ghosts=0')).toEqual(['v1', 'v2', 'v3', 'v4'])
    expect(get('/api/feed?list=sent').videos[0]).toMatchObject({ id: 'v5', note: 'Look!', from: { name: 'Sam' } })
    expect(feed('list=continue')).toEqual(['v2'])
    expect(feed('list=later')).toEqual(['v4'])
    expect(feed('list=playlist:p1')).toEqual(['v3', 'v1'])
    expect(feed('q=TRAIN&sort=views')).toEqual(['v6', 'v4', 'v2'])
    expect(feed('filter=In+progress')).toEqual(['v2'])
    expect(get('/api/feed?per_page=2&page=2')).toMatchObject({ total: 5, ghosts: 1, page: 2, pages: 3, videos: [{ id: 'v3', watched: true }, { id: 'v4' }] })
  })
  test('what a channel has on YouTube comes a page at a time, and nothing in it is a Short', () => {
    const id = get('/api/channels')[0].id, all = get(`/api/channels/${id}/browse?max=60`).map((v: { id: string }) => v.id)
    expect(all.length).toBeGreaterThan(1); expect(get(`/api/channels/${id}/browse?max=60`)[0]).toMatchObject({ short: false })
    expect(get(`/api/channels/${id}/browse?max=60&from=1`).map((v: { id: string }) => v.id)).toEqual(all.slice(1))
    expect(get(`/api/channels/${id}/browse?max=24&shorts=1`)).toEqual([])
  })
  test('what came an hour before the recording came an hour before the visit', () => {
    expect(Date.parse(get('/api/watch/v1').downloaded_at)).toBe(NOW - 3600e3)
    expect(get('/api/watch/v1')).toMatchObject({ upload_date: '20270111', fresh: true, description: 'About it', playlists: ['p1'] })
    expect(feed('filter=Today&tz=0&day=20270111')).toEqual(['v1'])
    expect(get('/api/activity?limit=1')).toHaveLength(1)
  })
  test('watching, setting aside and removing change them, and say which list to load again', () => {
    const before = get('/api/changes')
    send('PUT', '/api/progress/v1', { time: 50 })
    expect(feed('list=continue')).toEqual(['v1', 'v2'])
    const after = get('/api/changes')
    expect(Object.keys(before.topics).filter(t => before.topics[t] !== after.topics[t])).toEqual(['progress'])
    send('POST', '/api/seen', { video_id: 'v1' }); expect(get('/api/changes').counts.new).toEqual({ B: 1 })
    send('POST', '/api/watch-later', { video_id: 'v1', bucket: 'today' }); expect(feed('list=later')).toEqual(['v4', 'v1'])
    send('POST', '/api/videos/v1/archive'); expect(feed('list=rejected')).toEqual(['v1']); expect(feed()).not.toContain('v1')
    send('POST', '/api/videos/v1/restore'); expect(feed()).toContain('v1')
    expect(get('/api/videos/v1/kept')).toEqual({ days: 7, others: true })
    send('DELETE', '/api/videos/v1'); expect(get('/api/watch/v1')).toMatchObject({ ghost: true, there: true, time: 0 })
    expect(send('POST', '/api/videos/v1/restore')).toMatchObject({ there: true })
    send('POST', '/api/videos/v6/remove'); expect(feed()).not.toContain('v6')
    expect(send('POST', '/api/feed/watched', {})).toBeTruthy(); expect(feed('filter=Unwatched&ghosts=0')).toEqual(['v5'])
    send('DELETE', '/api/sent/v5'); expect(feed()).toContain('v5')
  })
  test('playlists', () => {
    const { id } = send('POST', '/api/playlists', { name: 'New one' })
    send('POST', `/api/playlists/${id}/videos`, { video_ids: ['v1', 'v2', 'f1'] })
    expect(get('/api/playlists')[0]).toMatchObject({ id, video_count: 3 })
    expect(get(`/api/feed?list=playlist:${id}`).videos[2]).toMatchObject({ id: 'f1', title: 'The Ferry', film: { kind: 'film' } })
    send('PUT', `/api/playlists/${id}/reorder`, { order: ['f1', 'v2', 'v1'] }); expect(feed(`list=playlist:${id}`)).toEqual(['f1', 'v2', 'v1'])
    send('DELETE', `/api/playlists/${id}/videos/v2`); expect(get('/api/playlists/for-video/v2')).toEqual([])
    send('DELETE', `/api/playlists/${id}`); expect(get('/api/playlists')).toHaveLength(1)
  })
})

describe('one can look around', () => {
  test('settings are kept, also those of an admin, and the others stay', () => {
    const before = get('/api/changes').topics
    expect(send('PUT', '/api/settings', { feed_filter: 'New' })).toMatchObject({ feed_filter: 'New', new_badge_days: 2 })
    expect(get('/api/settings').feed_filter).toBe('New'); expect(get('/api/changes').topics.settings).not.toBe(before.settings)
    expect(send('PUT', '/api/admin/settings', { max_concurrent: 3 })).toEqual({ max_concurrent: 3 })
  })
  test('a link to watch along has nothing in its way, as there is none, and nobody is asked', () => { expect(get('/api/together/way')).toEqual({ links: 'unknown', at: '' }); expect(get('/api/changes').together).toEqual([]) })
  test('a channel of a child has what is set for it, for as long as the child has it', () => {
    const [boats] = get('/api/children/4').channels.filter((c: { id: string }) => c.id === 'A'), of = (c: object) => ['keep_last_n', 'max_storage_gb', 'skip_shorts'].filter(k => k in c)
    send('DELETE', '/api/children/4/channels/A'); expect(of(get('/api/children/4').channels.find((c: { id: string }) => c.id === 'A'))).toEqual([])
    send('PUT', '/api/children/4/channels/A', { how: 'all' })
    expect(boats.how).toBe('all'); expect(get('/api/children/4').channels.find((c: { id: string }) => c.id === 'A')).toMatchObject({ how: 'all', keep_last_n: 0, max_storage_gb: 0, skip_shorts: false })
  })
  test('what needs a server says so in the language of who asks, and nothing breaks', () => {
    for (const [m, p] of [['POST', '/api/channels'], ['POST', '/api/downloads/oneoff'], ['POST', '/api/backups'], ['POST', '/api/app/restart'], ['POST', '/api/nobody/knows'], ['DELETE', '/api/what/ever'], ['POST', '/api/together']] as const) {
      const r = d.answer(m, p, {}); expect(r.status, p).toBe(409); expect((r.body as { error: string }).error).toMatch(/demo/)
    }
    expect(demo(structuredClone(base), { now: () => now, language: () => 'nl' }).answer('POST', '/api/channels', {}).body).toMatchObject({ error: expect.stringMatching(/server/) })
    expect(d.answer('GET', '/api/nobody/knows').status).toBe(404)
  })
  test('the graphics chip is at work, and pictures of a film stand along its line', () => {
    const { points, n } = get('/api/now/card'); expect(points).toHaveLength(64); expect(points.every(([all, own]: [number, number]) => all >= own && own >= 0 && all <= 100)).toBe(true); expect(points.some(([, own]: [number, number]) => own > 20)).toBe(true); expect(n).toBe(Math.floor(NOW / 2000))
    expect(get('/api/films/f1/board')).toMatchObject({ more: false, cols: 5, tile_w: 160, tile_h: 90 })
  })
  test('a member sees nothing of an admin', () => {
    send('POST', '/api/door/open', { person: 3 })
    expect(d.answer('GET', '/api/admin/settings').status).toBe(403); expect(d.answer('GET', '/api/films/home').status).toBe(403)
    expect(feed()).toEqual(['v1'])
  })
  test('it goes on where it was after the page is loaded again', () => {
    send('PUT', '/api/progress/v1', { time: 50 }); send('PUT', '/api/settings', { feed_filter: 'New' })
    const kept = JSON.parse(JSON.stringify(d.state()))
    now += 3600e3; d = demo(structuredClone(base), { now: () => now, language: () => 'en', state: kept })
    expect(feed('list=continue')).toEqual(['v1', 'v2']); expect(get('/api/settings').feed_filter).toBe('New')
    expect(Date.parse(get('/api/watch/v1').downloaded_at)).toBe(NOW - 3600e3)
  })
})

describe('a child', () => {
  beforeEach(() => { send('POST', '/api/door/open', { person: 4 }) })
  test('has what it began in front, then of each channel in turn, and knows nothing of the others', () => {
    expect(get('/api/me')).toMatchObject({ name: 'Finn', role: 'child', language: 'nl' })
    expect(get('/api/kids').videos.map((v: { id: string }) => v.id)).toEqual(['v2', 'v1', 'v4', 'v3'])
    expect(get('/api/kids').channels.map((c: { name: string }) => c.name)).toEqual(['TV', 'Boats', 'Trains'])
    expect(get('/api/kids').who).toEqual({ id: 4, name: 'Finn', role: 'child', shape: 'sun', tint: 6, photo: 0 })
    expect(get('/api/kids/videos?channel=cinema-tv')).toMatchObject([{ id: 'cinema-tv-2', series: true, many: 2 }])
    expect(get('/api/kids/videos?channel=cinema-tv-2').map((v: { title: string }) => v.title)).toEqual(['Dig', 'Dig on'])
    expect(d.answer('GET', '/api/feed').status).toBe(403)
  })
  test('watching takes of its time, and a grown-up gives more or says that it is enough', () => {
    const { time, sign } = get('/api/kids/now?video=v1')
    expect(time).toMatchObject({ left: 3600, most: 3600, part: 'day' })
    for (let i = 0; i < 60; i++) send('POST', '/api/kids/playing', { video: 'v1', time: i, seconds: 60 })
    expect(get('/api/kids/now?video=v1')).toMatchObject({ goes_on: true, time: { left: 0, part: 'night', why: 'minutes' } }); expect(get('/api/kids/now').sign).not.toBe(sign)
    expect(get('/api/kids').videos).toEqual([]); expect(get('/api/kids').asks.time).toBe('may')
    expect(send('POST', '/api/kids/ask', { time: true }).asks.time).toBe('asked')
    send('POST', '/api/kids/leave', { pin: '1234' }); send('POST', '/api/door/open', { person: 1 })
    const [wish] = get('/api/children/wishes').waiting; expect(wish).toMatchObject({ kind: 'time', who: { name: 'Finn' }, watched: 3600 }); expect(get('/api/changes').counts.wishes).toEqual({ 4: 1 })
    expect(send('POST', `/api/children/wishes/${wish.id}`, { answer: 'more', minutes: 15 })).toEqual({ done: true })
    expect(get('/api/children/4').time.left).toBe(900); expect(get('/api/children/wishes')).toMatchObject({ waiting: [], answered: [{ answer: 'more', minutes: 15, by: { name: 'Robin' } }] })
    expect(send('POST', '/api/children/4/stop').time).toMatchObject({ left: 0, why: 'stopped' })
    expect(send('POST', '/api/children/4/reset').time.left).toBe(3600)
  })
  test('a level that a grown-up sets lets go of what the child had left in the middle', () => {
    const left = (level: number) => { send('POST', '/api/door/open', { person: 4 }); send('PUT', '/api/kids/games/puzzle/saved', { level, state: { a: 1 } }); send('PUT', '/api/kids/games/sheet/saved', { level: 1, state: {} }); expect(Object.keys(get('/api/kids/games/saved').saved).sort()).toEqual(['puzzle', 'sheet']); send('POST', '/api/kids/leave', { pin: '0000' }); send('POST', '/api/door/open', { person: 1 }) }
    const now = () => { send('POST', '/api/door/open', { person: 4 }); const s = Object.keys(get('/api/kids/games/saved').saved); send('POST', '/api/kids/leave', { pin: '0000' }); send('POST', '/api/door/open', { person: 1 }); return s }
    left(3); expect(send('PUT', '/api/children/4/games/puzzle', { level: 2 }).play.games.puzzle.level).toBe(2); expect(now()).toEqual(['sheet'])
    left(2); expect(send('PUT', '/api/children/4/games', { level: 5 }).play.games.puzzle.level).toBe(5); expect(now()).toEqual(['sheet'])
  })
  test('a finished level opens the next, and who looks after it sees how it goes', () => {
    expect(get('/api/kids').games.open).toEqual({ puzzle: 3, counting: 1 })
    expect(get('/api/me').wears).toBeUndefined(); send('PUT', '/api/kids/me', { shape: 'c4', tint: 2, wears: 'crown//ball' }); expect(get('/api/me')).toMatchObject({ name: 'Finn', shape: 'c4', tint: 2, wears: 'crown//ball' })
    send('PUT', '/api/kids/me', { shape: 'c4', tint: 2 }); expect(get('/api/me').wears).toBe('crown//ball'); send('PUT', '/api/kids/me', { shape: 'sun', tint: 6, wears: '//' }); expect(get('/api/me').wears).toBeUndefined()
    expect(send('POST', '/api/kids/games/puzzle', { level: 3 }).games.open.puzzle).toBe(4)
    send('POST', '/api/kids/games/puzzle', { level: 1 }); expect(get('/api/kids').games.open.puzzle).toBe(4)
    expect(get('/api/kids/games/saved')).toEqual({ saved: {} }); send('PUT', '/api/kids/games/puzzle/saved', { level: 4, state: { a: 1 } }); expect(get('/api/kids/games/saved')).toEqual({ saved: { puzzle: { level: 4, state: { a: 1 } } } }); send('DELETE', '/api/kids/games/puzzle/saved'); expect(get('/api/kids/games/saved')).toEqual({ saved: {} }); send('PUT', '/api/kids/games/sheet/saved', { level: 1, state: {} }); expect(get('/api/kids/games/saved')).toEqual({ saved: { sheet: { level: 1, state: {} } } }); send('DELETE', '/api/kids/games/sheet/saved')
    send('POST', '/api/kids/games/playing', { seconds: 30, game: 'puzzle' }); send('POST', '/api/kids/games/signs', { signs: [['a', 'know', true], ['a', 'know', false]] })
    expect(send('POST', '/api/kids/drawings', { picture: 'data:image/jpeg;base64,AA' }).drawings).toHaveLength(1)
    send('PUT', '/api/kids/videos/v4/star'); expect(get('/api/kids/videos?stars=1').map((v: { id: string }) => v.id)).toEqual(['v4'])
    send('POST', '/api/kids/leave', { pin: '0000' }); expect(d.answer('GET', '/api/me')).toMatchObject({ status: 401, body: { door: 'who' } })
    send('POST', '/api/door/open', { person: 1 })
    expect(get('/api/children/4/games/how')).toMatchObject({ days: 28, games: { puzzle: { seconds: 90, levels: 3 } }, signs: [{ sign: 'a', skill: 'know', recent: '10', times: 2 }] })
    const all = get('/api/children/4/puzzle').pictures as { id: string; chosen: boolean; thumbnail: string }[]; expect(all.length).toBeGreaterThan(1); expect(all.some(p => p.chosen)).toBe(false)
    expect(send('PUT', '/api/children/4/puzzle', { videos: [all[1]!.id] }).pictures.filter((p: { chosen: boolean }) => p.chosen)).toMatchObject([{ id: all[1]!.id }])
    expect(send('PUT', '/api/children/4/games/puzzle', { on: false }).play.games.puzzle).toEqual({ level: 4, on: false })
    expect(send('PUT', '/api/children/4', { language: 'en' }).language).toBe('en')
    expect(send('DELETE', '/api/children/4/channels/B').channels[1].how).toBe('no')
    send('POST', '/api/children/4/videos', { video: 'v5' }); expect(get('/api/children/4').present).toMatchObject([{ id: 'v5' }])
    send('POST', '/api/door/open', { person: 4 })
    expect(get('/api/kids')).toMatchObject({ language: 'en', present: { videos: 1, from: ['Robin'] } }); expect(get('/api/kids').videos.map((v: { id: string }) => v.id)).toEqual(['v1', 'v3'])
    expect(send('POST', '/api/kids/present').films).toMatchObject([{ id: 'v5', sent: { name: 'Robin' } }])
  })
})

describe('Cinema', () => {
  test('goes on with the next episode, and remembers where one was', () => {
    expect(get('/api/films/home').going).toMatchObject([{ id: 'f3', name: 'Bram', time: 0 }])
    send('PUT', '/api/films/f1/progress', { time: 60, duration: 164 })
    expect(get('/api/films/home').going.map((c: { id: string }) => c.id)).toEqual(['f1', 'f3'])
    expect(get('/api/films/f1')).toMatchObject({ box: 'mp4', time: 60, title: 'The Ferry', sizes: [], copies: false }); expect(get('/api/films/f2')).toMatchObject({ series: 'Bram', next: { id: 'f3' } })
    expect(get('/api/films/titles')).toMatchObject([{ title: 'The Ferry', begun: true, seen: false, minutes: 80 }]); expect(get('/api/films/title/2')).toMatchObject({ left: 1, begun: true, go: { id: 'f3' }, children: [{ name: 'Finn', on: true }] })
    send('PUT', '/api/films/seen', { videos: ['f3'], on: true }); expect(get('/api/films/titles?kind=series')[0]).toMatchObject({ seen: true, left: 0 })
    expect(get('/api/films/find?q=ferr').titles).toMatchObject([{ id: 1, plays: ['f1'] }]); expect(get('/api/films/any').title).toBe('The Ferry')
    send('PUT', '/api/children/4/films/2', { on: false }); expect(get('/api/children/4').films.given).toBe(0)
  })
})
