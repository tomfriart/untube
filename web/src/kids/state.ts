/** What the Kids look shows. The server says how much time is left and whether something changed; then all of it is asked again. */
import { batch, computed, effect, signal } from '@preact/signals'
import { me } from '../data/me'
import { limit } from '../data/sync'
import { api, type ApiError } from '../lib/api'
import type { GameId } from '../games/list'
import { go, route } from '../shell/router'
import { nth, ofTint } from './looks'
import type { Subject } from './subjects'
import { callsFor } from './family'
import { WORDS } from './words'

const CALM = 15_000, RETRY = 5000, WAITS = 5000
/** After so long without a touch the hill starts anew. */
const REST = 30 * 60_000

export interface Back { days: number; /** 0 is Monday. */ weekday: number; /** '' when there are no hours. */ at: string }
export interface Time { left: number; most: number; watched: number; part: 'day' | 'evening' | 'night'; why: '' | 'minutes' | 'hours' | 'stopped' | 'early'; back: Back | null }
export interface Film { id: string; title: string; channel: string; duration: number; time: number; star: boolean; file_path: string; picture: string; /** Who gave it, until it is watched. */ sent?: { name: string } }
export interface KidsChannel { id: string; name: string; picture: string; videos: number; /** Only of one that a grown-up made. */ drawing?: Subject | ''; tint?: number }
/** What somebody sent and is still on its way: how many, how far, and from whom. */
interface Coming { videos: number; progress: number; from: string[] }
/** Whether it may ask for more time now, and what it waits for. */
interface Asks { time: '' | 'may' | 'asked' | 'no'; subjects: string[]; /** In its own words, only in the older look. */ words?: string[] }
/** The games: how many seconds there are for them, null without an end; whether a level may be finished once those are over; of each game the child has the level that is open, 41 when all are done; whether finishing one opens the next, and whether the voice reads. */
export interface GamesNow { left: number | null; finish: boolean; open: Partial<Record<GameId, number>>; grow: boolean; aloud?: boolean }
interface Hill { language: 'en' | 'nl'; look: 'younger' | 'older'; aloud: boolean; time: Time; sign: string; channels: KidsChannel[]; videos: Film[]; leave: { pin: boolean; people: { id: number; name: string }[] }; asks: Asks; guardians: string[]; /** What the child calls some of them, by their name. */ called?: Record<string, string>; coming?: Coming | null; games?: GamesNow | null }
export interface Now { time: Time; goes_on: boolean; sign: string; coming?: Coming | null; games?: GamesNow | null }

export const hill = signal<Hill | null>(null)
/** UnTube does not answer. */
export const lost = signal(false)
/** There is something to play, and time for it. */
export const mayPlay = (g: GamesNow | null | undefined) => !!g && g.left !== 0 && Object.keys(g.open).length > 0
/** In place of a channel: only the favourites. */
export const STARS = '*'
/** What is shown: everything, a channel, STARS, or what the older look asks, which begins with a question mark. And the cards. */
export const only = signal(''), cards = signal<Film[]>([])
/** The card in the middle, and its place for when it is taken away. */
const middle = signal({ id: '', place: 0 })
export const at = computed(() => { const i = cards.value.findIndex(f => f.id === middle.value.id); return i < 0 ? Math.max(0, Math.min(middle.value.place, cards.value.length - 1)) : i })
let touched = Date.now()
export const touch = () => { touched = Date.now() }
export const move = (to: number) => { const place = Math.max(0, Math.min(cards.peek().length - 1, to)); touched = Date.now(); middle.value = { id: cards.peek()[place]?.id ?? '', place } }
/** The server puts what was just watched somewhere else. For a child every card keeps its place, and new ones come first. */
const inPlace = (now: Film[]) => { const place = new Map(cards.peek().map((f, i) => [f.id, i])), of = (f: Film) => place.get(f.id) ?? -1; return [...now].sort((a, b) => of(a) - of(b)) }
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
const asks = (key: string) => key === STARS ? 'stars=1' : key[0] === '?' ? key.slice(1) : key && `channel=${encodeURIComponent(key)}`
const page = (key: string, start: number) => api<Film[]>(`/api/kids/videos?${[asks(key), start && `start=${start}`].filter(Boolean).join('&')}`, { signal: limit() })
/** So many pages of it, or as many as there are. */
async function read(key: string, so: number, first?: Film[]) {
  const got = first ? [first] : []
  while (got.length < so && (got.at(-1)?.length ?? PAGE) >= PAGE) got.push(await page(key, got.length * PAGE))
  return { films: [...new Map(got.flat().map(f => [f.id, f])).values()], more: got.at(-1)!.length >= PAGE }
}
export async function load() {
  const mine = ++turn, rested = Date.now() - touched > REST, was = only.peek(), got = await api<Hill>('/api/kids', { signal: limit() })
  const same = !rested && got.look === (hill.peek() ?? got).look, here = same && (was === STARS || was[0] === '?' || got.channels.some(c => c.id === was)) ? was : '', so = same && here === was ? pages : 1
  const some = await read(here, so, here ? undefined : got.videos)
  if (mine === turn) batch(() => {
    const anew = !same || here !== was
    hill.value = got; only.value = here; cards.value = anew ? some.films : inPlace(some.films); more.value = some.more; pages = so; lost.value = failed.value = false
    if (anew) { move(0); fresh.value++ }
  })
}
/** Only this channel, or everything again. */
export const choose = (channel: string) => show(channel === only.peek() ? '' : channel)
export async function show(next: string) {
  if (next === only.peek() && !failed.peek()) { touch(); return }
  const mine = ++turn
  only.value = next
  move(0)
  try {
    const some = await read(next, 1, next ? undefined : hill.peek()!.videos)
    if (mine === turn) batch(() => { cards.value = some.films; more.value = some.more; pages = 1; failed.value = false; move(0) })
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

/** Every answer about the time comes here. */
export function heard(now: Now) {
  const last = hill.peek()
  if (!last) return
  batch(() => { hill.value = { ...last, time: now.time, coming: now.coming ?? null, games: now.games ?? null }; lost.value = false })
  if (film.peek() && !now.goes_on) home()
  else if (now.sign !== last.sign || failed.peek()) void load().catch(() => {})
}

export const watch = (f: Film) => { move(cards.peek().indexOf(f)); film.value = f; go({ page: 'watch', id: f.id }) }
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
      const got = await api<Now>(`/api/kids/now${film.peek() ? `?video=${encodeURIComponent(film.peek()!.id)}` : ''}`, { signal: limit() })
      if (mine === asked && running) heard(got)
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
  } else if (now) { film.value = null; touched = Date.now(); setTimeout(() => { void said.then(load).catch(() => {}) }) }
}

export function startKids(): () => void {
  running = true
  document.addEventListener('visibilitychange', ask)
  addEventListener('online', ask)
  void ask()
  const stop = effect(follow)
  return () => { running = false; clearTimeout(timer); stop(); document.removeEventListener('visibilitychange', ask); removeEventListener('online', ask) }
}
