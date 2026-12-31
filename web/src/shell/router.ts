/** Page addresses. They are the same as in version 1, so old links keep working. */
import { signal } from '@preact/signals'

/** `you` is there once people sign in. */
export const TABS = ['you', 'downloads', 'playback', 'channels', 'tags', 'rules', 'appearance', 'system'] as const
export type Tab = typeof TABS[number]
export const ADMIN_TABS = ['people', 'requests', 'storage', 'films', 'downloads', 'sign-in', 'system'] as const
export type AdminTab = typeof ADMIN_TABS[number]

/** Films, series, or a folder with a place of its own: one tab of Cinema each. */
export type Place = { page: 'films' | 'series' } | { page: 'folder'; folder: string }
/** `id`: a number is a film or series, and what begins with an f plays, with `start` from its beginning, and with `mix` as one of a series in that random order.
    `all`: everything there is, and what one wants to see of it as in an address. */
type Inside = { id?: string; start?: true; mix?: number; all?: string }
export type Route =
  | { page: 'rejected' | 'later' | 'library' | 'cinema' }
  | { page: 'dashboard'; at?: string }
  | { page: 'feed'; channel?: string }
  | Place & Inside
  | { page: 'watch'; id: string; /** The playlist it plays in. */ list?: string }
  | { page: 'playlist'; id: string }
  | { page: 'browse'; channel: string }
  | { page: 'youtube'; /** Of a video that is watched directly from there. */ id: string }
  | { page: 'together'; /** What somebody shares with whoever they asked. */ id: string }
  | { page: 'child'; id: string; /** Its single videos; with a `channel`, those that were put in it. */ videos?: true; /** Its games. */ games?: true; /** Its films and series. */ films?: true; /** The question that one of them will answer. */ wish?: number; /** A channel that was made for it. */ own?: number; /** One of YouTube of which somebody picks the videos. */ channel?: string }
  | { page: 'settings'; tab: Tab; /** The row, section or channel to go to. */ at?: string }
  | { page: 'admin'; tab: AdminTab; at?: string }

const CINEMA: readonly Route['page'][] = ['cinema', 'films', 'series', 'folder']
export const inCinema = (r: Route) => CINEMA.includes(r.page)
export const isPlace = (r: Route): r is Place & Inside => inCinema(r) && r.page !== 'cinema'
export const playsFilm = (r: Route) => isPlace(r) && !!r.id?.startsWith('f')
/** A video of UnTube, one of YouTube, or what somebody shares. */
export const playsVideo = (r: Route) => r.page === 'watch' || r.page === 'youtube' || r.page === 'together'

export function parse(hash: string): Route {
  const [text = '', more = ''] = hash.replace(/^#/, '').split(/\?(.*)/s), cut = text.indexOf('/')
  const name = cut < 0 ? text : text.slice(0, cut)
  let id = ''
  try { id = cut < 0 ? '' : decodeURIComponent(text.slice(cut + 1)) } catch { return { page: 'feed' } }
  switch (name) {
    case 'rejected': case 'library': case 'cinema': return { page: name }
    case 'dashboard': { const at = new URLSearchParams(more).get('at'); return { page: name, ...(at && { at }) } }
    case 'watch-later': return { page: 'later' }
    case 'films': case 'series': return { page: name, ...inside(id, more) }
    case 'folder': {
      const [folder = '', of] = id.split('/') // a folder has none in its name
      return folder ? { page: 'folder', folder, ...inside(of, more) } : { page: 'cinema' }
    }
    case 'watch': {
      const list = new URLSearchParams(more).get('list')
      return id ? { page: 'watch', id, ...(list && { list }) } : { page: 'feed' }
    }
    case 'child': {
      const [, child] = /^(\d+)\/videos$/.exec(id) ?? [], wish = Number(new URLSearchParams(more).get('wish'))
      if (child) return { page: 'child', id: child, videos: true, ...(wish && { wish }) }
      const [, plays] = /^(\d+)\/games$/.exec(id) ?? []
      if (plays) return { page: 'child', id: plays, games: true }
      const [, sees] = /^(\d+)\/films$/.exec(id) ?? []
      if (sees) return { page: 'child', id: sees, films: true }
      const [, of, own] = /^(\d+)\/own\/(\d+)$/.exec(id) ?? []
      if (of) return { page: 'child', id: of, own: Number(own) }
      const [, puts, into] = /^(\d+)\/channel\/(.+)\/videos$/.exec(id) ?? []
      if (puts) return { page: 'child', id: puts, channel: into!, videos: true }
      const [, picks, channel] = /^(\d+)\/channel\/(.+)$/.exec(id) ?? []
      if (picks) return { page: 'child', id: picks, channel: channel! }
    } // falls through
    case 'playlist': case 'youtube': case 'together': return id ? { page: name, id } : { page: 'feed' }
    case 'browse': return id ? { page: 'browse', channel: id } : { page: 'feed' }
    case 'settings': {
      const at = new URLSearchParams(more).get('at')
      return { page: 'settings', tab: TABS.find(t => t === id) ?? 'downloads', ...(at && { at }) }
    }
    case 'admin': {
      const at = new URLSearchParams(more).get('at')
      return { page: 'admin', tab: ADMIN_TABS.find(t => t === id) ?? 'people', ...(at && { at }) }
    }
    default: return name === 'feed' && id ? { page: 'feed', channel: id } : { page: 'feed' }
  }
}

function inside(id: string | undefined, more: string): Inside {
  if (!id || id === 'all') return id ? { all: more } : {}
  const how = new URLSearchParams(more), mix = Number(how.get('shuffle'))
  return { id, ...(how.has('start') && { start: true }), ...(Number.isSafeInteger(mix) && mix > 0 && { mix }) }
}
const rest = (r: Inside) => r.all !== undefined ? `/all${r.all && `?${r.all}`}` : r.id ? `/${encodeURIComponent(r.id)}${r.start ? '?start' : r.mix ? `?shuffle=${r.mix}` : ''}` : ''

export function href(r: Route): string {
  switch (r.page) {
    case 'later': return '#watch-later'
    case 'films': case 'series': return `#${r.page}${rest(r)}`
    case 'folder': return `#folder/${encodeURIComponent(r.folder)}${rest(r)}`
    case 'feed': return r.channel ? `#feed/${encodeURIComponent(r.channel)}` : '#feed'
    case 'browse': return `#browse/${encodeURIComponent(r.channel)}`
    case 'watch': return `#watch/${encodeURIComponent(r.id)}${r.list ? `?list=${encodeURIComponent(r.list)}` : ''}`
    case 'playlist': case 'youtube': case 'together': return `#${r.page}/${encodeURIComponent(r.id)}`
    case 'child': return `#child/${encodeURIComponent(r.id)}${r.channel ? `/channel/${encodeURIComponent(r.channel)}${r.videos ? '/videos' : ''}` : r.videos ? `/videos${r.wish ? `?wish=${r.wish}` : ''}` : r.games ? '/games' : r.films ? '/films' : r.own ? `/own/${r.own}` : ''}`
    case 'dashboard': return `#dashboard${r.at ? `?at=${encodeURIComponent(r.at)}` : ''}`
    case 'settings': case 'admin': return `#${r.page}/${r.tab}${r.at ? `?at=${encodeURIComponent(r.at)}` : ''}`
    default: return `#${r.page}`
  }
}

export const route = signal<Route>(parse(location.hash))

// Every address visited gets a number, so Back can return to where it was left.
const positions = new Map<number, number>()
let here = 0, last = 0, measure = () => 0
/** How far down the page now being opened should start. */
export let startAt = 0
/** From where each address was opened. */
const cameFrom = new Map<number, string>()
/** Small things a page wants back when one returns to it, such as a search. */
const memory = new Map<number, Record<string, unknown>>()
export const recall = <T>(name: string): T | undefined => memory.get(here)?.[name] as T | undefined
export const keep = (name: string, value: unknown) => { memory.set(here, { ...memory.get(here), [name]: value }) }
/** Says how to find out how far down the current page is. */
export const measureWith = (how: () => number) => { measure = how }

function read() {
  positions.set(here, measure())
  const known = (history.state as { n?: unknown } | null)?.n
  if (typeof known === 'number') { here = known; last = Math.max(last, known) } else {
    here = ++last
    history.replaceState({ n: here }, '')
  }
  startAt = positions.get(here) ?? 0
  route.value = parse(location.hash)
}

/** Opens an address of the app. The browser must not do this, neither for a link nor
    for a changed `location.hash`: on the home screen of an iPhone it then loads the
    whole app again. */
function open(address: string) {
  if (address === location.hash) return
  const from = location.hash
  history.pushState({ n: last + 1 }, '', address)
  read()
  cameFrom.set(here, from)
}

function follow(e: MouseEvent) {
  if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
  const link = (e.target as Element).closest?.('a')
  if (!link || link.target || !link.getAttribute('href')?.startsWith('#')) return
  e.preventDefault()
  open(link.hash)
}

// Back, forward and an address typed by hand. Browsers announce some of these twice.
const moved = () => { if ((history.state as { n?: unknown } | null)?.n !== here) read() }

export function go(r: Route, { replace = false } = {}) {
  if (!replace) { open(href(r)); return }
  history.replaceState(history.state, '', href(r))
  read()
}

/** For an arrow that leads to the page above this one: like Back when one came from there. Without a page: to where one came from. */
export function up(to: Route = parse(cameFrom.get(here) ?? '')) { if (cameFrom.get(here) === href(to)) history.back(); else go(to) }

/** Where one came from, when the browser knows. */
export const from = (): Route | null => { const a = cameFrom.get(here); return a ? parse(a) : null }

export function startRouter(): () => void {
  history.scrollRestoration = 'manual'
  read()
  // On the window, after the handlers of the link itself.
  addEventListener('click', follow)
  addEventListener('popstate', moved)
  addEventListener('hashchange', moved)
  return () => { removeEventListener('click', follow); removeEventListener('popstate', moved); removeEventListener('hashchange', moved) }
}
