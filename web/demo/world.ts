/** What the demo knows: the made-up library as it was recorded (e2e/demo/record.mjs), brought to today, and what this visitor changed in it. */

interface Table { columns: string[]; rows: unknown[][] }
export interface Base { at: string; tables: Record<string, Table>; /** By person and address. */ said: Record<string, Record<string, unknown>>; /** The file of every picture. */ pictures: Record<string, string> }

export interface Card { id: number; name: string; role: 'admin' | 'member' | 'child'; shape: string; tint: number; photo: number; wears?: string }
export interface Fact { id: string; title: string; description: string; channel_id: string; channel_name: string; duration: number; upload_date: string; view_count: number; like_count: number; thumbnail: string; file_path: string; height: number; codec: string; size: number }
export interface Line { state: string; was: string; channel: string; placed: string; since: string; sent_by: number | null; note: string; sent_at: string; wrapped: number }
export interface List { id: string; person: number; name: string; description: string; created_at: string; updated_at: string; /** In their order; `film`: of Cinema. */ videos: { id: string; film?: true }[] }
export interface Title { id: number; folder: string; kind: 'film' | 'series'; name: string; year: number | null; title: string; says: { text?: Record<string, string>; genres?: string[]; minutes?: number; from?: number }; age: number | null; poster: string; backdrop: string }
export interface Part { id: string; film: number; season: number | null; part: string; episode: number; until: number; name: string; changed: number; added: string; says: { title?: string; text?: string; minutes?: number }; quality: number; seconds: number }
export interface Place { time: number; duration: number; seen: string; at: string; quiet: number }
export interface Wish { id: number; person: number; kind: 'time' | 'subject' | 'words'; subject: string; facts: Record<string, unknown>; made: string; answer: string; answered: string; by: number | null }
export interface Sign { sign: string; skill: string; recent: string; times: number; at: string }
export interface Shelf { id: number; name: string; drawing: string; tint: number; photo: number; videos: string[] }
export interface Kid {
  /** As its page has them: the minutes, the hours, the language and so on. */ set: Record<string, unknown>
  channels: { id: string; name: string; thumbnail: string; how: string; keep_last_n?: number; max_storage_gb?: number; skip_shorts?: boolean }[]; called: Record<string, string>
  /** Seconds of each day. */ watched: Record<string, number>; played: Record<string, number>
  day: string; extra: number; until: string; stopped: boolean; before: [number, number]; last: { video: string; at: string; rest: number }
  games: Record<string, { level: number; on: boolean }>; days: Record<string, Record<string, [number, number]>>; signs: Sign[]; drawings: { id: number; made: string; picture: string }[]; shelves: Shelf[]; /** Seconds for games alone, of `day`. */ more?: number; /** Where it left its games. */ saves?: Record<string, { level: number; state: object }>
  films: Record<string, { star: number; at: string }>; /** The videos of which a grown-up chose the picture for the puzzle. */ puzzle?: string[]
}
export interface State {
  /** When this visit began: the library is as old as it was when it was recorded. */ begun: number
  /** Who has it open; null at the door. */ who: number | null
  people: Record<string, Card>; lines: Record<string, Record<string, Line>>; times: Record<string, Record<string, [number, string]>>; later: Record<string, Record<string, [string, string]>>; seen: Record<string, Record<string, 1>>
  lists: List[]; places: Record<string, Record<string, Place>>; kids: Record<string, Kid>; wishes: Wish[]
  /** Answers of the server that somebody changed here. */ said: Record<string, Record<string, unknown>>
  n: number
}
export interface World { state: State; facts: Map<string, Fact>; titles: Map<number, Title>; parts: Part[]; /** Of channels. */ thumbnails: Map<string, string>; folders: { name: string; kind: string; shown: string | null }[]; said: Base['said']; pictures: Base['pictures']; now: () => number; language: () => 'en' | 'nl' }

export const iso = (ms: number) => new Date(ms).toISOString().replace('Z', '+00:00')
const two = (n: number) => String(n).padStart(2, '0')
/** The day of the viewer, 2027-01-31. */
export const dayOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` }
export const DAY = 86_400_000
/** The parts of a second stay as they were, so that nothing changes places. */
const moment = (s: string, by: number) => new Date(Date.parse(`${s.slice(0, 19)}Z`) + by).toISOString().slice(0, 19) + s.slice(19)
const plain = (y: string, m: string, d: string, days: number) => new Date(Date.UTC(+y, +m - 1, +d) + days * DAY).toISOString().slice(0, 10)

/** Everything with a date in it, so many seconds and days later. */
function later<T>(v: T, by: number, days: number, key = ''): T {
  if (typeof v === 'string') {
    if (/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(v)) return moment(v, by) as T
    if (/^\d{4}-\d\d-\d\d$/.test(v)) return plain(v.slice(0, 4), v.slice(5, 7), v.slice(8), days) as T
    return (/^(upload_date|latest_upload)$/.test(key) && /^\d{8}$/.test(v) ? plain(v.slice(0, 4), v.slice(4, 6), v.slice(6), days).replaceAll('-', '') : v) as T
  }
  if (Array.isArray(v)) return v.map(x => later(x, by, days, key)) as T
  return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, later(x, by, days, k)])) as T : v
}

const SETTINGS = ['look', 'language', 'school', 'weekend', 'opens', 'closes', 'leave_digits', 'games_time', 'games_minutes', 'films_over', 'aloud', 'finish', 'may_ask', 'games', 'games_grow', 'games_aloud', 'games_sounds', 'wraps']
const group = <T, V>(rows: T[], key: (r: T) => string | number, value: (r: T, had: V | undefined) => V) => { const all: Record<string, V> = {}; for (const r of rows) all[key(r)] = value(r, all[key(r)]); return all }

export function world(base: Base, { now = Date.now, language, state }: { now?: () => number; language: () => 'en' | 'nl'; state?: State | undefined }): World {
  const begun = state?.begun ?? now(), recorded = Date.parse(base.at)
  const by = Math.floor((begun - recorded) / 1000) * 1000, days = Math.round((Date.parse(dayOf(begun)) - Date.parse(dayOf(recorded))) / DAY)
  const rows = <T>(name: string) => { const { columns, rows: all } = base.tables[name]!; return all.map(r => Object.fromEntries(columns.map((c, i) => [c, later(r[i], by, days, c)])) as T) }
  const said = later(base.said, by, days), json = <T extends { says: unknown }>(r: T) => ({ ...r, says: JSON.parse(r.says as string || '{}') })
  type Row = Record<string, string & number>
  const begin = (): State => {
    const people = rows<Card>('people'), lists = rows<Row>('playlists')
    const inside = [...rows<Row>('playlist_videos').map(r => ({ list: r.playlist_id, id: r.video_id, at: r.position })), ...rows<Row>('playlist_films').map(r => ({ list: r.playlist, id: r.film, at: r.position, film: true as const }))].sort((a, b) => a.at! - b.at!)
    const shelves = rows<Row>('shelves'), on = rows<Row>('shelf_videos')
    return {
      begun, who: 1, n: 1000, said: {}, people: group(people, p => p.id, p => p),
      lines: group(rows<Row>('library'), r => r.person!, (r, had: Record<string, Line> = {}) => { const { person: _, video, ...line } = r; had[video!] = line as unknown as Line; return had }),
      times: group(rows<Row>('watch_progress'), r => r.person!, (r, had: Record<string, [number, string]> = {}) => { had[r.video_id!] = [r.time!, r.updated_at!]; return had }),
      later: group(rows<Row>('watch_later'), r => r.person!, (r, had: Record<string, [string, string]> = {}) => { had[r.video_id!] = [r.bucket!, r.scheduled_at!]; return had }),
      seen: group(rows<Row>('seen_videos'), r => r.person!, (r, had: Record<string, 1> = {}) => { had[r.video_id!] = 1; return had }),
      lists: lists.map(l => ({ ...l as unknown as List, videos: inside.filter(v => v.list === l.id).map(({ id, ...v }) => ({ id: id!, ...('film' in v && { film: true as const }) })) })),
      places: group(rows<Row>('film_progress'), r => r.person!, (r, had: Record<string, Place> = {}) => { const { person: _, video, ...place } = r; had[video!] = place as unknown as Place; return had }),
      wishes: rows<Row>('requests').map(r => ({ id: r.id!, person: r.person!, kind: r.kind as unknown as Wish['kind'], subject: r.subject!, facts: JSON.parse(r.facts! || '{}'), made: r.made!, answer: r.answer ?? '', answered: r.answered ?? '', by: r.answered_by ?? null })),
      kids: Object.fromEntries(people.filter(p => p.role === 'child').map(({ id }) => {
        const about = said[1]![`/api/children/${id}`] as Record<string, unknown> & { channels: Kid['channels']; guardians: { id: number; called: string }[]; play: { games: Kid['games'] } }
        const mine = <T extends Row>(all: T[], key = 'person') => all.filter(r => r[key] === id)
        return [id, {
          set: Object.fromEntries(SETTINGS.map(k => [k, about[k]])), called: Object.fromEntries(about.guardians.map(g => [g.id, g.called])), channels: about.channels.map(({ videos: _, ...c }: Kid['channels'][number] & { videos?: number }) => c),
          watched: Object.fromEntries(mine(rows<Row>('watch_stats')).map(r => [r.date, r.seconds_watched])), played: {}, day: '', extra: 0, until: '', stopped: false, before: [0, 0], last: { video: '', at: '', rest: 0 },
          games: about.play.games, days: group(mine(rows<Row>('game_days')), r => r.game!, (r, had: Record<string, [number, number]> = {}) => { had[r.date!] = [r.seconds!, r.levels!]; return had }),
          puzzle: [], signs: mine(rows<Row>('game_signs')).map(({ person: _, ...s }) => s as unknown as Sign), drawings: [], films: Object.fromEntries(mine(rows<Row>('kid_films'), 'child').map(r => [r.film, { star: r.star!, at: r.at! }])),
          shelves: mine(shelves).map(({ person: _, ...s }) => ({ ...s as unknown as Shelf, videos: on.filter(v => v.shelf === s.id).map(v => v.video!) })),
        } satisfies Kid]
      })),
    }
  }
  return {
    state: state ?? begin(), said, pictures: base.pictures, now, language, facts: new Map(rows<Fact>('videos').map(v => [v.id, v])), thumbnails: new Map(rows<{ id: string; thumbnail: string }>('channels').map(c => [c.id, c.thumbnail])),
    titles: new Map(rows<Title>('films').map(json).map(f => [f.id, f as Title])), parts: rows<Part>('film_videos').map(json) as Part[], folders: rows<World['folders'][number]>('film_folders'),
  }
}

/** A short text that differs when what it is about did. */
export function mark(what: unknown): string {
  const text = JSON.stringify(what) ?? ''
  let a = 0x811c9dc5, b = 5381
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) + c | 0 }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}
export const bare = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
/** For sorting: the smallest first, in the order of the keys. */
export const by = <T>(...keys: ((x: T) => string | number)[]) => (a: T, b: T) => { for (const k of keys) { const x = k(a), y = k(b); if (x < y) return -1; if (x > y) return 1 } return 0 }
/** The other way round, for texts such as a moment. */
export const down = <T>(key: (x: T) => string | number) => (a: T, b: T) => { const x = key(a), y = key(b); return x < y ? 1 : x > y ? -1 : 0 }
/** One order after the other. (Not called `then`: import() would take this file for a promise.) */
export const inTurn = <T>(...orders: ((a: T, b: T) => number)[]) => (a: T, b: T) => { for (const o of orders) { const n = o(a, b); if (n) return n } return 0 }

/** Something that the server would say no to. */
export class No extends Error { constructor(readonly status: number, message: string, readonly more: object = {}) { super(message) } }
export const missing = () => new No(404, 'Not found')
/** The table of one person, which is there from now on. */
export const of = <T>(all: Record<string, Record<string, T>>, person: number) => all[person] ??= {}
export const setting = <T>(w: World, person: number, key: string, otherwise: T) => ((w.state.said[person]?.['/api/settings'] ?? w.said[person]?.['/api/settings'] ?? {}) as Record<string, T>)[key] ?? otherwise
