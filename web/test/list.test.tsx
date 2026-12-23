import { renderHook, waitFor } from '@testing-library/preact'
import { beforeEach, describe, expect, it } from 'vitest'
import { topics } from '../src/data/library'
import { changeVideos, forgetLists, useVideos, type Query } from '../src/data/list'
import { many, server, video } from './library'

const known = { videos: '1', progress: '1', later: '1', seen: '1', playlists: '1', channels: '1', settings: '1' }
const show = (query: Query = {}) => renderHook((q: Query) => useVideos(q), { initialProps: query })
const ids = (r: ReturnType<typeof show>) => r.result.current.videos.value.map(v => v.id)
const ready = (r: ReturnType<typeof show>) => waitFor(() => expect(r.result.current.state.value).toBe('ready'))
const settle = () => new Promise(r => setTimeout(r, 30))
beforeEach(() => { forgetLists(); topics.value = { ...known } })

describe('list of videos', () => {
  it('asks for one page, with only what differs from the usual', async () => {
    const s = server(many(3)), r = show(); await ready(r)
    expect(ids(r)).toEqual(['v0', 'v1', 'v2'])
    expect(s.feeds().map(c => c.query)).toEqual([{ page: '1', per_page: '100' }])
    const other = show({ list: 'later', filter: 'Unwatched', sort: 'views', q: ' boat ', channel: 'c', ghosts: false, watched: false }); await ready(other)
    expect(s.feeds().at(-1)!.query).toEqual({ list: 'later', filter: 'Unwatched', sort: 'views', q: 'boat', channel_id: 'c', ghosts: '0', watched: '0', page: '1', per_page: '100' })
  })
  it('sends the viewer\'s own day for Today', async () => {
    const s = server([]), r = show({ filter: 'Today' }); await ready(r)
    const now = new Date(), day = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
    expect(s.feeds()[0]!.query).toMatchObject({ filter: 'Today', day, tz: String(-now.getTimezoneOffset()) })
  })
  it('adds the next page without doubles, also when the list moved', async () => {
    const s = server(many(250)), r = show(); await ready(r)
    expect(r.result.current.hasMore).toBe(true)
    s.videos = [video('new'), ...s.videos]
    await r.result.current.more()
    expect(ids(r)).toHaveLength(199); expect(new Set(ids(r)).size).toBe(199)
    await r.result.current.more(); await r.result.current.more()
    expect(ids(r)).toHaveLength(250); expect(ids(r)[0]).toBe('v0')
  })
  it('skips nothing after videos were taken out here', async () => {
    const s = server(many(150)), r = show(); await ready(r)
    s.videos = s.videos.slice(5); for (let i = 0; i < 5; i++) changeVideos(`v${i}`, () => null)
    expect(r.result.current.total.value).toBe(145)
    while (r.result.current.hasMore) await r.result.current.more()
    expect(ids(r)).toHaveLength(145)
  })
  it('follows the server and keeps its length', async () => {
    const s = server(many(350)), r = show(); await ready(r)
    await r.result.current.more(); await r.result.current.more(); expect(ids(r)).toHaveLength(300)
    s.videos = [video('new'), ...s.videos]; s.calls.length = 0
    topics.value = { ...known, videos: '2' }
    expect(r.result.current.behind.value).toBe(true); expect(r.result.current.state.value).toBe('ready'); expect(ids(r)).toHaveLength(300)
    await waitFor(() => expect(ids(r)[0]).toBe('new'))
    expect(ids(r).length).toBeGreaterThanOrEqual(300); expect(s.feeds().map(c => c.query.per_page)).toEqual(['200', '200']); expect(r.result.current.behind.value).toBe(false)
  })
  it('draws nothing again when the answer is the same', async () => {
    server(many(3)); const r = show(); await ready(r)
    const before = r.result.current.videos.value
    topics.value = { ...known, progress: '2' }; await settle()
    expect(r.result.current.behind.value).toBe(false); expect(r.result.current.videos.value).toBe(before)
  })
  it('does not load twice when the signatures arrive after the first answer', async () => {
    topics.value = {}; const s = server(many(3)), r = show(); await ready(r)
    topics.value = { ...known }; await settle(); expect(s.feeds()).toHaveLength(1)
  })
  it('ignores topics it does not depend on', async () => {
    const s = server(many(3)), r = show(); await ready(r)
    topics.value = { ...known, playlists: '2', channels: '2' }; await settle(); expect(s.feeds()).toHaveLength(1)
    const p = show({ list: 'playlist:p' }); await waitFor(() => expect(p.result.current.state.value).toBe('ready'))
    topics.value = { ...known, playlists: '3', channels: '2' }; await waitFor(() => expect(s.feeds()).toHaveLength(3))
  })
  it('never lets the answer to an older search replace a newer one', async () => {
    let slow!: (v: unknown) => void
    const page = (id: string) => ({ videos: [video(id)], total: 1, ghosts: 0, unwatched: 1, page: 1, pages: 1 })
    server([], { 'GET /api/feed': c => c.query.q === 'old' ? new Promise(r => { slow = () => r(page('old')) }) : page('new') })
    const r = show({ q: 'old' }); await settle(); r.rerender({ q: 'new' }); await ready(r); slow(0); await settle()
    expect(ids(r)).toEqual(['new'])
  })
  it('keeps a change made here when an older answer comes in', async () => {
    const s = server(many(3)), r = show(); await ready(r)
    let slow!: () => void; const gate = new Promise<void>(g => { slow = g }), plain = globalThis.fetch
    let first = true
    globalThis.fetch = (async (...a: Parameters<typeof fetch>) => { const answer = await plain(...a); if (first) { first = false; await gate } return answer }) as typeof fetch
    topics.value = { ...known, seen: '2' }; await settle()
    changeVideos('v1', () => null); s.videos = s.videos.filter(v => v.id !== 'v1'); slow(); await settle()
    expect(ids(r)).toEqual(['v0', 'v2'])
  })
  it('says when the first load failed, and recovers', async () => {
    const s = server(many(1)); s.down = true
    const r = show(); await waitFor(() => expect(r.result.current.state.value).toBe('failed'))
    s.down = false; await r.result.current.reload(); expect(r.result.current.state.value).toBe('ready')
    s.down = true; await r.result.current.reload(); expect(r.result.current.state.value).toBe('ready'); expect(ids(r)).toEqual(['v0'])
  })
  it('is there at once when shown again', async () => {
    const s = server(many(150)), r = show(); await ready(r); await r.result.current.more(); r.unmount()
    const again = show(); expect(ids(again)).toHaveLength(150); await settle(); expect(s.feeds()).toHaveLength(2)
  })
})
