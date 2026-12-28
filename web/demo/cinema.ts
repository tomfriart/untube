/** Cinema, by the rules of backend/filmrows.py, filmseen.py and filmkids.py. Every film plays one of the made-up clips. */
import { sceneOf } from './scenes'
import { bare, by, DAY, down, iso, mark, missing, No, of, inTurn, type Part, type Place, type Title, type World } from './world'

const SEEN = .9, STARTED = 30, SHORT = .05, STAYS = 120 * DAY, NEW = 30 * DAY, ROW = 24, KINDS = 14, EVENING = 90
const none: Place = { time: 0, duration: 0, seen: '', at: '', quiet: 0 }

/** What it consists of, in order: the specials after the last season. */
export const partsOf = (w: World, film: number) => w.parts.filter(v => v.film === film).sort(by<Part>(v => v.season === null ? 1 : 0, v => v.season === 0 ? 1 : 0, v => v.season ?? 0, v => v.part, v => v.episode))
export const place = (w: World, person: number, id: string) => w.state.places[person]?.[id] ?? none
const own = (w: World) => w.folders.filter(f => f.shown ?? (f.kind === 'each' ? 'x' : '')).map(f => ({ folder: f.name, name: f.shown || f.name[0]!.toUpperCase() + f.name.slice(1) }))
const byName = (s: string) => bare(s).replace(/^(?:the|an?|de|het|een) (?=\S)/, '')
const year = (f: Title) => f.says.from ?? f.year
const part = (v: Part) => ({ id: v.id, season: v.season, part: v.part, episode: v.episode, until: v.until, title: v.says.title ?? v.name, still: `${v.id}.${v.changed}` })
const inner = (v: Part) => ({ ...part(v), text: v.says.text ?? '', date: '', minutes: v.says.minutes ?? null })

export function title(w: World, person: number, f: Title) {
  const all = partsOf(w, f.id), at = all.map(v => place(w, person, v.id)), left = all.filter((v, i) => v.season !== 0 && !at[i]!.seen).length, some = at.some(p => p.seen), going = at.some(p => p.time > 0)
  return {
    id: f.id, kind: f.kind, title: f.title || f.name, also: f.title && f.title !== f.name ? [f.name] : [], year: year(f), age: f.age, poster: f.poster, backdrop: f.backdrop, genres: f.says.genres ?? [], minutes: f.says.minutes ?? null,
    added: all.map(v => v.added).sort().at(-1)!, videos: all.length, seasons: new Set(all.filter(v => v.season).map(v => v.season)).size, folder: f.folder, quality: Math.max(0, ...all.map(v => v.quality)), left, seen: some && !left, begun: going || (some && left > 0),
    ...(f.kind === 'series' && { to: null, ended: false }),
  }
}
function card(w: World, v: Part, time = 0, duration = 0) {
  const f = w.titles.get(v.film)!, name = f.title || f.name, p = part(v)
  return {
    ...p, of: f.id, kind: f.kind, name, year: year(f), folder: f.folder, poster: f.poster, backdrop: f.backdrop, time, duration: duration || (v.says.minutes || (f.kind === 'film' ? f.says.minutes : 0) || 0) * 60,
    ...(f.kind === 'film' && !v.episode && { title: p.title || name }),
  }
}
/** As one stands in a playlist. */
export function inList(w: World, person: number, id: string) {
  const v = w.parts.find(p => p.id === id)
  if (!v) return null
  const p = place(w, person, id), c = card(w, v, p.time, p.duration), series = c.kind === 'series'
  return { id, title: series ? [c.name, c.title].filter(Boolean).join(': ') : c.name, channel_id: '', channel_name: series ? c.name : '', duration: c.duration, view_count: 0, upload_date: '', downloaded_at: '', height: 0, ghost: false, there: false, time: c.time, watched: !!p.seen && !c.time, fresh: false, later: false, film: c }
}

function following(w: World, v: Part): Part | null {
  const all = partsOf(w, v.film), i = all.findIndex(x => x.id === v.id), next = all[i + 1]
  return next && (next.season && v.season || (next.season === v.season && next.part === v.part)) ? next : null
}
/** What to go on with, the last one first; of a film or series only one. */
export function going(w: World, person: number, fits: (f: Title) => boolean, most = 24) {
  const had = new Set<number>(), found: { v: Part; time: number; duration: number }[] = [], since = iso(w.now() - STAYS), order = new Map(w.parts.map(v => [v.id, v]))
  const all = Object.entries(w.state.places[person] ?? {}).flatMap(([id, p]) => { const v = order.get(id); return v && p.at > since && fits(w.titles.get(v.film)!) ? [{ v, p }] : [] })
  for (const { v, p } of all.sort(inTurn(down(x => x.p.at), down(x => x.v.season ?? 0), down(x => x.v.episode)))) {
    if (had.has(v.film) || found.length === most) continue
    had.add(v.film)
    if (p.quiet) continue
    if (p.time) { found.push({ v, time: p.time, duration: p.duration }); continue }
    const after = following(w, v)
    if (after) { const at = place(w, person, after.id); found.push({ v: after, time: at.time, duration: at.duration }) }
  }
  return found
}

/** New episodes that one did not see yet, together for each series. */
function fresh(w: World, person: number, fits: (f: Title) => boolean) {
  const since = iso(w.now() - NEW), some = new Map<number, Part[]>()
  for (const v of w.parts.filter(v => v.added > since && !place(w, person, v.id).seen).sort(down(v => v.added))) { const f = w.titles.get(v.film)!; if (f.kind === 'series' && fits(f)) some.set(f.id, [...some.get(f.id) ?? [], v]) }
  return [...some].slice(0, ROW).map(([id, those]) => {
    const f = w.titles.get(id)!, whole = partsOf(w, id), seasons = [...new Set(those.map(v => v.season))].sort((a, b) => Number(!a) - Number(!b) || (a ?? 0) - (b ?? 0))
    return { id, title: f.title || f.name, folder: f.folder, poster: f.poster, backdrop: f.backdrop, new: those.length, seasons: seasons.map(season => {
      const vs = those.filter(v => v.season === season)
      return { season, from: Math.min(...vs.map(v => v.episode)), to: Math.max(...vs.map(v => Math.max(v.until, v.episode))), all: vs.length === whole.filter(v => v.season === season).length }
    }) }
  })
}
const listed = (w: World, person: number, fits: (f: Title) => boolean) => [...w.titles.values()].filter(fits).map(f => title(w, person, f))
type Listed = ReturnType<typeof title>

export function home(w: World, person: number, tab: string, folder: string | null) {
  const places = own(w), others = (f: Title) => !places.some(p => p.folder === f.folder), cards = (fits: (f: Title) => boolean) => going(w, person, fits).map(g => card(w, g.v, g.time, g.duration))
  const newest = (all: Listed[]) => all.sort(down(t => t.added)).slice(0, ROW)
  const row = ({ folder: name, name: called }: { folder: string; name: string }) => {
    const fits = (f: Title) => f.folder === name, kind = w.folders.find(f => f.name === name)!.kind, all = w.parts.filter(v => fits(w.titles.get(v.film)!)), shows = { films: 'titles', series: 'episodes' }[kind] ?? 'videos'
    const items = shows === 'titles' ? newest(listed(w, person, fits)) : shows === 'episodes' ? fresh(w, person, fits) : all.sort(inTurn(down(v => v.added), by(v => w.titles.get(v.film)!.name, v => v.episode))).slice(0, ROW).map(v => card(w, v))
    return { is: 'folder', folder: name, name: called, shows, items, many: { titles: new Set(all.map(v => v.film)).size, videos: all.length } }
  }
  if (folder !== null) {
    const p = places.find(x => x.folder === folder)
    if (!p) throw missing()
    const one = row(p), fits = (f: Title) => f.folder === folder
    return { going: cards(fits), rows: [one, { is: 'all', shows: 'titles', items: listed(w, person, fits).sort(by(t => byName(t.title))).slice(0, ROW) }].filter(r => r.items.length), genres: [], many: one.many }
  }
  const many = (kind: string) => [...w.titles.values()].filter(f => others(f) && f.kind === kind).length, films = (f: Title) => others(f) && f.kind === 'film', series = (f: Title) => others(f) && f.kind === 'series'
  const rows: { is: string; shows: string; items: object[] }[] = [], genres: { name: string; many: number; picture: string }[] = []
  if (tab !== 'films') rows.push({ is: 'episodes', shows: 'episodes', items: fresh(w, person, others) })
  if (tab === 'films') {
    const all = listed(w, person, films).sort(down(t => t.added)), today = iso(w.now()).slice(0, 10), used = new Set<string>(), of: Record<string, Listed[]> = {}
    rows.push({ is: 'films', shows: 'titles', items: all.slice(0, ROW) }, { is: 'short', shows: 'titles', items: all.filter(t => t.minutes && t.minutes < EVENING && t.left && !t.begun).sort(by(t => mark([today, t.id]))).slice(0, ROW) })
    for (const t of all) for (const g of t.genres) (of[g] ??= []).push(t)
    for (const [name, those] of Object.entries(of).sort(([a, x], [b, y]) => y.length - x.length || (a < b ? -1 : 1)).slice(0, KINDS)) {
      const picture = those.map(t => t.backdrop || t.poster).find(p => p && !used.has(p)) ?? ''
      used.add(picture); genres.push({ name, many: those.length, picture })
    }
  } else if (tab === 'series') rows.push({ is: 'series', shows: 'titles', items: newest(listed(w, person, series)) })
  else rows.push({ is: 'films', shows: 'titles', items: newest(listed(w, person, films)) }, ...places.map(row))
  return { going: cards(tab === 'films' ? films : tab === 'series' ? series : () => true), rows: rows.filter(r => r.items.length), genres, many: { films: many('film'), series: many('series') } }
}

export function titles(w: World, person: number, p: URLSearchParams) {
  const folder = p.get('folder'), kind = p.get('kind') === 'series' ? 'series' : 'film', places = own(w)
  return listed(w, person, f => folder !== null ? f.folder === folder : f.kind === kind && !places.some(x => x.folder === f.folder))
}
export function any(w: World, person: number, p: URLSearchParams) {
  const all = titles(w, person, p), some = all.filter(t => t.left && !t.begun), from = some.length ? some : all
  if (!from.length) throw missing()
  return from[Math.floor(Math.random() * from.length)]
}
export function find(w: World, person: number, words: string) {
  const q = bare(words).trim(), each = new Set(w.folders.filter(f => f.kind === 'each').map(f => f.name))
  if (!q) return { titles: [], videos: [] }
  const at = (name: string) => name.startsWith(q) ? 0 : name.includes(` ${q}`) ? 1 : 2
  const hits = listed(w, person, f => [f.title, f.name].some(n => bare(n).includes(q))).sort(by(t => Math.min(...[t.title, ...t.also].map(bare).filter(n => n.includes(q)).map(at)), t => byName(t.title), t => t.id))
  return {
    titles: hits.slice(0, 60).map(t => ({ ...t, ...(t.kind === 'film' && { plays: partsOf(w, t.id).map(v => v.id) }) })),
    videos: w.parts.filter(v => each.has(w.titles.get(v.film)!.folder) && bare(v.name).includes(q)).sort(by(v => v.name)).slice(0, ROW).map(v => card(w, v)),
  }
}
export function about(w: World, person: number, n: number, language: string) {
  const f = w.titles.get(n)
  if (!f) throw missing()
  const all = partsOf(w, n), [on] = going(w, person, x => x.id === n), first = all.find(v => v.season !== 0 && !place(w, person, v.id).seen) ?? all[0]!
  return {
    ...title(w, person, f), text: f.says.text?.[language] ?? f.says.text?.en ?? '', known: true, children: Object.entries(w.state.kids).map(([c, kid]) => ({ ...w.state.people[c], on: n in kid.films })),
    videos: all.map(v => { const p = place(w, person, v.id); return { ...inner(v), time: p.time, duration: p.duration, seen: !!p.seen } }), go: on ? { id: on.v.id, time: on.time } : { id: first.id, time: 0 },
  }
}
/** One that plays: the clip, as a file that every browser knows. */
export function plays(w: World, person: number, id: string, language: string) {
  const v = w.parts.find(p => p.id === id)
  if (!v) throw missing()
  const f = w.titles.get(v.film)!, name = f.title || f.name, next = following(w, v), series = f.kind === 'series'
  return {
    id, of: f.id, season: v.season, part: v.part, episode: v.episode, until: v.until, still: `${v.id}.${v.changed}`, backdrop: f.backdrop, text: series ? v.says.text ?? '' : f.says.text?.[language] ?? f.says.text?.en ?? '', time: place(w, person, id).time,
    next: next && part(next), title: series ? part(v).title || `S${v.season} E${v.episode}` : [name, v.episode ? `part ${v.episode}` : ''].filter(Boolean).join(', '), series: series ? name : '', number: v.season !== null ? `S${v.season} E${v.episode}` : '',
    duration: v.seconds, box: 'mp4', picture: { codec: 'h264', width: 960, height: 540, depth: 8, hdr: false, dolby: 0, says: 'avc1.640020', shape: 16 / 9 }, sounds: [{ n: 0, codec: 'aac', channels: 1, lang: '', title: '', says: 'mp4a.40.2' }],
    subtitles: ['en', 'nl'].map(lang => ({ key: `b${lang}`, lang, title: '', kind: '', by: 0, speed: '' })), chapters: [], sizes: [], copies: false, chip: false, skips: series && w.state.people[person]?.role !== 'child' ? [{ kind: 'intro', from: 5, to: 20 }] : [],
  }
}
export const clipOf = (w: World, id: string) => { const v = w.parts.find(p => p.id === id); return v && sceneOf(v.seconds) }

export function save(w: World, person: number, id: string, time: unknown, duration: unknown) {
  if (!w.parts.some(v => v.id === id)) throw missing()
  if (typeof time !== 'number' || typeof duration !== 'number' || !(duration > 0) || time < 0 || time > duration + 5) throw new No(400, 'This is no place in a film.')
  const all = of(w.state.places, person), had = all[id], done = time >= duration * SEEN, at = iso(w.now())
  if (!done && time < Math.min(STARTED, duration * SHORT) && !had?.time) return
  all[id] = { time: done ? 0 : Math.round(time * 10) / 10, duration: Math.round(duration * 10) / 10, seen: done ? at : had?.seen ?? '', at, quiet: 0 }
}
export function seen(w: World, person: number, videos: string[], on: boolean) {
  const all = of(w.state.places, person), at = iso(w.now())
  for (const id of videos) if (!on) delete all[id]; else if (w.parts.some(v => v.id === id)) all[id] = { time: 0, duration: all[id]?.duration ?? 0, seen: at, at, quiet: 0 }
}
export function leaveOut(w: World, person: number, film: number) { for (const v of partsOf(w, film)) { const p = w.state.places[person]?.[v.id]; if (p) p.quiet = 1 } }
