/** Lists of videos: loaded in pages, kept up to date, and remembered for Back. */
import { batch, computed, effect, signal } from '@preact/signals'
import { useEffect, useMemo } from 'preact/hooks'
import { api } from '../lib/api'
import { viewerDay } from '../lib/dates'
import { put } from './book'
import { topics } from './library'
import type { Filter, Sort, Topic, Video, VideoDetails, VideoPage } from './types'

export interface Query { list?: string; filter?: Filter; sort?: Sort; q?: string; channel?: string; ghosts?: boolean; watched?: boolean }

export const PAGE = 100
const LARGEST = 200, REMEMBERED = 12, RETRY = 5000
const TOPICS: Topic[] = ['videos', 'progress', 'later', 'seen', 'sent']

/** The part of a request that says which videos are meant. */
export function filters({ list, filter, q, channel }: Query): Record<string, string> {
  return {
    ...(list && { list }), ...(channel && { channel_id: channel }), ...(q?.trim() && { q: q.trim() }),
    ...(filter && filter !== 'All' && { filter }), ...((filter === 'Today' || filter === 'This week') && viewerDay()),
  }
}

/** Goes up when what is shown may be wrong: a change made here was refused. */
const doubt = signal(0)
export const loadListsAgain = () => { doubt.value++ }

export class VideoList {
  videos = signal<Video[]>([])
  total = signal(0)
  ghosts = signal(0)
  unwatched = signal(0)
  state = signal<'loading' | 'ready' | 'failed'>('loading')
  /** The next page is on its way. */
  adding = signal(false)
  /** The signatures it was last loaded for: not yet, or before any were known (''). */
  #have = signal<string | undefined>(undefined)
  #doubt = signal(doubt.peek())
  #edits = 0
  /** A change on the server is not shown yet. */
  behind = computed(() => {
    const have = this.#have.value, wanted = this.#wanted()
    return this.#doubt.value !== doubt.value || have === undefined || (have !== '' && wanted !== '' && have !== wanted)
  })
  #work: Promise<unknown> = Promise.resolve()
  constructor(readonly query: Query) {}

  get hasMore() { return this.videos.value.length < this.total.value }

  /** The signatures this list depends on, or '' while they are not known. */
  #wanted() {
    const t = topics.value, all: Topic[] = this.query.list?.startsWith('playlist:') ? [...TOPICS, 'playlists'] : TOPICS
    return t.videos === undefined ? '' : all.map(n => t[n]).join()
  }
  #get(page: number, size: number) {
    const { sort, ghosts, watched } = this.query
    return api<VideoPage>(`/api/feed?${new URLSearchParams({
      ...filters(this.query), ...(sort && sort !== 'date' && { sort }), ...(ghosts === false && { ghosts: '0' }),
      ...(watched === false && { watched: '0' }), page: String(page), per_page: String(size),
    })}`)
  }
  // One request at a time, so an older answer never replaces a newer one.
  #next<T>(job: () => Promise<T>): Promise<T> {
    const run = this.#work.then(job)
    this.#work = run.catch(() => {})
    return run
  }
  #show(p: VideoPage, videos: Video[]) {
    batch(() => { put(this.videos, same(this.videos.peek(), videos)); this.total.value = p.total; this.ghosts.value = p.ghosts; this.unwatched.value = p.unwatched; this.state.value = 'ready' })
  }

  /** Loads as many videos as are shown now, so the page keeps its length. */
  reload = (): Promise<boolean> => this.#next(async () => {
    const wanted = this.#wanted(), doubted = doubt.peek()
    try {
      for (;;) {
        const edits = this.#edits, need = Math.max(1, Math.ceil(this.videos.value.length / PAGE)) * PAGE
        const size = need > PAGE ? LARGEST : PAGE
        const parts = await Promise.all(Array.from({ length: Math.ceil(need / size) }, (_, i) => this.#get(i + 1, size)))
        if (edits !== this.#edits) continue // changed here meanwhile: this answer may be older than that
        this.#show(parts[0]!, unique(parts.flatMap(p => p.videos)))
        break
      }
      batch(() => { this.#have.value = wanted; this.#doubt.value = doubted })
      return true
    } catch {
      if (this.state.value !== 'ready') this.state.value = 'failed'
      return false
    }
  })

  more = (): Promise<boolean> => {
    if (this.adding.value || !this.hasMore) return Promise.resolve(true)
    this.adding.value = true
    return this.#next(async () => {
      try {
        // Counting from what is shown repeats a few rather than skipping any.
        for (let page = Math.floor(this.videos.value.length / PAGE) + 1; ;) {
          const edits = this.#edits, p = await this.#get(page, PAGE)
          if (edits !== this.#edits) continue
          const before = this.videos.value, all = unique([...before, ...p.videos])
          this.#show(p, all)
          // Nothing new: videos were added at the top meanwhile.
          if (all.length > before.length || page >= p.pages) return true
          page++
        }
      } catch { return false } finally { this.adding.value = false }
    })
  }

  /** Follows the server while a page shows this list. */
  follow() {
    let again: ReturnType<typeof setTimeout> | undefined, stopped = false
    const load = async () => { if (!await this.reload() && !stopped) again = setTimeout(load, RETRY) }
    const stop = effect(() => {
      const wanted = this.#wanted()
      doubt.value // each new doubt starts a new load, also during another one
      if (!this.behind.value) {
        if (wanted && this.#have.peek() === '') this.#have.value = wanted // loaded before the first signatures came
        return
      }
      clearTimeout(again)
      void load()
    })
    return () => { stopped = true; clearTimeout(again); stop() }
  }

  change(id: string, how: (v: Video) => Video | null) {
    const now = this.videos.peek(), at = now.findIndex(v => v.id === id)
    this.#edits++
    if (at < 0) return
    const next = how(now[at]!)
    this.videos.value = next ? now.with(at, next) : now.filter(v => v.id !== id)
    if (!next) this.total.value--
  }
  /** Shows the videos in another order. */
  order(videos: Video[]) { this.#edits++; this.videos.value = videos }
}

/** Keeps the videos that did not change as they are, so their cards are left alone. */
function same(before: Video[], after: Video[]): Video[] {
  const old = new Map(before.map(v => [v.id, v]))
  return after.map(v => { const o = old.get(v.id); return o && JSON.stringify(o) === JSON.stringify(v) ? o : v })
}
const unique = (videos: Video[]) => [...new Map(videos.map(v => [v.id, v])).values()]

const kept = new Map<string, VideoList>()
export function listFor(query: Query): VideoList {
  const key = JSON.stringify([query.list, query.filter ?? 'All', query.sort ?? 'date', query.q?.trim(), query.channel, query.ghosts ?? true, query.watched ?? true])
  const list = kept.get(key) ?? new VideoList(query)
  kept.delete(key) // moves it to the end: the most recently used
  kept.set(key, list)
  if (kept.size > REMEMBERED) kept.delete(kept.keys().next().value!)
  return list
}
/** `null` asks for nothing: the list stays empty. */
export function useVideos(query: Query | null): VideoList {
  const list = useMemo(() => query ? listFor(query) : new VideoList({}), [JSON.stringify(query)])
  useEffect(() => query ? list.follow() : undefined, [list])
  return list
}

/** The video on the video page. */
export const watching = signal<VideoDetails | null>(null)
const NO_LIST = new VideoList({})

/** Applies a change to a video wherever it is shown; null takes it out of a list. */
export function changeVideos(id: string, how: (v: Video, list: VideoList) => Video | null) {
  batch(() => {
    kept.forEach(list => list.change(id, v => how(v, list)))
    const w = watching.peek(), next = w?.id === id && how(w, NO_LIST)
    if (next) watching.value = { ...w!, ...next }
  })
}
/** What is known about a video from the lists seen so far. */
export function known(id: string): Video | undefined {
  for (const list of kept.values()) { const v = list.videos.peek().find(x => x.id === id); if (v) return v }
  return undefined
}
export const forgetLists = () => kept.clear()
