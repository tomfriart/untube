/** Answers the page as UnTube's server does, from what was recorded and from what this visitor changed. Nothing leaves the browser. */
import * as cinema from './cinema'
import * as kids from './kids'
import * as lists from './lists'
import { SCENES, sceneOf } from './scenes'
import { bare, iso, mark, missing, No, world, type Base, type List, type State, type World } from './world'

export interface Answer { status: number; body: unknown }
export interface Demo { answer: (method: string, path: string, body?: unknown) => Answer; state: () => State; world: World }

const SAYS = {
  server: { en: 'This is a demo without a server, so this does not work here.', nl: 'Dit is een demo zonder server, dus dit werkt hier niet.' },
  names: { en: 'In this demo you are Robin or Sam, with any password.', nl: 'In deze demo ben je Robin of Sam, met elk wachtwoord.' },
}
/** Who can be opened here. The others only have a name. */
const KNOWN = ['Robin', 'Sam', 'Finn', 'Lou']
type Sent = Record<string, unknown>
interface Asked { w: World; me: number; at: string[]; q: URLSearchParams; sent: Sent; language: 'en' | 'nl' }
type Level = 'open' | 'child' | 'member' | 'admin'
type Route = [method: string, path: RegExp, level: Level, does: (a: Asked) => unknown]

const text = (v: unknown) => typeof v === 'string' ? v : ''
const strings = (v: unknown) => Array.isArray(v) ? v.filter(x => typeof x === 'string') : []
const ok = () => ({ ok: true })
const route = (method: string, path: string, level: Level, does: (a: Asked) => unknown): Route => [method, new RegExp(`^/api/${path.replaceAll('#', '(\\d+)').replaceAll('*', '([^/]+)')}$`), level, does]
const no = (w: World, what: keyof typeof SAYS = 'server', status = 409) => new No(status, SAYS[what][language(w)])
function language(w: World): 'en' | 'nl' {
  const kid = w.state.who === null ? undefined : w.state.kids[w.state.who]
  return kid ? kid.set.language as 'en' | 'nl' : w.language()
}

/** What the server said to somebody, to be changed here. */
function own<T extends object>(w: World, person: number, path: string): T {
  const all = w.state.said[person] ??= {}, was = w.said[person]?.[path]
  if (!(path in all)) { if (was === undefined || typeof was !== 'object') throw missing(); all[path] = structuredClone(was) }
  return all[path] as T
}
/** What is about everybody was recorded for the admin. */
const recorded = (w: World, person: number, path: string) => lists.said(w, person, path)
const listOf = (w: World, me: number, id: string): List => { const l = w.state.lists.find(x => x.id === id && x.person === me); if (!l) throw missing(); return l }
const listShown = (l: List) => ({ created_at: l.created_at, description: l.description, id: l.id, name: l.name, updated_at: l.updated_at })
const touched = (w: World, l: List) => { l.updated_at = iso(w.now()) }
const listsOf = (w: World, me: number) => w.state.lists.filter(l => l.person === me).sort((a, b) => a.updated_at < b.updated_at ? 1 : a.updated_at > b.updated_at ? -1 : a.name < b.name ? -1 : 1)

function me(w: World, person: number) {
  const own = kids.card(w, person), kid = w.state.kids[person], card = (p: number) => kids.card(w, p)
  if (kid) return { always: null, asks: false, children: [], idle: 30, language: kid.set.language, may_look: false, others: [], password_at: '', pin: 0, shared: false, ...own }
  return { ...recorded(w, person, '/api/me') as object, ...own, others: Object.keys(w.state.people).map(Number).filter(p => p !== person).map(card), children: kids.childrenOf(w, person).map(card) }
}
const guests = (w: World) => Object.values(w.state.people).filter(p => KNOWN.includes(p.name) || p.role === 'child').map(p => ({ ...kids.card(w, p.id), pin: p.role === 'child' ? 0 : 4 }))
function enter(w: World, person: number | undefined) {
  if (person === undefined || !guests(w).some(p => p.id === person)) throw missing()
  w.state.who = person
  return { ok: true, person, look: {} }
}

/** Everything of a channel, as if YouTube said it. It has no Shorts. */
function browse({ w, me: person, at, q }: Asked, status: (id: string) => string) {
  if (q.get('shorts')) return []
  const cid = at.at(-1)!, words = bare(q.get('q') ?? '').split(/\s+/).filter(Boolean), from = Number(q.get('from')) || 0, most = Number(q.get('max')) || 50
  return [...w.facts.values()].filter(v => (cid === 'uncategorized' ? w.state.lines[person]?.[v.id]?.channel === cid : v.channel_id === cid) && words.every(x => bare(v.title).includes(x))).sort((a, b) => a.upload_date < b.upload_date ? 1 : -1).slice(from, from + most)
    .map(v => ({ id: v.id, short: false, title: v.title, duration: v.duration, upload_date: v.upload_date, thumbnail: v.thumbnail, channel_id: v.channel_id, channel_name: v.channel_name, file: v.file_path, status: status(v.id) }))
}
const changeCard = (w: World, person: number, sent: Sent) => { const c = w.state.people[person]!; if (text(sent.name).trim()) c.name = text(sent.name).trim(); if (typeof sent.shape === 'string') c.shape = sent.shape; if (typeof sent.tint === 'number') c.tint = sent.tint; if (typeof sent.wears === 'string') c.wears = sent.wears === '//' ? '' : sent.wears }
const childOf = ({ w, me: person, at }: Asked) => { const child = Number(at[0]); kids.looksAfter(w, person, child); return child }
/** Does something about a child, and answers with all of it. */
const child = (does: (a: Asked, child: number) => void) => (a: Asked) => { const c = childOf(a); does(a, c); return kids.about(a.w, a.me, c) }
/** A thing in one of the simple lists of the settings. */
const collection = (path: string, makes: (sent: Sent, a: Asked) => object): Route[] => [
  route('POST', path, 'member', a => { const n = ++a.w.state.n; own<object[]>(a.w, a.me, `/api/${path}`).push({ id: n, created_at: iso(a.w.now()), ...makes(a.sent, a) }); return { ok: true, id: n, ...makes(a.sent, a) } }),
  route('PUT', `${path}/#`, 'member', a => { const it = own<{ id: number }[]>(a.w, a.me, `/api/${path}`).find(x => x.id === Number(a.at[0])); if (!it) throw missing(); Object.assign(it, a.sent); return ok() }),
]

const ROUTES: Route[] = [
  // ── The door ──
  route('GET', 'door', 'open', ({ w }) => ({ ...w.said[1]!['/api/door'] as object, at: w.state.who === null ? 'who' : 'in', people: guests(w) })),
  route('POST', 'door/open', 'open', ({ w, sent }) => enter(w, Number(sent.person))),
  route('POST', 'door/sign-in', 'open', ({ w, sent }) => { const who = guests(w).find(p => p.role !== 'child' && p.name.toLowerCase() === text(sent.name).trim().toLowerCase()); if (!who) throw no(w, 'names', 403); return enter(w, who.id) }),
  route('POST', 'door/(leave|sign-out)', 'open', ({ w }) => { w.state.who = null; return { ok: true, at: 'who' } }),
  route('DELETE', 'door/arrived', 'open', ok),
  route('POST', 'door/prove', 'member', ok),
  route('PUT', 'door/always', 'member', ({ w, me: person, sent }) => { own<Sent>(w, person, '/api/me').always = sent.person ?? null; return ok() }),
  route('GET', 'me', 'child', ({ w, me: person }) => me(w, person)),
  route('PUT', 'me', 'member', ({ w, me: person, sent }) => { changeCard(w, person, sent); Object.assign(own(w, person, '/api/me'), sent); return me(w, person) }),
  route('PUT', 'me/pin', 'member', ({ w, me: person, sent }) => { own<Sent>(w, person, '/api/me').pin = text(sent.pin).length; return me(w, person) }),
  route('PUT', 'me/password', 'member', ok),
  route('GET', 'me/outside', 'member', () => ({ back: false, bad: '' })),
  route('GET', 'together/way', 'member', () => ({ links: 'unknown', at: '' })),

  // ── The lists ──
  route('GET', 'changes', 'member', ({ w, me: person }) => {
    const waits = kids.waiting(w, person), admin = w.state.people[person]!.role === 'admin'
    return { topics: { ...lists.topics(w, person), me: mark(me(w, person)), asked: mark([waits, kids.answered(w, person)]) }, counts: { ...lists.counts(w, person), requests: admin ? (recorded(w, person, '/api/admin/requests') as { waiting?: unknown[] } | undefined)?.waiting?.length ?? 0 : 0, wishes: kids.wishesOf(w, person) }, downloads: [], coming: [], together: [] }
  }),
  route('GET', 'feed', 'member', ({ w, me: person, q }) => lists.feed(w, person, q)),
  route('POST', 'feed/watched', 'member', ({ w, me: person, sent }) => lists.allWatched(w, person, sent)),
  route('GET', 'watch/*', 'member', ({ w, me: person, at }) => lists.video(w, person, at[0]!)),
  route('PUT', 'progress/*', 'member', ({ w, me: person, at, sent }) => { lists.line(w, person, at[0]!); lists.setTime(w, person, at[0]!, Number(sent.time) || 0); return ok() }),
  route('POST', 'watch-stats', 'child', ({ w, me: person, sent }) => { const all = own<Record<string, number>>(w, person, '/api/watch-stats'); for (const k of Object.keys(all)) all[k]! += Math.max(0, Math.min(60, Number(sent.seconds) || 0)); return ok() }),
  route('POST', 'seen', 'member', ({ w, me: person, sent }) => { (w.state.seen[person] ??= {})[text(sent.video_id)] = 1; return ok() }),
  route('POST', 'watch-later', 'member', ({ w, me: person, sent }) => { const vid = text(sent.video_id); lists.line(w, person, vid); (w.state.later[person] ??= {})[vid] = [text(sent.bucket) || 'today', iso(w.now())]; return ok() }),
  route('DELETE', 'watch-later/*', 'member', ({ w, me: person, at }) => { delete w.state.later[person]?.[at[0]!]; return ok() }),
  route('DELETE', 'sent/*', 'member', ({ w, me: person, at }) => { lists.opened(w, person, at[0]!); return ok() }),
  route('POST', 'videos/*/archive', 'member', ({ w, me: person, at }) => { lists.reject(w, person, at[0]!); return ok() }),
  route('POST', 'videos/*/restore', 'member', ({ w, me: person, at }) => { const back = lists.restore(w, person, at[0]!); if (!back) throw no(w); return back }),
  route('POST', 'videos/*/remove', 'member', ({ w, me: person, at }) => { if (lists.line(w, person, at[0]!).state !== 'removed') throw new No(409, 'Only deleted videos can be removed'); lists.forget(w, person, at[0]!); return ok() }),
  route('DELETE', 'videos/*', 'member', ({ w, me: person, at }) => { lists.remove(w, person, at[0]!); return ok() }),
  route('GET', 'videos/*/kept', 'member', ({ w, me: person, at }) => ({ days: 7, others: lists.kept(w, person, [at[0]!]) > 0 })),
  route('POST', 'videos/*/send', 'member', ({ w, me: person, at, sent }) => {
    for (const to of [sent.to].flat().map(Number)) { if (!w.state.people[to]) throw missing(); if (w.state.kids[to]) { kids.looksAfter(w, person, to); kids.send(w, person, to, at[0]!) } else lists.sent(w, person, to, at[0]!, { note: text(sent.note) }) }
    return ok()
  }),
  route('GET', 'videos/*/resolution', 'child', ({ w, at }) => ({ height: w.facts.get(at[0]!)?.height ?? 0 })),
  route('GET', 'videos/*/storyboard', 'child', ({ w, at }) => { const v = w.facts.get(at[0]!); if (!v) throw missing(); return board(v.duration) }),
  route('GET', 'videos/*/subtitles', 'child', () => ['en', 'nl'].map(lang => ({ default: false, lang, url: `./s/${lang}.vtt` }))),
  route('GET', 'comments/*', 'member', () => ({ comments: [] })),
  route('GET', 'sponsorblock/*', 'child', () => []),
  route('GET', 'dearrow/*', 'member', () => ({ thumbnail: null, title: null })),

  // ── Channels, playlists, tags and rules ──
  route('GET', 'channels', 'member', ({ w, me: person }) => lists.channels(w, person)),
  route('GET', 'channels/*/kept', 'member', ({ w, me: person, at }) => { const mine = Object.entries(w.state.lines[person] ?? {}).filter(([, l]) => l.channel === at[0] && l.state === 'active').map(([v]) => v); return { days: 7, others: lists.kept(w, person, mine), videos: mine.length } }),
  route('GET', 'channels/*/health', 'member', () => ({ ok: true })),
  route('GET', 'channels/*/browse', 'member', a => browse(a, id => { const l = a.w.state.lines[a.me]?.[id]; return !l || l.state === 'gone' ? 'available' : l.state === 'removed' ? 'deleted' : 'downloaded' })),
  route('PUT', 'channels/*(?:/speed)?', 'member', ({ w, me: person, at, sent }) => { const c = own<{ id: string }[]>(w, person, '/api/channels?latest=1').find(x => x.id === at[0]); if (!c) throw missing(); Object.assign(c, 'speed' in sent ? { playback_speed: sent.speed } : sent); return ok() }),
  route('DELETE', 'channels/*', 'member', ({ w, me: person, at, q }) => {
    const all = own<{ id: string }[]>(w, person, '/api/channels?latest=1'), i = all.findIndex(c => c.id === at[0])
    if (i < 0) throw missing()
    all.splice(i, 1)
    if (!q.get('keep_files')) for (const [vid, l] of Object.entries(w.state.lines[person] ?? {})) if (l.channel === at[0]) lists.forget(w, person, vid)
    return ok()
  }),
  route('POST', 'channels/*/tags', 'member', ({ w, me: person, at, sent }) => { const t = (recorded(w, person, '/api/tags') as { id: number }[]).find(x => x.id === sent.tag_id); if (!t) throw missing(); own<object[]>(w, person, `/api/channels/${at[0]}/tags`).push(t); return ok() }),
  route('GET', 'playlists', 'member', ({ w, me: person }) => listsOf(w, person).map(l => ({ ...listShown(l), video_count: l.videos.length }))),
  route('POST', 'playlists', 'member', ({ w, me: person, sent }) => {
    const name = text(sent.name).trim(), now = iso(w.now()), l: List = { id: `pl_${++w.state.n}`, person, name, description: text(sent.description), created_at: now, updated_at: now, videos: [] }
    if (!name) throw new No(400, 'Name is required')
    w.state.lists.push(l)
    return listShown(l)
  }),
  route('GET', 'playlists/for-video/*', 'member', ({ w, me: person, at }) => listsOf(w, person).filter(l => l.videos.some(v => v.id === at[0])).map(listShown)),
  route('PUT', 'playlists/*', 'member', ({ w, me: person, at, sent }) => { const l = listOf(w, person, at[0]!); l.name = text(sent.name).trim() || l.name; if (typeof sent.description === 'string') l.description = sent.description; touched(w, l); return listShown(l) }),
  route('DELETE', 'playlists/*', 'member', ({ w, me: person, at }) => { const l = listOf(w, person, at[0]!); w.state.lists = w.state.lists.filter(x => x !== l); return ok() }),
  route('POST', 'playlists/*/videos', 'member', ({ w, me: person, at, sent }) => {
    const l = listOf(w, person, at[0]!), film = new Set(w.parts.map(p => p.id)), add = strings(sent.video_ids).filter(id => !l.videos.some(v => v.id === id) && (film.has(id) || w.state.lines[person]?.[id]))
    l.videos.push(...add.map(id => ({ id, ...(film.has(id) && { film: true as const }) }))); touched(w, l)
    return { ok: true, added: add.length }
  }),
  route('DELETE', 'playlists/*/videos/*', 'member', ({ w, me: person, at }) => { const l = listOf(w, person, at[0]!); l.videos = l.videos.filter(v => v.id !== at[1]); touched(w, l); return ok() }),
  route('PUT', 'playlists/*/reorder', 'member', ({ w, me: person, at, sent }) => { const l = listOf(w, person, at[0]!), order = strings(sent.order), place = (v: { id: string }) => { const i = order.indexOf(v.id); return i < 0 ? order.length : i }; l.videos.sort((a, b) => place(a) - place(b)); return ok() }),
  ...collection('tags', sent => ({ name: text(sent.name).trim(), color: text(sent.color) || '#6366f1', channel_count: 0, video_count: 0 })),
  ...collection('rules', sent => ({ name: '', match_type: 'contains', field: 'title', action: 'tag', tag_id: null, enabled: 1, ...sent })),

  // ── Cinema ──
  route('GET', 'films/home', 'admin', ({ w, me: person, q }) => cinema.home(w, person, q.get('tab') ?? 'home', q.get('folder'))),
  route('GET', 'films/titles', 'admin', ({ w, me: person, q }) => cinema.titles(w, person, q)),
  route('GET', 'films/title/#', 'admin', ({ w, me: person, at, language: l }) => cinema.about(w, person, Number(at[0]), l)),
  route('GET', 'films/title/#/own', 'admin', ({ w, at }) => { const f = w.titles.get(Number(at[0])); if (!f) throw missing(); return { chosen: false, key: false, name: f.name, own: {}, poster: false, tmdb: f.id, year: f.year } }),
  route('GET', 'films/find', 'admin', ({ w, me: person, q }) => cinema.find(w, person, q.get('q') ?? '')),
  route('GET', 'films/any', 'admin', ({ w, me: person, q }) => cinema.any(w, person, q)),
  route('GET', 'films/look', 'admin', ({ w, me: person }) => ({ ...recorded(w, person, '/api/films/look') as object, busy: false, percent: 0 })),
  route('PUT', 'films/seen', 'admin', ({ w, me: person, sent }) => { cinema.seen(w, person, strings(sent.videos), sent.on === true); return ok() }),
  route('DELETE', 'films/going/#', 'admin', ({ w, me: person, at }) => { cinema.leaveOut(w, person, Number(at[0])); return ok() }),
  route('PUT', 'films/*/progress', 'child', ({ w, me: person, at, sent }) => { cinema.save(w, person, at[0]!, sent.time, sent.duration); return ok() }),
  route('PUT', 'films/*/subtitles/*', 'admin', ok),
  route('GET', 'films/*/board', 'child', ({ w, at }) => { const v = w.parts.find(p => p.id === at[0]); if (!v) throw missing(); return { ...board(v.seconds), more: false } }),
  route('GET', 'films/*', 'child', ({ w, me: person, at, language: l }) => { if (w.state.kids[person] ? !kids.theirs(w, person, at[0]!) : w.state.people[person]!.role !== 'admin') throw missing(); return cinema.plays(w, person, at[0]!, l) }),

  // ── A child ──
  route('GET', 'kids', 'child', ({ w, me: c }) => kids.hill(w, c)),
  route('GET', 'kids/now', 'child', ({ w, me: c, q }) => kids.howItIs(w, c, q.get('video') ?? '')),
  route('GET', 'kids/videos', 'child', ({ w, me: c, q }) => kids.cards(w, c, { channel: q.get('channel') ?? undefined, stars: !!q.get('stars'), q: q.get('q') ?? '', only: q.get('only') ?? '', start: Number(q.get('start')) || 0 })),
  route('POST', 'kids/playing', 'child', ({ w, me: c, sent }) => kids.playing(w, c, sent)),
  route('POST', 'kids/present', 'child', ({ w, me: c }) => kids.openPresent(w, c)),
  route('PUT', 'kids/videos/*/star', 'child', ({ w, me: c, at }) => kids.star(w, c, at[0]!, true)),
  route('DELETE', 'kids/videos/*/star', 'child', ({ w, me: c, at }) => kids.star(w, c, at[0]!, false)),
  route('PUT', 'kids/me', 'child', ({ w, me: c, sent }) => { changeCard(w, c, { shape: sent.shape, tint: sent.tint, wears: sent.wears }); return kids.done(w, c) }),
  route('POST', 'kids/ask', 'child', ({ w, me: c, sent }) => kids.ask(w, c, sent)),
  route('POST', 'kids/games/playing', 'child', ({ w, me: c, sent }) => kids.played(w, c, sent.seconds, text(sent.game))),
  route('POST', 'kids/games/signs', 'child', ({ w, me: c, sent }) => kids.note(w, c, sent.signs)),
  route('GET', 'kids/games/saved', 'child', ({ w, me: c }) => kids.saved(w, c)),
  route('PUT', 'kids/games/*/saved', 'child', ({ w, me: c, at, sent }) => kids.save(w, c, at[0]!, sent)),
  route('DELETE', 'kids/games/*/saved', 'child', ({ w, me: c, at }) => kids.forget(w, c, at[0]!)),
  route('POST', 'kids/games/*', 'child', ({ w, me: c, at, sent }) => kids.finished(w, c, at[0]!, sent.level)),
  route('GET', 'kids/drawings', 'child', ({ w, me: c }) => kids.drawings(w, c)),
  route('POST', 'kids/drawings', 'child', ({ w, me: c, sent }) => kids.hang(w, c, text(sent.picture))),
  route('POST', 'kids/leave', 'child', ({ w }) => { w.state.who = null; return { ok: true, at: 'who' } }),

  // ── For who looks after one ──
  route('GET', 'children/wishes', 'member', ({ w, me: person }) => ({ waiting: kids.waiting(w, person), answered: kids.answered(w, person) })),
  route('POST', 'children/wishes/#', 'member', ({ w, me: person, at, sent }) => kids.answer(w, Number(at[0]), person, text(sent.answer), Number(sent.minutes) || undefined)),
  route('GET', 'children/#', 'member', child(() => {})),
  route('PUT', 'children/#', 'member', child(({ w, sent }, c) => { Object.assign(kids.kid(w, c).set, sent) })),
  route('PUT', 'children/#/pin', 'member', child(({ w, sent }, c) => { kids.kid(w, c).set.leave_digits = text(sent.pin).length })),
  route('POST', 'children/#/present', 'member', child(({ w }, c) => kids.unwrap(w, c))),
  route('POST', 'children/#/more', 'member', child(({ w, me: person, sent }, c) => { kids.more(w, c, sent.minutes); kids.settled(w, c, person, 'more', Number(sent.minutes)) })),
  route('POST', 'children/#/reset', 'member', child(({ w, me: person }, c) => { kids.reset(w, c); kids.settled(w, c, person, 'more') })),
  route('POST', 'children/#/stop', 'member', child(({ w, me: person }, c) => { kids.stop(w, c); kids.settled(w, c, person, 'no') })),
  route('PUT', 'children/#/guardians', 'member', a => {
    const c = childOf(a), k = kids.kid(a.w, c), who = (Array.isArray(a.sent.people) ? a.sent.people : []).map(Number)
    if (!who.length) throw new No(400, 'Choose who looks after the child.')
    k.called = Object.fromEntries(who.map(p => [p, k.called[p] ?? '']))
    return who.includes(a.me) ? kids.about(a.w, a.me, c) : { mine: false }
  }),
  route('PUT', 'children/#/guardians/#', 'member', child(({ w, at, sent }, c) => { const k = kids.kid(w, c); if (!(at[1]! in k.called)) throw missing(); k.called[at[1]!] = text(sent.called) })),
  route('PUT', 'children/#/channels/*', 'member', child(({ w, me: person, at, sent }, c) => kids.channelFor(w, person, c, at[1]!, { ...(typeof sent.how === 'string' && { how: sent.how }), ...(Array.isArray(sent.videos) && { videos: strings(sent.videos) }) }))),
  route('DELETE', 'children/#/channels/*', 'member', child(({ w, at }, c) => kids.takeAway(w, c, at[1]!))),
  route('PUT', 'children/#/channels/*/options', 'member', child(({ w, at, sent }, c) => { const ch = kids.kid(w, c).channels.find(x => x.id === at[1]); if (!ch) throw missing(); Object.assign(ch, sent) })),
  route('GET', 'children/#/channels/*/videos', 'member', a => kids.toPick(a.w, a.me, childOf(a), a.at[1]!)),
  route('PUT', 'children/#/channels/*/videos', 'member', child(({ w, me: person, at, sent }, c) => kids.exactly(w, person, c, at[1]!, strings(sent.videos)))),
  route('GET', 'children/#/channels/*/browse', 'member', a => { const c = childOf(a); return browse(a, id => { const l = a.w.state.lines[c]?.[id]; return !l || !['active', 'waiting'].includes(l.state) ? 'available' : l.channel === 'uncategorized' ? 'single' : l.state === 'active' ? 'downloaded' : 'waiting' }) }),
  route('POST', 'children/#/channels/*/picked', 'member', a => {
    const c = childOf(a), mine = kids.toPick(a.w, a.me, c, a.at[1]!), some = (Array.isArray(a.sent.videos) ? a.sent.videos as { id: string }[] : []).map(v => v.id).filter(v => mine.some(x => x.id === v))
    if (!some.length) throw no(a.w)
    kids.exactly(a.w, a.me, c, a.at[1]!, [...mine.filter(v => v.there).map(v => v.id), ...some])
    return { given: some.length, coming: 0, too_long: 0 }
  }),
  route('GET', 'children/#/videos', 'member', a => ({ videos: kids.singles(a.w, childOf(a)) })),
  route('POST', 'children/#/videos', 'member', a => { const { own: o, under, wish } = a.sent; if (!a.w.facts.has(text(a.sent.video))) throw no(a.w); kids.send(a.w, a.me, childOf(a), text(a.sent.video), { ...(typeof o === 'number' && { own: o }), ...(typeof under === 'string' && { under }), ...(typeof wish === 'number' && { wish }) }); return ok() }),
  route('POST', 'children/#/videos/*', 'member', a => kids.judge(a.w, childOf(a), a.at[1]!, a.me, text(a.sent.answer))),
  route('DELETE', 'children/#/videos/*', 'member', a => { kids.takeBack(a.w, childOf(a), a.at[1]!); return ok() }),
  route('PUT', 'children/#/videos/*/channel', 'member', a => { kids.putUnder(a.w, childOf(a), a.at[1]!, text(a.sent.channel)); return ok() }),
  route('GET', 'children/#/find', 'member', a => kids.find(a.w, a.me, childOf(a), a.q.get('subject'), a.q.get('q'))),
  route('GET', 'children/#/find/youtube', 'member', ({ w }) => { throw no(w) }),
  route('GET', 'children/#/watched', 'member', a => kids.watched(a.w, childOf(a))),
  route('POST', 'children/#/own', 'member', a => { const c = childOf(a), n = ++a.w.state.n; kids.kid(a.w, c).shelves.push({ id: n, name: text(a.sent.name).trim(), drawing: text(a.sent.drawing), tint: Number(a.sent.tint) || 0, photo: 0, videos: [] }); return { ...kids.about(a.w, a.me, c), made: n } }),
  route('PUT', 'children/#/own/#', 'member', child(({ w, at, sent }, c) => { Object.assign(kids.shelf(w, c, Number(at[1])), sent) })),
  route('DELETE', 'children/#/own/#', 'member', child(({ w, at }, c) => { const k = kids.kid(w, c); k.shelves = k.shelves.filter(s => s.id !== Number(at[1])) })),
  route('DELETE', 'children/#/own/#/picture', 'member', child(() => {})),
  route('GET', 'children/#/own/#/videos', 'member', a => kids.inShelf(a.w, childOf(a), Number(a.at[1]))),
  route('PUT', 'children/#/own/#/videos/*', 'member', a => { const s = kids.shelf(a.w, childOf(a), Number(a.at[1])); if (!s.videos.includes(a.at[2]!)) s.videos.push(a.at[2]!); return ok() }),
  route('DELETE', 'children/#/own/#/videos/*', 'member', a => { const s = kids.shelf(a.w, childOf(a), Number(a.at[1])); s.videos = s.videos.filter(v => v !== a.at[2]); return ok() }),
  route('GET', 'children/#/films', 'admin', a => kids.filmsToPick(a.w, childOf(a))),
  route('PUT', 'children/#/films/#', 'admin', a => kids.pickFilm(a.w, childOf(a), Number(a.at[1]), a.sent.on === true)),
  route('GET', 'children/#/puzzle', 'member', a => kids.toPuzzle(a.w, childOf(a))),
  route('PUT', 'children/#/puzzle', 'member', a => { const c = childOf(a); kids.kid(a.w, c).puzzle = strings(a.sent.videos); return kids.toPuzzle(a.w, c) }),
  route('PUT', 'children/#/games', 'member', child(({ w, sent }, c) => kids.allFrom(w, c, sent.level))),
  route('POST', 'children/#/games/more', 'member', child(({ w, me: person, sent }, c) => { kids.moreGames(w, c, sent.minutes); kids.settled(w, c, person, 'games', Number(sent.minutes)) })),
  route('DELETE', 'children/#/games/more', 'member', child(({ w }, c) => kids.noMoreGames(w, c))),
  route('GET', 'children/#/games/how', 'member', a => kids.howItGoes(a.w, childOf(a))),
  route('PUT', 'children/#/games/*', 'member', child(({ w, at, sent }, c) => kids.changeGame(w, c, at[1]!, sent))),
  route('GET', 'children/#/drawings', 'member', a => kids.drawings(a.w, childOf(a))),
  route('DELETE', 'children/#/drawings/#', 'member', a => kids.takeDown(a.w, childOf(a), Number(a.at[1]))),

  // ── For an admin ──
  route('GET', 'activity', 'admin', ({ w, me: person, q }) => (recorded(w, person, '/api/activity') as { category?: string }[]).filter(e => !q.get('category') || e.category === q.get('category')).slice(0, Number(q.get('limit')) || 50)),
  route('PUT', 'admin/people/#', 'admin', ({ w, me: person, at, sent }) => {
    const all = own<{ id: number }[]>(w, person, '/api/admin/people'), p = all.find(x => x.id === Number(at[0]))
    if (!p) throw missing()
    Object.assign(p, sent); changeCard(w, p.id, sent)
    return p
  }),
  route('GET', 'now/card', 'admin', ({ w }) => chip(w.now())),
  route('GET', 'now/converting', 'admin', ({ w }) => converting(w.now())),
  // What plays says so, for Now playing; and what is converted stops. Nothing of that is here.
  route('(?:PUT|POST|DELETE)', 'now/*', 'child', ok),
  route('POST', '(?:hls|films)/.*stop.*', 'child', ok),
]

/** How busy a made-up graphics chip is: every two minutes UnTube converts for a while, and now and then another app does. */
function chip(now: number) {
  const n = Math.floor(now / 2000), at = (i: number): [number, number] => {
    const t = i % 60, own = t < 34 ? Math.round(26 + 7 * Math.sin(i / 2.3) + (t < 3 ? 34 : 0)) : 0, other = i % 97 > 78 ? 30 + i * 7 % 11 : 2 + i % 3
    return [Math.min(100, own + other), own]
  }
  return { name: 'Intel', every: 2, n, lines: ['whole', 'own'], now: at(n)[1] ? 'chip' : '', points: Array.from({ length: 64 }, (_, i) => at(n - 63 + i)) }
}

/** The log that goes with it. */
function converting(now: number) {
  const began = Math.floor(now / 120_000) * 120_000, at = (ms: number) => new Date(ms).toTimeString().slice(0, 8), lines = [[began - 120_000, 'starts at 0:00, by the graphics card'], [began - 52_000, 'ready, 1420 s of video in 68 s (21x)'], [began, 'starts at 0:00, by the graphics card'], [began + 68_000, 'ready, 1420 s of video in 68 s (21x)']] as const
  return lines.filter(([ms]) => ms <= now).map(([ms, text]) => ({ i: ms / 1000, at: at(ms), text: `HLS [demo_720]: ${text}`, bad: false, times: 1 }))
}

function board(seconds: number) {
  const scene = sceneOf(seconds), [, interval, count] = SCENES[scene]
  return { url: `./c/${scene}-strip.jpg`, cols: 5, tile_w: 160, tile_h: 90, interval, count }
}

/** Everything else: what was recorded can be read, changed and taken away. */
function general({ w, me: person, sent }: Asked, method: string, path: string) {
  if (method === 'GET') { const got = recorded(w, person, path); if (got === undefined) throw missing(); return got }
  const there = recorded(w, person, path)
  if (method === 'PUT' && there && typeof there === 'object' && !Array.isArray(there)) return Object.assign(own(w, person, path), sent)
  if (method === 'DELETE') {
    const cut = path.lastIndexOf('/'), of = path.slice(0, cut), id = decodeURIComponent(path.slice(cut + 1)), key = of === '/api/skipped' ? '/api/skipped/details' : of
    if (Array.isArray(recorded(w, person, key))) {
      const all = own<Record<string, unknown>[]>(w, person, key), i = all.findIndex(x => [x.id, x.name, x.video_id].some(v => String(v) === id))
      if (i < 0) throw missing()
      all.splice(i, 1)
      return ok()
    }
  }
  throw no(w)
}

const RANK: Record<Level, number> = { open: 0, child: 1, member: 2, admin: 3 }
/** What only an admin asks for. */
const ADMINS = /^\/api\/(?:admin|backups|status|now|library|ytdlp|version|storage\/|settings\/cookies|subtitles\/missing)/

export function demo(base: Base, options: { now?: () => number; language: () => 'en' | 'nl'; state?: State | undefined }): Demo {
  const w = world(base, options)
  const answer = (method: string, address: string, body?: unknown): Answer => {
    const [path = '', query = ''] = address.split('?'), who = w.state.who, role = who === null ? 'open' : w.state.people[who]!.role
    const hit = ROUTES.map(r => ({ r, m: new RegExp(`^${r[0]}$`).test(method) ? r[1].exec(path) : null })).find(x => x.m), level: Level = hit ? hit.r[2] : ADMINS.test(path) ? 'admin' : 'member'
    try {
      if (level !== 'open' && who === null) return { status: 401, body: { error: 'Sign in first.', door: 'who' } }
      if (RANK[role] < RANK[level]) return { status: 403, body: { error: 'This is not for you.', ...(role === 'child' && { kids: true }) } }
      if (path.startsWith('/api/kids') && role !== 'child') throw missing()
      const a: Asked = { w, me: who ?? 0, at: (hit?.m?.slice(1) ?? []).filter(x => x !== undefined).map(decodeURIComponent), q: new URLSearchParams(query), sent: (body ?? {}) as Sent, language: language(w) }
      return { status: 200, body: structuredClone(hit ? hit.r[3](a) : general(a, method, path)) }
    } catch (e) {
      if (e instanceof No) return { status: e.status, body: { error: e.message, ...e.more } }
      throw e
    }
  }
  return { answer, state: () => w.state, world: w }
}
