/** Opens the games with a small pretend library, and plays them. */
import { act, fireEvent, screen } from '@testing-library/preact'
import { expect, vi } from 'vitest'
import { hill, openKids } from './kids'

export const IDS = ['puzzle', 'drawing', 'racing', 'building', 'cooking', 'washing', 'shapes', 'train', 'pairs', 'counting', 'tracing', 'writing', 'numbers', 'name', 'first', 'next', 'music', 'hiding'] as const
export type Id = typeof IDS[number]
export const NAMES: Record<Id, [string, string]> = { puzzle: ['Puzzle', 'Puzzel'], drawing: ['Drawing', 'Tekenen'], racing: ['Racing', 'Racen'], building: ['Building', 'Bouwen'], cooking: ['Cooking', 'Koken'], washing: ['Washing', 'Wassen'], shapes: ['Shapes', 'Vormen'], train: ['Sorting', 'Sorteren'], pairs: ['Pairs', 'Memory'], counting: ['Counting', 'Tellen'], tracing: ['Tracing', 'Overtrekken'], writing: ['Writing', 'Schrijven'], numbers: ['Numbers', 'Cijfers'], name: ['My name', 'Mijn naam'], first: ['First letter', 'Beginletter'], next: ['What’s next?', 'Wat volgt?'], music: ['Music', 'Muziek'], hiding: ['Hide and seek', 'Verstoppertje'] }
export const games = (more: object = {}, open: Partial<Record<Id, number>> = {}) => ({ left: 1800, finish: true, grow: true, open: { ...Object.fromEntries(IDS.map(g => [g, 1])), ...open }, ...more })
/** What the server says about the games, which changes as it would there. */
export async function open(g: ReturnType<typeof games> | null = games(), more: object = {}) {
  const what: Record<string, unknown> = hill({ games: g, ...more }), sent: [string, unknown][] = [], off = { value: false }
  const s = await openKids(what, { answers: {
    'GET /api/kids/now': () => ({ time: what.time, goes_on: true, sign: 'one', coming: null, games: what.games }),
    'POST /api/kids/games/playing': ({ body }) => { sent.push(['playing', body]); if (off.value) throw new Error('down'); const now = what.games as ReturnType<typeof games>; what.games = { ...now, left: now.left === null ? null : Math.max(0, now.left - (body as { seconds: number }).seconds) }; return { time: what.time, goes_on: true, sign: 'one', coming: null, games: what.games } },
    'GET /api/kids/drawings': () => ({ drawings: [{ id: 2, made: '2026-12-25T10:00:00', picture: '/api/kids/drawings/2/picture' }] }),
    ...Object.fromEntries(IDS.map(id => [`POST /api/kids/games/${id}`, ({ body }: { body: unknown }) => { sent.push([id, body]); if (off.value) throw new Error('down'); const now = what.games as ReturnType<typeof games>, l = (body as { level: number }).level; what.games = { ...now, open: { ...now.open, [id]: now.grow ? Math.max(now.open[id]!, l + 1) : now.open[id] } }; return { games: what.games } }])),
  } })
  return Object.assign(s, { what, sent, off })
}
export const click = (el: Element) => { fireEvent.click(el) }
export const hub = async (dutch = false) => { click(await screen.findByRole('button', { name: dutch ? 'Spelletjes' : 'Games' })); await screen.findByRole('heading', { name: dutch ? 'Wat gaan we spelen?' : 'What shall we play?' }, { timeout: 5000 }) }
export const start = async (id: Id, dutch = false) => { await hub(dutch); click(screen.getByRole('button', { name: NAMES[id][dutch ? 1 : 0] })); return screen.findByRole('region', { name: NAMES[id][dutch ? 1 : 0] }) }
export const buttons = (game: Element, kind: string) => [...game.querySelectorAll<HTMLButtonElement>(kind)]

/** Plays a level as a child would that tries everything. */
export const PLAY: Record<string, (game: HTMLElement) => Promise<void> | void> = {
  carry: game => { for (const thing of buttons(game, '.g-carry')) { for (const goal of buttons(game, '.g-goal')) { if (thing.dataset.placed !== undefined) break; if (thing.getAttribute('aria-pressed') !== 'true') click(thing); click(goal) } expect(thing.dataset.placed, thing.getAttribute('aria-label')!).toBe('') } },
  pairs: game => { const cards = buttons(game, '.g-card'); for (const a of cards) for (const b of cards) if (a !== b && a.dataset.right === undefined && b.dataset.right === undefined) { click(a); click(b) } },
  counting: game => { for (const apple of buttons(game, '.g-apple')) if (!screen.queryByRole('dialog')) click(apple) },
  tracing: game => { const bee = game.querySelector('.g-bee')!; for (let i = 0; i < 90; i++) fireEvent.keyDown(bee, { key: 'ArrowRight' }) },
  writing: game => { for (let i = 0; i < 400 && !screen.queryByRole('dialog'); i++) { const pen = game.querySelector('.g-pen'); if (!pen) break; fireEvent.keyDown(pen, { key: 'ArrowRight' }) } },
  first: async game => { for (let i = 0; i < 9 && !screen.queryByRole('dialog'); i++) { for (const b of buttons(game, '.g-word-card, .g-choice')) if (!b.disabled) click(b); await act(() => new Promise(go => setTimeout(go, 1150))) } },
  next: game => { for (let i = 0; i < 3; i++) for (const t of buttons(game, '.g-pick')) if (game.querySelector('.g-gap')) click(t) },
  music: async game => { await act(() => new Promise(go => setTimeout(go, 10))); for (let i = 0; i < 8; i++) for (const s of buttons(game, '.g-singer')) if (game.querySelector('.g-tune i:not([data-on])')) click(s) },
  hiding: game => { for (const b of buttons(game, '.g-bush')) click(b) },
  building: game => { for (let i = 0; i < 16 && buttons(game, '.g-spot').some(b => b.dataset.full === undefined); i++) for (const b of buttons(game, '.g-brick')) for (const s of buttons(game, '.g-spot[data-open]')) { if (b.dataset.placed !== undefined) break; if (b.getAttribute('aria-pressed') !== 'true') click(b); click(s) } },
  // Everything on the shelf as often as it goes on the board, cut, into the pan, then stirring.
  cooking: async game => {
    for (const till = performance.now() + 12_000; performance.now() < till && !game.querySelector('.g-stir');) {
      const next = game.querySelector('.g-cut') ?? game.querySelector('.g-slices')
      if (next) click(next); else for (const t of buttons(game, '.g-take')) if (!t.disabled && !game.querySelector('.g-cut')) { click(t); await act(async () => {}) }
      await act(() => new Promise(go => setTimeout(go, 10)))
    }
    for (let i = 0; i < 8; i++) { const s = game.querySelector('.g-stir'); if (s) click(s) }
    await act(() => new Promise(go => setTimeout(go, 10)))
  },
  // Everything that can be used, on the toy that stands in the water; the next one comes when it is in the box.
  washing: async game => {
    for (let i = 0; i < 120 && !screen.queryByRole('dialog'); i++) {
      for (const t of buttons(game, '.g-washer')) if (!t.disabled) { click(t); for (let n = 0; n < 40; n++) click(game.querySelector('.g-dirty')!) }
      await act(() => new Promise(go => setTimeout(go, 100)))
    }
  },
  // Faster than the clock: each picture is fifty milliseconds later.
  racing: async game => {
    let time = 0; vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => setTimeout(() => f(time += 50), 0)); vi.stubGlobal('cancelAnimationFrame', clearTimeout)
    try {
      click(game.querySelector('.g-lights')!)
      for (let i = 0; i < 4000 && !screen.queryByRole('dialog'); i++) { await act(() => new Promise(go => setTimeout(go, 1))); const star = [...game.querySelectorAll<HTMLElement>('.g-star:not([data-got])')].find(s => parseFloat(s.style.left) > passed(game)), lane = star && buttons(game, '.g-lanes button').findIndex(b => Math.abs(parseFloat(b.style.top) + parseFloat(b.style.height) / 2 - parseFloat(star.style.top)) < 2); if (lane !== undefined && lane >= 0) click(buttons(game, '.g-lanes button')[lane]!) }
    } finally { vi.unstubAllGlobals() }
  },
}
/** So far the road went by. */
const passed = (game: HTMLElement) => -Number(/translate3d\((-?[\d.]+)px/.exec(game.querySelector<HTMLElement>('.g-course')!.style.transform)?.[1] ?? 0)
PLAY.name = PLAY.writing!; PLAY.numbers = PLAY.writing!
export const play = (id: Id, game: HTMLElement) => (PLAY[id] ?? PLAY.carry!)(game)

