/** The lists of videos, by the rules of backend/feed.py and backend/library.py. */
import { inList } from './cinema'
import { by, DAY, down, iso, mark, missing, No, of, setting, inTurn, type Fact, type Line, type World } from './world'

const THERE = ['active', 'rejected', 'waiting'], WATCHED = .95, CONTINUE = 12
const FILTERS = ['All', 'New', 'Unseen', 'Today', 'This week', 'Unwatched', 'In progress'], SORTS = ['date', 'views', 'channel']

interface Mine extends Fact { line: Line; ghost: boolean; there: boolean; status: string; time: number; share: number; watched: boolean; fresh: boolean; later: boolean; seen: boolean }
export interface Which { flt: string; sort: string; q: string; channel: string; within: string; watched: boolean; day: string; tz: number }

function mine(w: World, person: number, id: string): Mine | null {
  const line = w.state.lines[person]?.[id], v = w.facts.get(id)
  if (!line || !v || !(['active', 'rejected', 'removed'].includes(line.state) || line.was === 'removed')) return null
  const ghost = !THERE.includes(line.state), time = w.state.times[person]?.[id]?.[0] ?? 0, share = v.duration > 0 ? time / v.duration : 0, watched = share >= WATCHED, seen = !!w.state.seen[person]?.[id]
  return {
    ...v, line, channel_id: line.channel, ghost, there: ghost && !!v.file_path, file_path: ghost ? '' : v.file_path, status: line.state === 'rejected' || line.was === 'rejected' ? 'rejected' : 'active', time, share, watched, seen,
    fresh: !ghost && !watched && !seen && line.placed > iso(w.now() - setting(w, person, 'new_badge_days', 2) * DAY), later: !!w.state.later[person]?.[id],
  }
}
const all = (w: World, person: number) => Object.keys(w.state.lines[person] ?? {}).map(id => mine(w, person, id)).filter(v => !!v)
const card = (v: Mine) => ({
  id: v.id, title: v.title, channel_id: v.channel_id, channel_name: v.channel_name, duration: v.duration, view_count: v.view_count, upload_date: v.upload_date, downloaded_at: v.line.placed,
  height: v.height, ghost: v.ghost, there: v.there, time: v.time, watched: v.watched, fresh: v.fresh, later: v.later,
})
const id = (v: Mine) => v.id
/** Channels that somebody keeps out of the feed: on their own page, and to be found. */
const away = (w: World, person: number) => new Set((said(w, person, '/api/channels?latest=1') as { id: string; in_feed: boolean }[] ?? []).filter(c => !c.in_feed).map(c => c.id))
/** What the server said to somebody, with what was changed here. */
export const said = (w: World, person: number, path: string) => w.state.said[person]?.[path] ?? w.said[person]?.[path]

function select(w: World, person: number, { flt, sort, q, channel, within, watched, day, tz }: Which) {
  if (!FILTERS.includes(flt)) throw new No(400, `Unknown filter: ${flt}`)
  if (!SORTS.includes(sort)) throw new No(400, `Unknown sort: ${sort}`)
  let some = all(w, person), order = { date: inTurn<Mine>(down(v => v.line.placed), by(id)), views: inTurn<Mine>(down(v => v.view_count), by(id)), channel: inTurn<Mine>(by(v => v.channel_name.toLowerCase()), down(v => v.line.placed), by(id)) }[sort]!
  const words = q.trim().toLowerCase(), times = w.state.times[person] ?? {}, later = w.state.later[person] ?? {}
  if (within === '') some = some.filter(v => v.status !== 'rejected' && !(flt === 'All' && !channel && !words && v.line.sent_at))
  else if (within === 'sent') { some = some.filter(v => v.line.sent_at && v.line.state === 'active'); order = inTurn(down(v => v.line.sent_at), by(id)) }
  else if (within === 'later') { some = some.filter(v => v.later); order = by(v => later[v.id]![0], v => later[v.id]![1], id) }
  else if (within === 'rejected') { some = some.filter(v => v.status === 'rejected' && !v.ghost); order = inTurn(down(v => v.line.since || v.line.placed), by(id)) }
  else if (within === 'continue') { some = some.filter(v => !v.ghost && v.file_path && v.time >= 30 && !v.watched); order = inTurn(down(v => times[v.id]![1]), by(id)) }
  else if (within.startsWith('playlist:')) {
    const at = new Map(w.state.lists.find(l => l.id === within.slice(9) && l.person === person)?.videos.map((v, i) => [v.id, i]))
    some = some.filter(v => at.has(v.id)); order = by(v => at.get(v.id)!)
  } else throw new No(400, `Unknown list: ${within}`)
  if ((within === '' || within === 'continue') && !channel && !words) { const not = away(w, person); some = some.filter(v => !not.has(v.channel_id)) }
  if (!watched) some = some.filter(v => !v.watched)
  if (channel) some = some.filter(v => v.channel_id === channel)
  if (words) some = some.filter(v => v.title.toLowerCase().includes(words) || v.channel_name.toLowerCase().includes(words))
  if (flt === 'New') some = some.filter(v => v.fresh)
  if (flt === 'Unseen') some = some.filter(v => !v.ghost && !v.watched && !v.seen)
  if (flt === 'Unwatched') some = some.filter(v => !v.watched)
  if (flt === 'In progress') some = some.filter(v => v.time >= 2 && v.share > 0 && !v.watched)
  if (flt === 'Today' || flt === 'This week') {
    const today = day || iso(w.now() + tz * 60e3).slice(0, 10).replaceAll('-', ''), first = Date.UTC(+today.slice(0, 4), +today.slice(4, 6) - 1, +today.slice(6)) - (flt === 'Today' ? 0 : 6 * DAY)
    some = some.filter(v => v.upload_date ? v.upload_date >= iso(first).slice(0, 10).replaceAll('-', '') : v.line.placed >= iso(first - tz * 60e3))
  }
  return some.sort(order)
}

const which = (p: URLSearchParams): Which => ({
  flt: p.get('filter') || 'All', sort: p.get('sort') || 'date', q: p.get('q') ?? '', channel: p.get('channel_id') ?? '', within: p.get('list') ?? '', watched: p.get('watched') !== '0', day: p.get('day') ?? '', tz: Number(p.get('tz')) || 0,
})
const toWatch = (v: Mine) => !v.ghost && v.duration > 0 && !v.watched

export function feed(w: World, person: number, p: URLSearchParams) {
  const asked = which(p), page = Math.max(1, Number(p.get('page')) || 1), some = select(w, person, asked), ghosts = some.filter(v => v.ghost).length, shown = p.get('ghosts') === '0' ? some.filter(v => !v.ghost) : some
  let per = Math.min(500, Math.max(1, Number(p.get('per_page')) || 100)), total = shown.length, videos: object[]
  if (asked.within === 'continue') { total = Math.min(total, CONTINUE); per = CONTINUE }
  const list = asked.within.startsWith('playlist:') && !asked.q && !asked.channel && asked.flt === 'All' && asked.watched && w.state.people[person]?.role === 'admin' ? w.state.lists.find(l => l.id === asked.within.slice(9) && l.person === person) : undefined
  if (list) {
    const cards = new Map(shown.map(v => [v.id, card(v)])), inside = list.videos.flatMap((v): object[] => { const c = v.film ? inList(w, person, v.id) : cards.get(v.id); return c ? [c] : [] })
    total = inside.length; videos = inside.slice((page - 1) * per, page * per)
  } else videos = shown.slice((page - 1) * per, page * per).map(card)
  if (asked.within === 'sent') videos = (videos as { id: string }[]).map(v => { const { sent_by, note, sent_at } = w.state.lines[person]![v.id]!; return { ...v, from: w.state.people[sent_by ?? 0] ?? null, note, sent_at } })
  return { videos, total, ghosts, unwatched: some.filter(toWatch).length, page, pages: Math.max(1, Math.ceil(total / per)) }
}
export function allWatched(w: World, person: number, asked: Record<string, unknown>) {
  const p = new URLSearchParams(Object.entries(asked).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, v === false ? '0' : String(v)])), some = select(w, person, which(p)).filter(toWatch)
  for (const v of some) setTime(w, person, v.id, v.duration)
  return { marked: some.length }
}
export function video(w: World, person: number, vid: string) {
  const v = mine(w, person, vid)
  if (!v) throw new No(404, 'This video is not in your library.')
  return { ...card(v), description: v.description, like_count: v.like_count, file_path: v.file_path, codec: v.codec, status: v.status, sent: !!v.line.sent_at, playlists: w.state.lists.filter(l => l.person === person && l.videos.some(x => x.id === vid)).map(l => l.id).sort() }
}

export function counts(w: World, person: number) {
  const not = away(w, person), some: Record<string, number> = {}, lines = Object.values(w.state.lines[person] ?? {})
  for (const v of all(w, person)) if (v.fresh && v.status !== 'rejected' && !not.has(v.channel_id)) some[v.channel_id] = (some[v.channel_id] ?? 0) + 1
  return { new: some, later: Object.keys(w.state.later[person] ?? {}).length, rejected: lines.filter(l => l.state === 'rejected').length, sent: lines.filter(l => l.state === 'active' && l.sent_at).length }
}
export function topics(w: World, person: number) {
  const s = w.state, lines = Object.entries(s.lines[person] ?? {}), channels = said(w, person, '/api/channels?latest=1'), { volume: _, ...kept } = said(w, person, '/api/settings') as Record<string, unknown>
  return {
    videos: mark([lines.map(([k, l]) => [k, l.state, l.was, l.channel, l.placed]), [...away(w, person)]]), progress: mark(Object.entries(s.times[person] ?? {}).map(([k, t]) => [k, t[0]])), later: mark(s.later[person]), seen: mark(s.seen[person]),
    sent: mark(lines.filter(([, l]) => l.sent_at)), channels: mark(channels), playlists: mark([s.lists.filter(l => l.person === person), s.places[person]]), settings: mark(kept),
  }
}
export function channels(w: World, person: number) {
  const newest: Record<string, string> = {}
  for (const v of all(w, person)) if (!v.ghost) { const day = (v.upload_date || v.line.placed.slice(0, 10)).replaceAll('-', ''); if (day > (newest[v.channel_id] ?? '')) newest[v.channel_id] = day }
  return (said(w, person, '/api/channels?latest=1') as { id: string }[]).map(c => ({ ...c, latest_upload: newest[c.id] ?? '' }))
}

// ── Changes ──

export function line(w: World, person: number, vid: string): Line { const l = w.state.lines[person]?.[vid]; if (!l) throw missing(); return l }
export function setTime(w: World, person: number, vid: string, time: number) {
  const all = of(w.state.times, person)
  delete all[vid] // the last one stands at the end
  if (time > 0) all[vid] = [time, iso(w.now())]
}
/** What was sent stands among the others from now on, on top when it only came because of that. */
export function opened(w: World, person: number, vid: string) { const l = w.state.lines[person]?.[vid]; if (l) Object.assign(l, { sent_by: null, note: '', sent_at: '', wrapped: 0 }) }
const turn = (w: World, l: Line, state: string) => Object.assign(l, { state, was: '', since: iso(w.now()) })
export function remove(w: World, person: number, vid: string) {
  const l = line(w, person, vid)
  if (!THERE.includes(l.state)) return
  const was = l.state === 'rejected' ? l.state : ''
  opened(w, person, vid); turn(w, l, 'removed'); l.was = was
  delete w.state.times[person]?.[vid]
}
export function forget(w: World, person: number, vid: string) {
  turn(w, line(w, person, vid), 'gone')
  for (const all of [w.state.times, w.state.later, w.state.seen]) delete all[person]?.[vid]
  for (const l of w.state.lists) if (l.person === person) l.videos = l.videos.filter(v => v.id !== vid)
}
export function reject(w: World, person: number, vid: string) { const l = line(w, person, vid); opened(w, person, vid); if (l.state === 'active') turn(w, l, 'rejected'); else if (l.state === 'removed') l.was = 'rejected' }
/** Back from Rejected, or a grey card whose file still is there. Null: it would have to be downloaded. */
export function restore(w: World, person: number, vid: string) {
  const l = line(w, person, vid)
  if (l.state === 'rejected') { turn(w, l, 'active'); return { ok: true } }
  if (!w.facts.get(vid)?.file_path) return null
  turn(w, l, 'active')
  return { ok: true, there: true }
}
export const kept = (w: World, person: number, vids: string[]) => vids.filter(vid => Object.entries(w.state.lines).some(([p, all]) => +p !== person && THERE.includes(all[vid]?.state ?? ''))).length
/** It stands on top of their feed with a note; a child finds it in a present, unless it sees it already. */
export function sent(w: World, from: number, to: number, vid: string, { note = '', asked = false } = {}) {
  const v = w.facts.get(vid), all = of(w.state.lines, to), had = all[vid], at = iso(w.now()), kid = w.state.kids[to], sees = had?.state === 'active' && !had.wrapped
  if (!v?.file_path) throw missing()
  const follows = kid ? kid.channels.some(c => c.id === v.channel_id && c.how !== 'no') : (said(w, to, '/api/channels?latest=1') as { id: string }[] | undefined)?.some(c => c.id === v.channel_id)
  if (!had || !THERE.includes(had.state)) all[vid] = { state: 'active', was: '', channel: follows ? v.channel_id : 'uncategorized', placed: at, since: at, sent_by: null, note: '', sent_at: '', wrapped: 0 }
  Object.assign(all[vid]!, { state: 'active', was: '', sent_by: from, note, sent_at: at, wrapped: kid?.set.wraps && !sees ? asked ? 2 : 1 : 0 })
}
