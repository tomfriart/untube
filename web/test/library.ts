/** A small pretend server for tests of lists, pages and the player. */
import { vi } from 'vitest'
import type { Video } from '../src/data/types'

export const video = (id: string, more: Partial<Video> = {}): Video => ({
  id, title: `Title of ${id}`, channel_id: 'a', channel_name: 'Slow Rails', duration: 600, view_count: 1200, upload_date: '20261220', downloaded_at: '2026-12-20T10:00:00+00:00',
  height: 1080, ghost: false, time: 0, watched: false, fresh: false, later: false, ...more,
})
export interface Call { method: string; path: string; query: Record<string, string>; body: unknown }
export type Answer = (call: Call) => unknown

/** Answers `/api/feed` from `videos`, and anything else from `answers`; an Error becomes a refusal. */
export function server(videos: Video[], answers: Record<string, Answer> = {}) {
  const calls: Call[] = [], state = { videos, calls, down: false, settings: {} as object }
  const feed: Answer = ({ query: q }) => {
    const all = state.videos.filter(v => (q.ghosts !== '0' || !v.ghost) && (!q.channel_id || v.channel_id === q.channel_id) && (!q.q || v.title.toLowerCase().includes(q.q)) && (q.filter !== 'Unwatched' || !v.watched)
      && (q.list !== 'later' || v.later) && (q.list !== 'continue' || (v.time > 0 && !v.watched)) && (q.list !== 'rejected' || v.id.startsWith('rejected')))
    const size = Number(q.per_page), page = Number(q.page)
    return { videos: all.slice((page - 1) * size, page * size), total: all.length, ghosts: state.videos.filter(v => v.ghost).length, unwatched: all.filter(v => !v.watched && !v.ghost).length, page, pages: Math.ceil(all.length / size) || 1 }
  }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    if (init.signal?.aborted) throw new DOMException('stopped', 'AbortError')
    if (state.down) throw new TypeError('offline')
    const u = new URL(url, 'http://x'), call: Call = { method: init.method ?? 'GET', path: u.pathname, query: Object.fromEntries(u.searchParams), body: init.body instanceof FormData ? Object.fromEntries(init.body) : init.body ? JSON.parse(String(init.body)) : undefined }
    calls.push(call)
    if (call.path === '/api/settings' && !(call.method === 'PUT' && answers['PUT /api/settings'])) { state.settings = { ...state.settings, ...call.body as object }; return new Response(JSON.stringify(state.settings)) }
    const answer = answers[`${call.method} ${call.path}`] ?? (call.path === '/api/feed' && call.method === 'GET' ? feed : call.method === 'GET' ? undefined : () => ({ ok: true }))
    if (!answer) return new Response('{"error":"Not found"}', { status: 404 })
    const got = await answer(call)
    if (got instanceof Response) return got
    if (got instanceof Error) return new Response(JSON.stringify({ error: got.message }), { status: got.name === 'Error' ? 400 : Number(got.name) })
    return new Response(JSON.stringify(got))
  }))
  return Object.assign(state, {
    sent: (method: string, path: string) => calls.filter(c => c.method === method && c.path === path),
    feeds: () => calls.filter(c => c.path === '/api/feed' && c.method === 'GET'),
  })
}
/** A refusal with more than words, such as how many tries are left. */
export const refuse = (status: number, body: object) => new Response(JSON.stringify(body), { status })
export const many = (n: number, more: Partial<Video> = {}) => Array.from({ length: n }, (_, i) => video(`v${i}`, more))
