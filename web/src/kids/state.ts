/** What the Kids look shows. The server says how much time is left and whether something changed; then all of it is asked again. */
import { batch, computed, effect, signal } from '@preact/signals'
import { known, me, type Card } from '../data/me'
import { spent } from '../lib/roof'
import { left, loadAnew } from './anew'
import { limit } from '../data/sync'
import { api, type ApiError } from '../lib/api'
import { read as kept } from '../lib/storage'
import type { GameId } from '../games/list'
import { go, route } from '../shell/router'
import { nth, ofTint } from './looks'
import type { Drawn } from './subjects'
import { callsFor } from './family'
import { WORDS } from './words'

const CALM = 15_000, RETRY = 5000, WAITS = 5000
/** After so long without a touch the hill starts anew. */
const REST = 30 * 60_000

export interface Back { days: number; /** 0 is Monday. */ weekday: number; /** '' when there are no hours. */ at: string }
export interface Time { left: number; most: number; watched: number; part: 'day' | 'evening' | 'night'; why: '' | 'minutes' | 'hours' | 'stopped' | 'early'; back: Back | null }
export interface Film { id: string; title: string; channel: string; duration: number; time: number; star: boolean; /** Not of a film. */ file_path?: string; /** What kind of picture it has. */ codec?: string; picture: string; /** From Cinema. */ film?: true; /** Not one to play: it opens, and has so many episodes. */ series?: true; many?: number; /** The series that this episode is of. */ of?: string; /** Who gave it, until it is watched. */ sent?: { name: string } }
export interface KidsChannel { id: string; name: string; picture: string; videos: number; /** Only of one that a grown-up made. */ drawing?: Drawn | ''; tint?: number }
/** What somebody sent and is still on its way: how many, how far, and from whom. */
interface Coming { videos: number; progress: number; from: string[] }
/** What waits until the child opens it: how many can be opened now, how many sleep until tomorrow, and from whom. */
interface Present { videos: number; later: number; from: string[] }
/** Whether it may ask for more time now, and what it waits for. */
interface Asks { time: '' | 'may' | 'asked' | 'no'; subjects: string[]; /** In its own words, only in the older look. */ words?: string[] }
/** The games: how many seconds there are for them, null without an end; whether a level may be finished once those are over; of each game the child has the level that is open, 41 when all are done; whether finishing one opens the next, and whether the voice reads. */
export interface GamesNow { left: number | null; finish: boolean; open: Partial<Record<GameId, number>>; grow: boolean; aloud?: boolean; /** What one does can be heard. */ sounds?: boolean; /** Pictures that a grown-up chose for the puzzle. */ puzzle?: string[] }
interface Hill { /** The child itself, as it looks now: maybe it changed that on another device. */ who?: Card; language: 'en' | 'nl'; look: 'younger' | 'older'; aloud: boolean; time: Time; sign: string; channels: KidsChannel[]; videos: Film[]; leave: { pin: boolean; people: { id: number; name: string }[] }; asks: Asks; guardians: string[]; /** The film that the end of the day stopped, and the minutes it still takes. */ stays?: { title: string; left: number } | null; /** What the child calls some of them, by their name. */ called?: Record<string, string>; coming?: Coming | null; present?: Present | null; games?: GamesNow | null }
export interface Now { time: Time; goes_on: boolean; sign: string; coming?: Coming | null; present?: Present | null; games?: GamesNow | null }

export const hill = signal<Hill | null>(null)
/** UnTube does not answer. */
export const lost = signal(false)
/** There is something to play, and time for it. */
export const mayPlay = (g: GamesNow | null | undefined) => !!g && g.left !== 0 && Object.keys(g.open).length > 0
/** In place of a channel: only the favourites. */
export const STARS = '*'
/** All series; one of them is this with its number. */
const TV = 'cinema-tv'
export const isSeries = (key: string) => key.startsWith(`${TV}-`)
/** The channel that what is shown belongs to. */
export const under = (key: string) => isSeries(key) ? TV : key
/** What is shown: everything, a channel, STARS, or what the older look asks, which begins with a question mark. And the cards. */
export const only = signal(''), cards = signal<Film[]>([])
/** The card in the middle, and its place for when it is taken away. */
const middle = signal({ id: '', place: 0 })
export const at = computed(() => { const i = cards.value.findIndex(f => f.id === middle.value.id); return i < 0 ? Math.max(0, Math.min(middle.value.place, cards.value.length - 1)) : i })
/** How far down the page of the older look was, and with what on it: there it is again after a video. */
export const down = { of: '', top: 0 }
let touched = Date.now()
export const touch = () => { touched = Date.now() }
export const move = (to: number) => { const place = Math.max(0, Math.min(cards.peek().length - 1, to)); touched = Date.now(); middle.value = { id: cards.peek()[place]?.id ?? '', place } }
/** How they lay before the page was loaded anew. */
let order: string[] = []
/** The server puts what was just watched somewhere else. For a child every card keeps its place, and new ones come first. */
const inPlace = (now: Film[]) => { const place = new Map((cards.peek().length ? cards.peek().map(f => f.id) : order).map((id, i) => [id, i])), of = (f: Film) => place.get(f.id) ?? -1; return [...now].sort((a, b) => of(a) - of(b)) }
/** What is being watched. */
export const film = signal<Film | null>(null)
/** One that was made for the child has the colour it was given; the others have their place among themselves. */
export const ofChannel = (id: string) => { const all = hill.value?.channels ?? [], tint = all.find(c => c.id === id)?.tint; return tint === undefined ? nth(Math.max(0, all.filter(c => c.tint === undefined).findIndex(c => c.id === id)), me.value) : ofTint(tint) }
export const words = computed(() => WORDS[hill.value?.language ?? 'en'])
/** What the child calls somebody. */
export const calls = (name: string) => callsFor(name, hill.value?.called ?? {}, hill.value?.language ?? 'en')
/** The letter in front of what they gave: of the name, when that is part of it. */
export const initial = (name: string) => { const word = calls(name); return [...(word.endsWith(name) ? name : word)][0]?.toUpperCase() }
/** Who looks after it, as the child calls them. */
export const family = computed(() => hill.value?.guardians.map(calls) ?? [])

/** So many come at a time. */
const PAGE = 40
/** There are more than these; it did not work; and how often it started anew after a rest. */
export const more = signal(false), failed = signal(false), fresh = signal(0)
let turn = 0, pages = 1
/** What came out of the present and is not in the carousel yet, and where on the screen the present was. */
export const opening = signal<{ films: Film[]; from: DOMRect } | null>(null)
const asks = (key: string) => key === STARS ? 'stars=1' : key[0] === '?' ? key.slice(1) : key && `channel=${encodeURIComponent(key)}`
const page = (key: string, start: number) => api<Film[]>(`/api/kids/videos?${[asks(key), start && `start=${start}`].filter(Boolean).join('&')}`, { signal: limit() })
/** So many pages of it, or as many as there are. */
async function read(key: string, so: number, first?: Film[]) {
  const got = first ? [first] : []
  while (got.length < so && (got.at(-1)?.length ?? PAGE) >= PAGE) got.push(await page(key, got.length * PAGE))
  return { films: [...new Map(got.flat().map(f => [f.id, f])).values()], more: got.at(-1)!.length >= PAGE }
}
/** `seen`: something was just watched. */
export async function load(seen = false) {
  if (opening.peek()) return // what is still in the air does not show early
  const mine = ++turn, rested = Date.now() - touched > REST, was = only.peek(), got = await api<Hill>('/api/kids', { signal: limit() })
  const same = !rested && got.look === (hill.peek() ?? got).look, here = same && (was === STARS || was[0] === '?' || got.channels.some(c => c.id === under(was))) ? was : '', so = same && here === was ? pages : 1
  const some = await read(here, so, here ? undefined : got.videos)
  if (isSeries(here) && !some.films.length) { if (mine === turn) { only.value = TV; await load() } return } // it was taken away
  if (mine === turn) batch(() => {
    const anew = !same || here !== was, { wears: _, ...rest } = me.peek()!
    if (got.who) known({ ...rest, ...got.who })
    hill.value = got; only.value = here; cards.value = anew || isSeries(here) ? some.films : inPlace(some.films); more.value = some.more; pages = so; lost.value = failed.value = false
    if (anew) { move(0); fresh.value++ } else if (seen && isSeries(here)) move(0) // where it is in the series: the next episode
  })
}
/** Only this channel, or everything again. */
export const choose = (channel: string) => show(channel === only.peek() ? '' : channel)
export async function show(next: string) {
  if (next === only.peek() && !failed.peek()) { touch(); return }
  const mine = ++turn, from = only.peek(), back = () => move(isSeries(from) && next === TV ? Math.max(0, cards.peek().findIndex(f => f.id === from)) : 0)
  only.value = next
  move(0)
  try {
    const some = await read(next, 1, next ? undefined : hill.peek()!.videos)
    if (mine === turn) batch(() => { cards.value = some.films; more.value = some.more; pages = 1; failed.value = false; back() })
  } catch {
    if (mine === turn) batch(() => {
      const older = hill.peek()!.look === 'older' // there it says so, and what was typed stays
      if (!older) only.value = ''
      cards.value = older ? [] : hill.peek()!.videos; more.value = false; lost.value = true; failed.value = older; move(0)
    })
  }
}
let adding = false
/** What comes after these. */
export async function showMore() {
  if (adding || !more.peek()) return
  adding = true
  const mine = turn, key = only.peek()
  try {
    const next = await page(key, pages * PAGE)
    if (mine === turn) batch(() => { const there = new Set(cards.peek().map(f => f.id)); cards.value = [...cards.peek(), ...next.filter(f => !there.has(f.id))]; more.value = next.length >= PAGE; pages++ })
  } catch { lost.value = true } finally { adding = false }
}

let unwrapping = false
/** The child opens its present, which is there on the screen. The server does it at once, so nothing is lost halfway. */
export async function openPresent(from: DOMRect) {
  if (unwrapping || opening.peek()) return
  unwrapping = true
  try {
    const { films } = await api<{ films: Film[] }>('/api/kids/present', { method: 'POST', signal: limit() })
    if (!films.length) { await load(); return }
    if (only.peek()) await show('')
    turn++ // an answer that is on its way knows of nothing
    const out = new Set(films.map(f => f.id))
    batch(() => { opening.value = { films, from }; cards.value = cards.peek().filter(f => !out.has(f.id)); if (hill.peek()) hill.value = { ...hill.peek()!, present: null }; lost.value = false; move(0) })
  } catch { lost.value = true } finally { unwrapping = false }
}
/** They are in the carousel now, in front of the others. */
export function landed() {
  const out = opening.peek()
  if (!out) return
  batch(() => { cards.value = [...out.films, ...cards.peek()]; opening.value = null; move(0) })
  void load().catch(() => {})
}

/** Every answer about the time comes here. `about`: the video it was asked for. One that was opened since then does not hear that it has to stop. */
export function heard(now: Now, about = '') {
  const last = hill.peek()
  if (!last) return
  batch(() => { hill.value = { ...last, time: now.time, coming: now.coming ?? null, present: now.present ?? null, games: now.games ?? null }; lost.value = false })
  if (film.peek() && film.peek()!.id === about && !now.goes_on) home()
  else if (now.sign !== last.sign || failed.peek()) void load().catch(() => {})
}

export const watch = (f: Film) => { if (f.series) { void show(f.id); return } move(cards.peek().indexOf(f)); film.value = f; go({ page: 'watch', id: f.id }) }
export const home = () => go({ page: 'feed' }, { replace: true })

const starred = (id: string, on: boolean) => batch(() => {
  const as = (f: Film) => f.id === id ? { ...f, star: on } : f
  if (film.peek()?.id === id) film.value = as(film.peek()!)
  cards.value = cards.peek().map(as)
  if (hill.peek()) hill.value = { ...hill.peek()!, videos: hill.peek()!.videos.map(as) }
})
let starring: Promise<unknown> = Promise.resolve()
/** A favourite, or not any more. It shows at once; what was tapped quickly is said in that order. */
export function star({ id }: Film, on: boolean) {
  starred(id, on)
  starring = starring.then(() => api(`/api/kids/videos/${encodeURIComponent(id)}/star`, { method: on ? 'PUT' : 'DELETE' })).catch(() => starred(id, !on))
}

/** Asks who looks after the child for something to see, or for more time. */
export async function wish(what: { subject: string } | { words: string } | { time: true }) {
  const { asks } = await api<{ asks: Asks }>('/api/kids/ask', { method: 'POST', json: what })
  if (hill.peek()) hill.value = { ...hill.peek()!, asks }
  if (asks.time === 'asked') { clearTimeout(timer); timer = setTimeout(ask, WAITS) }
}

/** The last report of the player. The hill is asked again after it, as what was watched last stands first there. */
let said: Promise<unknown> = Promise.resolve()
export const saying = (report: Promise<unknown>) => { said = report }

let timer: ReturnType<typeof setTimeout> | undefined, running = false, asked = 0
/** Asks how it is, now and from then on. */
export async function ask() {
  clearTimeout(timer)
  if (!running || document.visibilityState === 'hidden') return
  const mine = ++asked
  let wait = 0
  try {
    if (!hill.peek() || (!film.peek() && Date.now() - touched > REST)) await load()
    else {
      const about = film.peek()?.id, got = await api<Now>(`/api/kids/now${about ? `?video=${encodeURIComponent(about)}` : ''}`, { signal: limit() })
      if (mine === asked && running) heard(got, about)
    }
  } catch (e) { if ((e as ApiError).name !== 'AbortError') lost.value = true; wait = RETRY }
  if (mine === asked && running) { clearTimeout(timer); timer = setTimeout(ask, wait || (hill.peek()?.asks.time === 'asked' || hill.peek()?.coming?.progress ? WAITS : CALM)) }
}

/** The address says what is watched, so that Back and loading the page again do what one expects. */
const follow = () => {
  const r = route.value, there = hill.value
  if (!there) return
  const now = film.peek()
  if (r.page === 'watch') {
    if (now?.id === r.id) return
    film.value = [...cards.peek(), ...there.videos].find(f => f.id === r.id) ?? null
    if (!film.peek()) home(); else middle.value = { id: r.id, place: Math.max(0, cards.peek().findIndex(f => f.id === r.id)) }
  } else if (now) {
    const turns = spent()
    batch(() => { film.value = null; away.value = turns }); touched = Date.now()
    setTimeout(() => { void said.then(async () => { if (!turns || !await again()) await load(true) }).catch(() => {}).finally(() => { if (!going) away.value = false }) })
  }
}
/** The page is about to be loaded anew: until then only the sky. */
export const away = signal(false)
let going = false
/** Only when UnTube answers, or there might be no page at all. `still`: whether nothing else happened while it was asked. */
async function again(still = () => true) {
  try { await api('/api/kids/now', { signal: limit() }) } catch { return false }
  if (!still()) return false
  const key = only.peek(), next = isSeries(key) // in a series the next episode is in the middle
  return going = loadAnew(skyNow(), { only: key, pages, order: cards.peek().map(f => f.id), ...next ? { id: '', place: 0 } : middle.peek(), top: down.of === key ? down.top : 0 })
}

/** The same when only the hour has changed the sky. Whether it goes: not without UnTube, and not where nobody sees it. */
export const renew = async (still: () => boolean) => document.visibilityState !== 'hidden' && await again(still)

/** In the older look there is no land below it. */
export const OLDER = '#17184a'
const SKY = { day: '#8edcff', evening: '#ffac7d', night: '#1e1c5c', older: OLDER }
/** Until UnTube has answered it is the one of the last time, which index.html began with. */
const which = () => { const h = hill.value, was = h ? '' : kept('untube_sky', '', (v): v is string => typeof v === 'string'); return h ? h.time.part !== 'night' && h.look === 'older' ? 'older' : h.time.part : (Object.keys(SKY) as (keyof typeof SKY)[]).find(k => SKY[k] === was) ?? 'day' }
export const skyNow = () => SKY[which()]
export const partNow = () => { const now = which(); return hill.value?.time.part ?? (now === 'older' ? 'day' : now) }

export function startKids(): () => void {
  running = true
  const was = left()
  if (was) batch(() => { only.value = was.only; pages = was.pages; order = was.order; middle.value = { id: was.id, place: was.place }; down.of = was.only; down.top = Number(was.top) || 0 })
  document.addEventListener('visibilitychange', ask)
  addEventListener('online', ask)
  void ask()
  const stop = effect(follow)
  return () => { running = false; clearTimeout(timer); stop(); document.removeEventListener('visibilitychange', ask); removeEventListener('online', ask) }
}
