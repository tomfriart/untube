import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { many, video } from './library'
import { openApp } from './open'
import type { Playlist } from '../src/data/types'

const boxes = () => [...screen.getByRole('main').children] as HTMLElement[]
const names = () => boxes().map(b => (b.dataset.coming ? 'behind: ' : '') + b.querySelector('h1')!.textContent)
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const tap = (name: string) => userEvent.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name }))
const page = (videos = many(2)) => ({ videos, total: videos.length, ghosts: 0, unwatched: 0, page: 1, pages: 1 })
/** Watch Later answers after `ms`. */
const slow = (ms: number) => ({ phone: true, answers: { 'GET /api/feed': async ({ query }: { query: Record<string, string> }) => { if (query.list === 'later') await wait(ms); return page() } } })

it('keeps the old page on screen until the next one has its videos', async () => {
  await openApp([], '#feed', slow(120)); const feed = boxes()[0]; await tap('Later'); await wait(30)
  expect(names()).toEqual(['Feed', 'behind: Watch Later']); expect(boxes()[0]).toBe(feed); expect(screen.getByRole('link', { name: 'Later' })).toHaveAttribute('aria-current', 'page')
  const next = boxes()[1]!; expect(next.querySelector('.wait')).not.toBeNull(); await waitFor(() => expect(names()).toEqual(['Watch Later'])); expect(boxes()[0]).toBe(next); expect(next.querySelector('.wait')).toBeNull(); expect(within(next).getByRole('heading', { level: 1 })).toHaveFocus()
})
it('does not wait for a slow server for ever', async () => { await openApp([], '#feed', slow(900)); await tap('Later'); await wait(600); expect(names()).toEqual(['Watch Later']); expect(boxes()[0]!.querySelector('.wait')).not.toBeNull() })
it('goes to the last of several quick taps', async () => { await openApp([], '#feed', slow(60)); await tap('Later'); await tap('Library'); await tap('Dashboard'); await waitFor(() => expect(names()).toEqual(['Dashboard'])); await wait(200); expect(names()).toEqual(['Dashboard']) })
it('stays when one returns before the next page is ready', async () => { await openApp([], '#feed', slow(200)); const feed = boxes()[0]; feed!.scrollTop = 300; await tap('Later'); await wait(30); history.back(); await wait(300); expect(names()).toEqual(['Feed']); expect(boxes()[0]).toBe(feed); expect(feed!.scrollTop).toBe(300) })
it('does not call a playlist gone that is being deleted here', async () => {
  const seen: string[] = [], s = await openApp([video('a')], '#playlist/p1', { playlists: [{ id: 'p1', name: 'Trains', video_count: 1 }] as Playlist[], answers: { 'DELETE /api/playlists/p1': () => ({ ok: true }) } })
  const see = new MutationObserver(() => seen.push(document.body.textContent!)); see.observe(document.body, { childList: true, subtree: true, characterData: true })
  await userEvent.click(screen.getByRole('button', { name: 'Delete this playlist' })); await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' })); await waitFor(() => expect(names()).toEqual(['Feed'])); see.disconnect()
  expect(s.sent('DELETE', '/api/playlists/p1')).toHaveLength(1); expect(seen.length).toBeGreaterThan(0); expect(seen.some(t => t.includes('This playlist is gone'))).toBe(false)
})
it('has Add beside the heading of the channels, not above the menu', async () => {
  await openApp([], '#rejected'); const add = screen.getByRole('button', { name: 'Add' }), box = add.closest('section')!; expect(within(box).getByRole('heading')).toHaveTextContent('Channels'); await userEvent.click(add); expect(within(box).getByRole('button', { name: 'Video by URL' })).toBeInTheDocument()
})
it('has a strip of its own along the top on an iPhone, a new one for every colour', async () => {
  vi.stubGlobal('CSS', { supports: (name: string) => name === '-webkit-touch-callout' }); await openApp([], '#feed', { phone: true })
  const strip = document.querySelector('.roof'); expect(strip).toBeInTheDocument(); const { setTheme } = await import('../src/theme/theme'); act(() => setTheme('light')); expect(document.querySelectorAll('.roof')).toHaveLength(1); expect(document.querySelector('.roof')).not.toBe(strip); vi.unstubAllGlobals()
})
it('has no such strip elsewhere', async () => { await openApp([], '#feed', { phone: true }); expect(document.querySelector('.roof')).toBeNull() })
