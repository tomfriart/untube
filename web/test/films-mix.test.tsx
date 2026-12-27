/** A series in a random order: which one comes next, and what is not kept. */
import { act, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { heading, open, part, WATCH } from './cinema'
import { film } from './film'
import { mixed } from '../src/films/mix'

beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
const parts = Array.from({ length: 12 }, (_, i) => part(`f${i + 10}`, 1 + Math.floor(i / 6), 1 + i % 6, `Part ${i}`)), ids = (all: { id: string }[]) => all.map(p => p.id)

describe('the order', () => {
  it('every episode once, and the same again for the same number', () => {
    const one = ids(mixed(parts, 5)); expect([...one].sort()).toEqual(ids(parts).sort()); expect(ids(mixed(parts, 5))).toEqual(one); expect(ids(mixed(parts, 6))).not.toEqual(one); expect(one).not.toEqual(ids(parts))
  })
  it('the specials only when there is nothing else', () => {
    const special = part('f99', 0, 1, 'Making of'); expect(ids(mixed([...parts, special], 3))).not.toContain('f99'); expect(ids(mixed([special], 3))).toEqual(['f99'])
  })
})

describe('while it plays', () => {
  const [a, b, last] = mixed(parts, 5).filter((_, i, all) => i < 2 || i === all.length - 1) as [typeof parts[0], typeof parts[0], typeof parts[0]]
  const of = (p: typeof a, more = {}) => film({ id: p.id, of: 3, title: p.title, series: 'Tidewatch', season: p.season, episode: p.episode, until: p.episode, next: part('f77', 1, 2, 'The one after it'), ...more })
  const answers = { 'GET /api/films/title/3': () => ({ ...WATCH, videos: parts }), ...Object.fromEntries([a, b, last].map(p => [`GET /api/films/${p.id}`, () => of(p, { time: 1200 })])), [`PUT /api/films/${a.id}/progress`]: () => ({ ok: true }) }
  it('another one comes next, in the same random order', async () => {
    await open(`#series/${a.id}?shuffle=5`, { answers }); await heading(a.title); await screen.findAllByRole('button', { name: /^Next/ }); const next = within(await screen.findByRole('region', { name: 'Next, shuffled' })).getByRole('link'); expect(next).toHaveAttribute('href', `#series/${b.id}?shuffle=5`); expect(next).toHaveTextContent(b.title)
    await userEvent.click(next); await heading(b.title); expect(location.hash).toBe(`#series/${b.id}?shuffle=5`)
  })
  it('also by itself at the end', async () => {
    const s = await open(`#series/${a.id}?shuffle=5`, { answers }); await heading(a.title); await screen.findByRole('region', { name: 'Next, shuffled' }); s.media.ready(); act(() => s.media.end()); expect(await screen.findByText(new RegExp(`Season ${b.season}, episode ${b.episode}: ${b.title}`))).toBeInTheDocument()
  })
  it('from its beginning, and where one was in the series stays as it was', async () => {
    const s = await open(`#series/${a.id}?shuffle=5`, { answers }); await heading(a.title); await waitFor(() => expect(s.media.el().getAttribute('src')).toContain('from=0')); s.media.ready(); act(() => { s.media.run(60); s.media.el().pause() }); act(() => s.media.end()); expect(s.calls.filter(c => c.path.endsWith('/progress'))).toEqual([])
  })
  it('after the last one it is over', async () => { await open(`#series/${last.id}?shuffle=5`, { answers }); await heading(last.title); await waitFor(() => expect(screen.queryByRole('region', { name: /^Next/ })).toBeNull()); expect(screen.queryByRole('button', { name: /^Next/ })).toBeNull() })
  it('without it nothing changed', async () => { await open(`#series/${a.id}`, { answers }); await heading(a.title); expect(within(screen.getByRole('region', { name: 'Next' })).getByRole('link')).toHaveAttribute('href', '#series/f77') })
})
