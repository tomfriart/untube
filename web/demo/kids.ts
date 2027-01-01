/** The children, by the rules of backend/kids.py, filmkids.py, games.py, wishes.py and presents.py. */
import * as cinema from './cinema'
import * as lists from './lists'
import { bare, DAY, dayOf, down, inTurn, iso, mark, missing, No, of, type Card, type Kid, type Line, type Part, type Title, type Wish, type World } from './world'

const EVENING = 600, FINISH = 1800, PAUSE = 600, REPORT = 60, CARDS = 40, SHORT = 1800, WATCHED = .95, LEVELS = 60, HANG = 12, DAYS = 28, RECENT = 8, GOING = 3, MOST_FOUND = 24
const FILMS = 'cinema-films', TV = 'cinema-tv', OWN = 'own-', SUBJECTS = ['trains', 'sea', 'space', 'boats', 'bikes', 'plants', 'music', 'cooking', 'surprise']
type Place = (number | string)[]
interface Dealt { place: Place; toGo: number; card: Record<string, unknown> & { id: string; title: string; channel: string; star: boolean }; fits?: boolean; also?: string }

const compare = (a: Place, b: Place) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i], y = b[i]; if (x === y) continue; if (x === undefined) return -1; if (y === undefined) return 1; return x < y ? -1 : 1 } return 0 }
const sorted = (all: Dealt[]) => [...all].sort((a, b) => compare(a.place, b.place))
/** Sorts later moments first. */
const back = (moment: string) => -((Date.parse(moment) || 0) + Number(`0.${/\.\d{3}(\d+)/.exec(moment)?.[1] ?? 0}`))
const number = (v: unknown) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new No(400, 'This is no number.'); return v }

export function kid(w: World, child: number): Kid { const k = w.state.kids[child]; if (!k) throw missing(); return k }
export const looksAfter = (w: World, person: number, child: number) => { if (!(person in kid(w, child).called)) throw missing(); return kid(w, child) }
export const childrenOf = (w: World, person: number) => Object.keys(w.state.kids).map(Number).filter(c => person in w.state.kids[c]!.called)
export const card = (w: World, person: number): Card => { const { id, name, photo, role, shape, tint, wears } = w.state.people[person]!; return { id, name, photo, role, shape, tint, ...(wears && { wears }) } }

// ── The time ──

const at = (now: number, clock: string, days = 0) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(Number(clock.slice(0, 2)) || 0, Number(clock.slice(3)) || 0, 0, 0); return d.getTime() }
const weekday = (ms: number) => (new Date(ms).getDay() + 6) % 7
const most = (k: Kid, ms: number) => (k.set[weekday(ms) < 5 ? 'school' : 'weekend'] as number) * 60
const today = (k: Kid, now: number) => k.day === dayOf(now) ? { extra: k.extra, until: Date.parse(k.until) || 0, stopped: k.stopped, before: k.before } : { extra: 0, until: 0, stopped: false, before: [0, 0] as [number, number] }

function untilItCloses(k: Kid, now: number, until: number) {
  const opens_ = k.set.opens as string, closes_ = k.set.closes as string
  if (!closes_) return null
  const opens = at(now, opens_), closes = at(now, closes_)
  let end = opens <= now && now < closes ? closes : now
  if (until > now) end = until >= opens ? Math.max(until, closes) : until
  return Math.round((end - now) / 1000)
}
const inGames = (k: Kid, now: number) => Math.max(0, (k.played[dayOf(now)] ?? 0) - today(k, now).before[1])

export function time(w: World, child: number) {
  const k = kid(w, child), now = w.now(), t = today(k, now), all = most(k, now)
  const watched = Math.max(0, (k.watched[dayOf(now)] ?? 0) - t.before[0]) + (k.set.games_time === 'together' ? inGames(k, now) : 0)
  const minutes = Math.max(0, all + t.extra - watched), hours = untilItCloses(k, now, t.until), left = hours === null ? minutes : Math.min(minutes, hours)
  const why = left ? '' : t.stopped ? 'stopped' : !minutes ? 'minutes' : now < at(now, k.set.opens as string) ? 'early' : 'hours'
  let again: { days: number; weekday: number; at: string } | null = null
  if (!left) for (let days = why === 'early' ? 0 : 1; days < 8 && !again; days++) { const day = at(now, '12:00', days); if (most(k, day)) again = { days, weekday: weekday(day), at: k.set.opens as string } }
  return { left, most: all, watched, part: left > EVENING ? 'day' : left ? 'evening' : 'night', why, back: again }
}
const forGames = (k: Kid, now: number) => k.day === dayOf(now) ? k.more ?? 0 : 0
function byItself(w: World, child: number) {
  const k = kid(w, child), now = w.now(), t = today(k, now)
  if (k.set.games_time === 'together') return time(w, child).left
  const ends = [t.stopped ? 0 : null, untilItCloses(k, now, t.until), k.set.games_time === 'own' ? (k.set.games_minutes as number) * 60 - inGames(k, now) : null].filter(n => n !== null)
  return ends.length ? Math.max(0, Math.min(...ends)) : null
}
function toPlay(w: World, child: number) { const left = byItself(w, child); return left === null ? null : left + forGames(kid(w, child), w.now()) }
const setToday = (w: World, k: Kid, extra: number, until: string, stopped: boolean, before = today(k, w.now()).before, more = forGames(k, w.now())) => { Object.assign(k, { before, more, day: dayOf(w.now()), extra, until, stopped }) }
function wanted(minutes: unknown): number {
  if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440) throw new No(400, 'Choose a number of minutes, at most a day.')
  return minutes
}
/** For games alone: they take nothing from what it may watch. */
export function moreGames(w: World, child: number, minutes: unknown) { const k = kid(w, child), n = wanted(minutes), t = today(k, w.now()); setToday(w, k, t.extra, t.until ? iso(t.until) : '', t.stopped, t.before, forGames(k, w.now()) + n * 60) }
export function noMoreGames(w: World, child: number) { const k = kid(w, child), t = today(k, w.now()); if (forGames(k, w.now())) setToday(w, k, t.extra, t.until ? iso(t.until) : '', t.stopped, t.before, 0) }
export function more(w: World, child: number, given: unknown) {
  const minutes = wanted(given), k = kid(w, child), t = time(w, child), had = today(k, w.now()), all = t.left + minutes * 60
  setToday(w, k, Math.max(had.extra, all - t.most + t.watched), iso(Math.max(had.until, w.now() + all * 1000)), false)
}
export function reset(w: World, child: number) { const k = kid(w, child), day = dayOf(w.now()), { until } = today(k, w.now()); setToday(w, k, 0, until ? iso(until) : '', false, [k.watched[day] ?? 0, k.played[day] ?? 0], 0) }
export function stop(w: World, child: number) { const k = kid(w, child), t = time(w, child); setToday(w, k, t.watched - t.most, '', true, undefined, 0); k.last = { video: '', at: '', rest: 0 } }

// ── What may play ──

const sees = (w: World, child: number, vid: string) => { const l = w.state.lines[child]?.[vid]; return l?.state === 'active' && !l.wrapped && !!w.facts.get(vid)?.file_path }
const theirFilm = (w: World, child: number, id: string) => { const v = w.parts.find(p => p.id === id); return v && v.film in kid(w, child).films ? v : undefined }
export const theirs = (w: World, child: number, id: string) => !!theirFilm(w, child, id) || sees(w, child, id)
function mayPlay(w: World, child: number, vid: string) {
  if (!theirs(w, child, vid)) return false
  if (time(w, child).left) return true
  const { last, set } = kid(w, child), over = (w.now() - Date.parse(last.at)) / 1000
  if (last.video !== vid) return false
  if (theirFilm(w, child, vid)) {
    if (set.films_over === 'finish') return over < last.rest + PAUSE
    if (last.rest > FINISH) return false
  }
  return !!set.finish && over < FINISH
}
export function playing(w: World, child: number, sent: Record<string, unknown>) {
  const vid = String(sent.video ?? ''), where = number(sent.time ?? 0), seconds = number(sent.seconds ?? 0), duration = number(sent.duration ?? 0)
  if (!theirs(w, child, vid)) throw missing()
  const k = kid(w, child), may = mayPlay(w, child, vid), day = dayOf(w.now())
  if (may || (k.last.video === vid && w.now() - Date.parse(k.last.at) < REPORT * 1000)) {
    if (time(w, child).left) k.last = { video: vid, at: iso(w.now()), rest: Math.max(0, duration - where) }
    if (theirFilm(w, child, vid)) cinema.save(w, child, vid, where, duration)
    else { lists.setTime(w, child, vid, where); lists.opened(w, child, vid) }
    if (may) k.watched[day] = (k.watched[day] ?? 0) + Math.max(0, Math.min(REPORT, Math.trunc(seconds)))
  }
  if (!time(w, child).left && k.set.films_over === 'ask' && ['', 'may'].includes(asksTime(w, child))) { const film = stays(w, child); if (film) add(w, child, 'time', day, { film: film.title, left: film.left }) }
  return howItIs(w, child, vid)
}
function stays(w: World, child: number) {
  const { last } = kid(w, child)
  if (!last.at || dayOf(Date.parse(last.at)) !== dayOf(w.now()) || time(w, child).left || mayPlay(w, child, last.video)) return null
  const c = going(w, child).find(d => d.card.id === last.video && d.card.time)?.card
  return c ? { title: c.title, left: Math.max(1, Math.round((Number(c.duration) - Number(c.time)) / 60)) } : null
}

// ── Films and series ──

const called = (f: Title) => f.title || f.name
const episode = (w: World, child: number, v: Part) => v.says.title || v.name || `${kid(w, child).set.language === 'nl' ? 'Aflevering' : 'Episode'} ${v.until > v.episode ? `${v.episode} & ${v.until}` : v.episode}`
const long = (v: Part, duration: number) => duration || Math.max(0, v.seconds) || (v.says.minutes ?? 0) * 60
function filmCard(w: World, child: number, v: Part, title: string, channel: string, picture: string, p = cinema.place(w, child, v.id)) {
  return { id: v.id, title, channel, film: true, time: p.time, duration: long(v, p.duration), star: !!kid(w, child).films[v.film]?.star, picture }
}
const its = (w: World, child: number, film: number) => cinema.partsOf(w, film).map(v => ({ v, p: cinema.place(w, child, v.id) }))
/** At which one the child is. */
function where(all: ReturnType<typeof its>) {
  const touched = all.map((x, i) => ({ ...x, i })).filter(x => x.p.at)
  if (!touched.length) return 0
  const last = touched.reduce((a, b) => b.p.at > a.p.at || (b.p.at === a.p.at && b.i > a.i) ? b : a)
  if (last.p.time) return last.i
  const fresh = all.flatMap((x, i) => x.p.seen ? [] : [i])
  return fresh.find(i => i > last.i) ?? fresh[0] ?? 0
}
function titles(w: World, child: number): Dealt[] {
  return sorted(Object.entries(kid(w, child).films).map(([n, given]) => {
    const f = w.titles.get(+n)!, all = its(w, child, +n), last = all.map(x => x.p.at).sort().at(-1)!, seen = all.every(x => x.v.season === 0 || x.p.seen), picture = `/api/kids/films/${n}/picture`
    const place: Place = all.some(x => x.p.time) || (last && !seen) ? [0, back(last)] : last ? [2, last] : [1, back(given.at)]
    if (f.kind === 'series') return { place, toGo: 0, card: { id: `${TV}-${n}`, title: called(f), channel: TV, series: true, many: all.length, time: 0, duration: 0, star: !!given.star, picture } }
    const c = filmCard(w, child, all[where(all)]!.v, called(f), FILMS, picture)
    return { place, toGo: c.time ? 0 : c.duration || Infinity, card: c }
  }))
}
function episodes(w: World, child: number, film: number): Dealt[] {
  const f = w.titles.get(film)
  if (f?.kind !== 'series' || !(film in kid(w, child).films)) return []
  const all = its(w, child, film), from = where(all)
  return [...all.slice(from), ...all.slice(0, from)].map(({ v }, i) => { const c = { ...filmCard(w, child, v, episode(w, child, v), TV, `/api/kids/episodes/${v.id}/picture`), of: called(f) }; return { place: [0, i], toGo: c.time ? 0 : c.duration || Infinity, card: c } })
}
/** The few that it was watching last. */
function going(w: World, child: number): Dealt[] {
  return cinema.going(w, child, f => f.id in kid(w, child).films, GOING).map(({ v, time: t, duration }) => {
    const f = w.titles.get(v.film)!, film = f.kind === 'film', c = filmCard(w, child, v, film ? called(f) : `${called(f)}: ${episode(w, child, v)}`, film ? FILMS : TV, film ? `/api/kids/films/${f.id}/picture` : `/api/kids/episodes/${v.id}/picture`, { ...cinema.place(w, child, v.id), time: t, duration })
    return { place: [0, back(its(w, child, f.id).map(x => x.p.at).sort().at(-1)!)], toGo: c.duration ? c.duration - t : Infinity, card: c }
  })
}

// ── The hill ──

const holding = (w: World, child: number) => { const all: Record<string, number[]> = {}; for (const s of kid(w, child).shelves) for (const v of s.videos) (all[v] ??= []).push(s.id); return all }
const follows = (k: Kid) => k.channels.filter(c => c.how !== 'no')
function channels(w: World, child: number) {
  const k = kid(w, child), many = (kind: string) => Object.keys(k.films).filter(n => w.titles.get(+n)!.kind === kind).length, n: Record<string, number> = {}, films = many('film'), series = many('series')
  for (const [vid, l] of Object.entries(w.state.lines[child] ?? {})) if (sees(w, child, vid)) n[l.channel] = (n[l.channel] ?? 0) + 1
  return [
    ...films ? [{ id: FILMS, name: 'Films', picture: '', drawing: 'films', tint: 5, videos: films }] : [], ...series ? [{ id: TV, name: 'TV', picture: '', drawing: 'tv', tint: 1, videos: series }] : [],
    ...k.shelves.map(s => ({ id: `${OWN}${s.id}`, name: s.name, picture: '', drawing: s.drawing, tint: s.tint, videos: s.videos.filter(v => sees(w, child, v)).length })).filter(s => s.videos),
    ...follows(k).filter(c => n[c.id]).map(c => ({ id: c.id, name: c.name, picture: c.thumbnail ? `/api/kids/channels/${encodeURIComponent(c.id)}/picture` : '', videos: n[c.id] })),
  ]
}
const finds = (q: string, ...texts: string[]) => bare(q).split(/\s+/).every(word => bare(texts.join(' ')).includes(word))
export function cards(w: World, child: number, { channel, stars = false, q = '', only = '', start = 0 }: { channel?: string | undefined; stars?: boolean; q?: string; only?: string; start?: number } = {}) {
  const k = kid(w, child), { part } = time(w, child), from = Math.max(0, start), forNow = (all: Dealt[]) => part !== 'evening' ? all : all.some(d => d.toGo <= SHORT) ? all.filter(d => d.toGo <= SHORT) : [...all].sort((a, b) => a.toGo - b.toGo).slice(0, 3)
  if (part === 'night') return []
  if (channel?.startsWith('cinema-')) return forNow(channel === FILMS || channel === TV ? titles(w, child).filter(d => d.card.channel === channel) : episodes(w, child, Number(channel.slice(TV.length + 1)))).map(d => d.card).slice(from, from + CARDS)
  const holds = holding(w, child), real = new Set(follows(k).map(c => c.id)), own = channel?.startsWith(OWN) ? Number(channel.slice(OWN.length)) : 0, turn: Record<string, number> = {}, found: Dealt[] = []
  for (const [vid, l] of Object.entries(w.state.lines[child] ?? {}).filter(([v]) => sees(w, child, v)).sort(([a, x], [b, y]) => x.placed < y.placed ? 1 : x.placed > y.placed ? -1 : a < b ? -1 : 1)) {
    if (channel && l.channel !== channel && !holds[vid]?.includes(own)) continue
    const v = w.facts.get(vid)!, star = !!w.state.later[child]?.[vid]
    if (stars && !star) continue
    const [t, seen] = w.state.times[child]?.[vid] ?? [0, ''], done = !!v.duration && t >= v.duration * WATCHED, under = own ? channel! : real.has(l.channel) || !holds[vid] ? l.channel : `${OWN}${holds[vid]![0]}`
    const place: Place = l.sent_by ? [-1, back(l.sent_at)] : t && !done ? [0, back(seen)] : !t ? [1, turn[under] = (turn[under] ?? 0) + 1, back(l.placed)] : [2, seen], what = done ? '' : t ? 'unfinished' : 'new', by = l.sent_by && w.state.people[l.sent_by]
    found.push({ place, toGo: v.duration ? v.duration - (done ? 0 : t) : Infinity, fits: !['new', 'unfinished'].includes(only) || only === what, also: v.channel_name, card: {
      id: vid, title: v.title, duration: v.duration, file_path: v.file_path, codec: v.codec, channel: under, time: done ? 0 : t, star, picture: `/api/kids/videos/${encodeURIComponent(vid)}/picture`, ...(by && { sent: { name: by.name, shape: by.shape, tint: by.tint } }) } })
  }
  if (stars || q) found.push(...titles(w, child).map((d, n) => ({ ...d, place: [3, n], fits: !stars || d.card.star })))
  else if (!channel) found.push(...going(w, child).map(d => ({ ...d, fits: only !== 'new' })))
  return sorted(forNow(found.filter(d => d.fits !== false))).filter(d => finds(q, d.card.title, d.also ?? '')).map(d => d.card).slice(from, from + CARDS)
}
function sign(w: World, child: number) {
  const k = kid(w, child)
  return mark([Object.entries(w.state.lines[child] ?? {}).filter(([, l]) => l.state === 'active').map(([v, l]) => [v, l.channel, l.placed, l.wrapped]), k.channels, w.state.later[child], k.shelves, k.films, k.called, k.set, asks(w, child), time(w, child).part, dayOf(w.now()), card(w, child)])
}
export const done = (w: World, child: number) => ({ ok: true, sign: sign(w, child) })
export function star(w: World, child: number, vid: string, on: boolean) {
  const v = theirFilm(w, child, vid)
  if (v) kid(w, child).films[v.film]!.star = Number(on)
  else if (!sees(w, child, vid)) throw missing()
  else if (on) of(w.state.later, child)[vid] = ['today', iso(w.now())]
  else delete w.state.later[child]?.[vid]
  return done(w, child)
}
export const howItIs = (w: World, child: number, vid: string) => ({ time: time(w, child), goes_on: mayPlay(w, child, vid), sign: sign(w, child), coming: null, present: present(w, child), games: games(w, child) })
export function hill(w: World, child: number) {
  const k = kid(w, child), names = Object.entries(k.called).map(([p, word]) => [w.state.people[p]!.name, word] as const)
  return {
    who: card(w, child), language: k.set.language, look: k.set.look, aloud: k.set.aloud, time: time(w, child), sign: sign(w, child), coming: null, present: present(w, child), games: games(w, child), asks: asks(w, child), guardians: names.map(([name]) => name),
    called: Object.fromEntries(names.filter(([, word]) => word)), stays: stays(w, child), channels: channels(w, child), videos: cards(w, child), leave: { pin: true, people: [] },
  }
}

// ── A present ──

const inside = (w: World, child: number) => Object.entries(w.state.lines[child] ?? {}).filter(([v, l]) => l.wrapped && l.state === 'active' && w.facts.get(v)?.file_path).sort(down(([, l]) => l.sent_at)).map(([id, l]) => {
  const { title, thumbnail, duration } = w.facts.get(id)!
  return { id, title, thumbnail, duration, by: l.sent_by, at: l.sent_at, asked: l.wrapped === 2 }
})
const forNow = (w: World, child: number, all: ReturnType<typeof inside>) => { const { part } = time(w, child); return part === 'night' ? [] : part === 'evening' ? all.filter(v => v.duration > 0 && v.duration <= SHORT) : all }
function present(w: World, child: number) {
  const all = inside(w, child), now = forNow(w, child, all).length
  return all.length ? { videos: now, later: all.length - now, from: [...new Set(all.map(v => v.by).filter(p => p !== null))].sort((a, b) => a - b).map(p => w.state.people[p]!.name) } : null
}
export function openPresent(w: World, child: number) {
  const out = new Set(forNow(w, child, inside(w, child)).map(v => v.id))
  unwrap(w, child, out)
  return { films: cards(w, child).filter(c => out.has(c.id)), sign: sign(w, child) }
}
export function unwrap(w: World, child: number, some?: Set<string>) { for (const [v, l] of Object.entries(w.state.lines[child] ?? {})) if (!some || some.has(v)) l.wrapped = 0 }

// ── The games ──

const inMenu = (k: Kid, game: string) => { const g = k.games[game]; if (!g) throw missing(); return g }
export function games(w: World, child: number) {
  const k = kid(w, child)
  return k.set.games ? { aloud: k.set.games_aloud, sounds: k.set.games_sounds !== false, puzzle: puzzle(w, child).map(v => w.facts.get(v)!.thumbnail!), left: toPlay(w, child), finish: !!k.set.finish && !today(k, w.now()).stopped, open: Object.fromEntries(Object.entries(k.games).filter(([, g]) => g.on).map(([name, g]) => [name, g.level])) } : null
}
const ofDay = (w: World, k: Kid, game: string) => { const days = k.days[game] ??= {}; return days[dayOf(w.now())] ??= [0, 0] }
export function played(w: World, child: number, seconds: unknown, game: string) {
  const k = kid(w, child), n = Math.max(0, Math.min(REPORT, Math.trunc(number(seconds)))), day = dayOf(w.now())
  const given = k.set.games_time !== 'free' || !byItself(w, child) ? Math.min(n, forGames(k, w.now())) : 0
  if (game in k.games && n) ofDay(w, k, game)[0] += n
  k.played[day] = (k.played[day] ?? 0) + n
  if (given) Object.assign(k, { more: forGames(k, w.now()) - given, before: [k.before[0], k.before[1] + given] })
  return howItIs(w, child, '')
}
export function finished(w: World, child: number, game: string, level: unknown) {
  const k = kid(w, child), g = inMenu(k, game)
  ofDay(w, k, game)[1]++
  if (level === g.level && g.level <= LEVELS) g.level++
  return { games: games(w, child) }
}
const levelOf = (level: unknown) => { if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > LEVELS) throw new No(400, `Choose a level from 1 to ${LEVELS}.`); return level }
export function allFrom(w: World, child: number, level: unknown) { const n = levelOf(level); const k = kid(w, child); for (const g of Object.values(k.games)) g.level = n; k.saves = k.saves?.sheet ? { sheet: k.saves.sheet } : {} }
/** Where it left its games, and an empty sheet to draw on. */
const canLeave = (k: ReturnType<typeof kid>, game: string) => { if (game !== 'sheet') inMenu(k, game) }, drop = (k: ReturnType<typeof kid>, game: string) => { k.saves = Object.fromEntries(Object.entries(k.saves ?? {}).filter(([g]) => g !== game)) }
export const saved = (w: World, child: number) => ({ saved: kid(w, child).saves ?? {} })
export function save(w: World, child: number, game: string, { level, state }: { level?: unknown; state?: unknown }) { const k = kid(w, child); canLeave(k, game); k.saves = { ...k.saves, [game]: { level: levelOf(level), state: state as object } }; return { ok: true } }
export function forget(w: World, child: number, game: string) { const k = kid(w, child); canLeave(k, game); drop(k, game); return { ok: true } }
export function changeGame(w: World, child: number, game: string, { on, level }: { on?: unknown; level?: unknown }) {
  const g = inMenu(kid(w, child), game)
  const n = level === undefined ? g.level : levelOf(level); if (level !== undefined) drop(kid(w, child), game)
  if (typeof on === 'boolean') g.on = on
  g.level = n
}
export function note(w: World, child: number, signs: unknown) {
  const k = kid(w, child), today_ = dayOf(w.now())
  for (const [name, skill, good] of signs as [string, string, boolean][]) {
    let s = k.signs.find(x => x.sign === name && x.skill === skill)
    if (!s) k.signs.push(s = { sign: name, skill, recent: '', times: 0, at: '' })
    Object.assign(s, { recent: (s.recent + (good ? '1' : '0')).slice(-RECENT), times: s.times + 1, at: today_ })
  }
  return { ok: true }
}
export function howItGoes(w: World, child: number) {
  const k = kid(w, child), since = dayOf(w.now() - (DAYS - 1) * DAY)
  return {
    days: DAYS, games: Object.fromEntries(Object.entries(k.days).filter(([g, d]) => g in k.games && Object.keys(d).length).map(([g, d]) => { const late = Object.entries(d).filter(([day]) => day >= since); return [g, { seconds: late.reduce((n, [, [s]]) => n + s, 0), levels: late.reduce((n, [, [, l]]) => n + l, 0), last: Object.keys(d).sort().at(-1) }] })),
    signs: [...k.signs].sort((a, b) => compare([a.sign, a.skill], [b.sign, b.skill])),
  }
}
export const drawings = (w: World, child: number) => ({ drawings: [...kid(w, child).drawings].reverse() })
export function hang(w: World, child: number, picture: string) {
  const k = kid(w, child)
  k.drawings = [...k.drawings, { id: ++w.state.n, made: iso(w.now()), picture }].slice(-HANG)
  return drawings(w, child)
}
export function takeDown(w: World, child: number, n: number) { const k = kid(w, child); k.drawings = k.drawings.filter(d => d.id !== n); return drawings(w, child) }

// ── Its questions ──

function add(w: World, child: number, kind: Wish['kind'], subject: string, facts: Record<string, unknown> = {}) {
  if (!w.state.wishes.some(r => r.person === child && r.kind === kind && r.subject === subject && !r.answer)) w.state.wishes.push({ id: ++w.state.n, person: child, kind, subject, facts, made: iso(w.now()), answer: '', answered: '', by: null })
}
function asksTime(w: World, child: number) {
  if (!['minutes', 'hours'].includes(time(w, child).why)) return ''
  const last = w.state.wishes.findLast(r => r.person === child && r.kind === 'time' && r.subject === dayOf(w.now())), may = kid(w, child).set.may_ask ? 'may' : ''
  return !last ? may : last.answer === '' ? 'asked' : last.answer === 'no' ? 'no' : may
}
const asked = (w: World, child: number, kind: Wish['kind']) => w.state.wishes.filter(r => r.person === child && r.kind === kind && !r.answer).map(r => r.subject)
const asks = (w: World, child: number) => ({ time: asksTime(w, child), subjects: asked(w, child, 'subject'), words: asked(w, child, 'words') })
export function ask(w: World, child: number, sent: Record<string, unknown>) {
  if (sent.time === true) {
    if (!['may', 'asked'].includes(asksTime(w, child))) throw new No(409, 'There is no more time to ask for now.')
    add(w, child, 'time', dayOf(w.now()))
  } else if ('words' in sent) {
    const text = String(sent.words ?? '').trim().replace(/\s+/g, ' ')
    if (!text || text.length > 80) throw new No(400, 'Say what it is about, in at most 80 letters.')
    add(w, child, 'words', text)
  } else {
    if (!SUBJECTS.includes(String(sent.subject))) throw new No(400, 'There is no such subject.')
    add(w, child, 'subject', String(sent.subject))
  }
  return { asks: asks(w, child), sign: sign(w, child) }
}
const isOpen = (w: World, r: Wish) => !r.answer && (r.kind !== 'time' || r.subject === dayOf(w.now()))
const shown = (w: World, r: Wish) => ({ id: r.id, kind: r.kind, subject: r.subject, who: card(w, r.person), made: r.made, ...r.facts })
const fresh = (w: World, child: number) => Object.entries(w.state.lines[child] ?? {}).filter(([v, l]) => l.state === 'waiting' && w.facts.get(v)?.file_path)
export function waiting(w: World, person: number, child?: number) {
  const those = childrenOf(w, person).filter(c => child === undefined || c === child)
  return [
    ...w.state.wishes.filter(r => those.includes(r.person) && isOpen(w, r)).map(r => { const t = time(w, r.person); return { ...shown(w, r), ...(r.kind === 'time' && { watched: t.watched, most: t.most, closes: kid(w, r.person).set.closes, games: !!kid(w, r.person).set.games && toPlay(w, r.person) !== null }) } }),
    ...those.flatMap(c => fresh(w, c).map(([id, l]) => { const v = w.facts.get(id)!; return { id, kind: 'new', who: card(w, c), made: l.since, title: v.title, channel: v.channel_name, duration: v.duration, file: v.file_path, adult: false } })).sort((a, b) => a.made < b.made ? -1 : a.made > b.made ? 1 : 0),
  ]
}
export const answered = (w: World, person: number) => w.state.wishes.filter(r => r.answer && childrenOf(w, person).includes(r.person) && r.answered > iso(w.now() - 30 * DAY)).sort(down(r => r.answered)).map(r => ({ ...shown(w, r), answer: r.answer, answered: r.answered, by: r.by === null ? null : card(w, r.by) }))
export const wishesOf = (w: World, person: number) => { const n: Record<string, number> = {}; for (const x of waiting(w, person)) n[x.who.id] = (n[x.who.id] ?? 0) + 1; return n }
const close = (w: World, r: Wish, answer: string, by: number, minutes?: number) => { Object.assign(r, { answer, answered: iso(w.now()), by }); if (minutes) r.facts.minutes = minutes }
/** Somebody gave time or stopped it on their own: nobody has to answer any more. */
export function settled(w: World, child: number, person: number, what: string, minutes?: number) { for (const r of w.state.wishes) if (r.person === child && r.kind === 'time' && !r.answer) close(w, r, what, person, minutes) }
export function answer(w: World, wish: number, person: number, what: string, minutes = 15) {
  const r = w.state.wishes.find(x => x.id === wish)
  if (!r) throw missing()
  looksAfter(w, person, r.person)
  if (!isOpen(w, r)) return { done: false }
  close(w, r, what, person, what === 'more' || what === 'games' ? minutes : undefined)
  if (what === 'more') more(w, r.person, minutes); else if (what === 'games') moreGames(w, r.person, minutes); else if (what === 'end') more(w, r.person, Number(r.facts.left) + 2)
  return { done: true }
}
export function judge(w: World, child: number, vid: string, person: number, what: string) {
  const l = w.state.lines[child]?.[vid], v = w.facts.get(vid)
  if (!l || !v) throw missing()
  if (l.state !== 'waiting') return { done: false }
  Object.assign(l, { state: what === 'show' ? 'active' : 'gone', placed: iso(w.now()), since: iso(w.now()) })
  w.state.wishes.push({ id: ++w.state.n, person: child, kind: 'new' as Wish['kind'], subject: vid, facts: { title: v.title, channel: v.channel_name }, made: iso(w.now()), answer: what, answered: iso(w.now()), by: person })
  return { done: true }
}

// ── For who looks after them ──

const active = (w: World, person: number, cid?: string) => Object.entries(w.state.lines[person] ?? {}).filter(([, l]) => l.state === 'active' && (cid === undefined || l.channel === cid))
const KEEPS = ['wanted', 'active', 'rejected', 'waiting']
/** Whether a single video was put under a channel where it did not come from. */
const attached = (w: World, vid: string, l: Line) => !['', 'uncategorized'].includes(l.channel) && (l.was === 'kept' || l.channel !== w.facts.get(vid)?.channel_id)
export function singles(w: World, child: number) {
  const holds = holding(w, child)
  return Object.entries(w.state.lines[child] ?? {}).filter(([v, l]) => ['active', 'waiting'].includes(l.state) && (l.channel === 'uncategorized' || l.sent_at || holds[v] || attached(w, v, l))).sort(down(([, l]) => l.since)).map(([id, l]) => {
    const v = w.facts.get(id)!, under = l.channel === 'uncategorized' ? '' : attached(w, id, l) ? l.channel : null
    return { id, title: v.title, thumbnail: v.thumbnail, duration: v.duration, channel: v.channel_name, under, state: l.state, wrapped: !!(l.state === 'active' && l.wrapped), watched: v.duration > 0 && (w.state.times[child]?.[id]?.[0] ?? 0) >= v.duration * WATCHED, own: holds[id] ?? [], file: v.file_path }
  })
}
/** All of a child, as its page has it. */
export function about(w: World, person: number, child: number) {
  const k = looksAfter(w, person, child), { space } = w.said[1]![`/api/children/${child}`] as { space: object }, lines = w.state.lines[child] ?? {}, does = Object.keys(k.called).map(Number)
  return {
    ...card(w, child), ...k.set, time: time(w, child), space, guardians: does.map(p => ({ ...card(w, p), called: k.called[p]! })), could: Object.values(w.state.people).filter(p => p.role === 'admin' && !does.includes(p.id)).map(p => card(w, p.id)),
    channels: k.channels.map(c => ({ ...c, videos: active(w, c.how === 'no' ? person : child, c.id).length })), own: k.shelves.map(s => ({ ...s, videos: s.videos.filter(v => KEEPS.includes(lines[v]?.state ?? '')).length })),
    wishes: waiting(w, person, child), singles: singles(w, child).length, present: inside(w, child), films: w.state.people[person]!.role === 'admin' ? { given: Object.keys(k.films).length } : null,
    play: { played: inGames(k, w.now()), left: toPlay(w, child), more: forGames(k, w.now()), games: k.games, drawings: k.drawings.length },
  }
}
const nowhere = (k: Kid, vid: string) => { for (const s of k.shelves) s.videos = s.videos.filter(v => v !== vid) }
const give = (w: World, child: number, vid: string, cid: string, l: Partial<Line> = {}) => { const now = iso(w.now()); of(w.state.lines, child)[vid] = { state: 'active', was: '', channel: cid, placed: now, since: now, sent_by: null, note: '', sent_at: '', wrapped: 0, ...l } }
export function takeBack(w: World, child: number, vid: string) { lists.remove(w, child, vid); nowhere(kid(w, child), vid) }
export function toPick(w: World, person: number, child: number, cid: string) {
  const mine = w.state.lines[person] ?? {}, its_ = w.state.lines[child] ?? {}
  return [...w.facts.values()].filter(v => v.file_path && ((mine[v.id]?.state === 'active' && mine[v.id]!.channel === cid) || (['active', 'waiting'].includes(its_[v.id]?.state ?? '') && its_[v.id]!.channel === cid))).sort(inTurn(down(v => v.upload_date), down(v => v.id)))
    .map(v => ({ id: v.id, title: v.title, thumbnail: v.thumbnail, duration: v.duration, adult: false, there: its_[v.id]?.state === 'active', waits: its_[v.id]?.state === 'waiting', file: v.file_path }))
}
export function exactly(w: World, person: number, child: number, cid: string, picked: string[]) {
  for (const v of toPick(w, person, child, cid)) {
    if (picked.includes(v.id)) { if (!v.there) give(w, child, v.id, cid, { placed: w.state.lines[person]?.[v.id]?.placed ?? iso(w.now()) }) } else if (v.there) takeBack(w, child, v.id)
  }
}
export function channelFor(w: World, person: number, child: number, cid: string, { how = 'all', videos }: { how?: string; videos?: string[] }) {
  const c = kid(w, child).channels.find(x => x.id === cid)
  if (!c || !['all', 'first', 'only'].includes(how)) throw missing()
  Object.assign(c, { how, keep_last_n: c.keep_last_n ?? 0, max_storage_gb: c.max_storage_gb ?? 0, skip_shorts: c.skip_shorts ?? false })
  if (how === 'all') { for (const [vid, l] of active(w, person, cid)) if (!w.state.lines[child]?.[vid]) give(w, child, vid, cid, { placed: l.placed }) } else if (videos) exactly(w, person, child, cid, videos)
}
export function takeAway(w: World, child: number, cid: string) {
  const k = kid(w, child), c = k.channels.find(x => x.id === cid), all = w.state.lines[child] ?? {}
  if (!c) throw missing()
  c.how = 'no'; delete c.keep_last_n; delete c.max_storage_gb; delete c.skip_shorts
  for (const [vid, l] of Object.entries(all)) if (l.channel === cid) { delete all[vid]; nowhere(k, vid); for (const t of [w.state.times, w.state.later]) delete t[child]?.[vid] }
}
export function send(w: World, person: number, child: number, vid: string, { own, under, wish }: { own?: number; under?: string; wish?: number } = {}) {
  const had = w.state.lines[child]?.[vid], asked_ = w.state.wishes.find(r => r.id === wish && r.person === child && isOpen(w, r))
  if (!((own !== undefined || under !== undefined) && had?.state === 'active')) lists.sent(w, person, child, vid, { asked: !!asked_ })
  if (own !== undefined) { const s = shelf(w, child, own); if (!s.videos.includes(vid)) s.videos.push(vid) }
  if (under) putUnder(w, child, vid, under)
  if (asked_) close(w, asked_, 'sent', person)
}
export function putUnder(w: World, child: number, vid: string, cid: string) { const l = lists.line(w, child, vid), to = cid || 'uncategorized'; if (l.channel !== to) Object.assign(l, { channel: to, was: cid ? 'kept' : '' }) }
export function shelf(w: World, child: number, n: number) { const s = kid(w, child).shelves.find(x => x.id === n); if (!s) throw missing(); return s }
/** The videos of which a grown-up chose the picture for the puzzle, and all there is to choose from. */
const puzzle = (w: World, child: number) => (kid(w, child).puzzle ?? []).filter(v => w.state.lines[child]?.[v]?.state === 'active')
export function toPuzzle(w: World, child: number) {
  const chosen = puzzle(w, child)
  return { pictures: Object.entries(w.state.lines[child] ?? {}).filter(([, l]) => l.state === 'active').sort(down(([, l]) => l.placed)).map(([id]) => ({ id, title: w.facts.get(id)!.title, thumbnail: w.facts.get(id)!.thumbnail, chosen: chosen.includes(id) })) }
}
export const inShelf = (w: World, child: number, n: number) => ({ videos: singles(w, child).filter(v => v.own.includes(n)) })

const WORDS: Record<string, RegExp | null> = {
  trains: /\b(?:trains?|trein\w*|locomot\w*|railway\w*|trams?|metro)\b/, sea: /\b(?:seas?|ocean\w*|fish|whale\w*|kelp|reef\w*|tide\w*|zee|vis)\b/, space: /\b(?:space|planet\w*|rocket\w*|moons?|stars?|maan|raket\w*)\b/, boats: /\b(?:boat\w*|ships?|harbou?r\w*|ferry|canal|hull|boten|boot)\b/,
  bikes: /\b(?:bikes?|bicycle\w*|cycling|fiets\w*)\b/, plants: /\b(?:plants?|garden\w*|flower\w*|trees?|greenhouse|tuin)\b/, music: /\b(?:music|songs?|synth\w*|piano|muziek)\b/, cooking: /\b(?:cook\w*|recipe\w*|bak(?:e|ing)|cake\w*|bread|kok\w*|pan)\b/, surprise: null,
}
export function find(w: World, person: number, child: number, subject: string | null, q: string | null) {
  const own = subject === null ? undefined : WORDS[subject], words = bare(q ?? '').split(/\s+/).filter(Boolean), its_ = w.state.lines[child] ?? {}, first: object[] = [], then_: object[] = []
  if (subject !== null && own === undefined) throw new No(400, 'There is no such subject.')
  const fits = (text: string) => own ? own.test(text) : words.length > 0 && words.every(x => text.includes(x))
  for (const [id] of active(w, person).filter(([v]) => w.facts.get(v)?.file_path).sort(down(([, x]) => x.placed))) {
    const v = w.facts.get(id)!, has = its_[id], there = KEEPS.includes(has?.state ?? ''), found = { id, title: v.title, channel: v.channel_name, duration: v.duration, thumbnail: v.thumbnail, there, stands: there ? has!.channel : '', fixed: there && has!.channel !== 'uncategorized' && !attached(w, id, has!), file: v.file_path }
    if (own === null) { if (!there) first.push(found) } else if (fits(bare(v.title))) first.push(found); else if (fits(bare(`${v.title} ${v.channel_name}`))) then_.push(found)
  }
  return [...first, ...then_].slice(0, MOST_FOUND)
}
/** What it watched in the last seven days, the last first. */
export function watched(w: World, child: number) {
  const since = iso(w.now() - 7 * DAY)
  const videos = Object.entries(w.state.times[child] ?? {}).filter(([id, t]) => t[1] > since && w.facts.has(id)).map(([id, [t, at_]]) => { const v = w.facts.get(id)!; return { id, title: v.title, thumbnail: v.thumbnail, at: at_, time: t, duration: v.duration, file: v.file_path } })
  const films = Object.entries(w.state.places[child] ?? {}).filter(([, p]) => p.at > since).flatMap(([id, p]) => {
    const v = w.parts.find(x => x.id === id), f = v && w.titles.get(v.film)
    return f ? [{ id, title: f.kind === 'film' ? called(f) : `${called(f)}: ${v.says.title || v.name || `Episode ${v.episode}`}`, at: p.at, time: p.seen && !p.time ? p.duration : p.time, duration: p.duration, film: true }] : []
  })
  return [...videos, ...films].sort(down(v => v.at)).slice(0, 100)
}
export const filmsToPick = (w: World, child: number) => ({ may: true, titles: [...w.titles.values()].map(f => { const { id, kind, title, also, year, age, minutes, videos, seasons, poster } = cinema.title(w, child, f); return { id, kind, title, also, year, age, minutes, videos, seasons, poster, on: id in kid(w, child).films } }) })
export function pickFilm(w: World, child: number, n: number, on: boolean) {
  const k = kid(w, child)
  if (!w.titles.has(n)) throw missing()
  if (!on) delete k.films[n]; else k.films[n] ??= { star: 0, at: iso(w.now()) }
  return { given: Object.keys(k.films).length, on }
}
