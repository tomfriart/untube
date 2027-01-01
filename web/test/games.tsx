/** Opens the games with a small pretend library, and plays them. */
import { act, fireEvent, screen } from '@testing-library/preact'
import { expect, vi } from 'vitest'
import { drop, ready } from '../src/games/saves'
import { hill, openKids } from './kids'


export const IDS = ['puzzle', 'differences', 'drawing', 'dressing', 'hairdresser', 'caring', 'baby', 'dentist', 'racing', 'building', 'cooking', 'shop', 'washing', 'trash', 'planets', 'dinos', 'shapes', 'train', 'pairs', 'counting', 'sums', 'tracing', 'writing', 'numbers', 'name', 'first', 'next', 'music', 'hiding'] as const
export type Id = typeof IDS[number]
export const NAMES: Record<Id, [string, string]> = { puzzle: ['Puzzle', 'Puzzel'], differences: ['Differences', 'Verschillen'], drawing: ['Drawing', 'Tekenen'], dressing: ['Getting dressed', 'Aankleden'], hairdresser: ['Hairdresser', 'Kapper'], caring: ['Animal doctor', 'Dierendokter'], baby: ['Baby', 'Baby'], dentist: ['Dentist', 'Tandarts'], racing: ['Racing', 'Racen'], building: ['Building', 'Bouwen'], cooking: ['Cooking', 'Koken'], shop: ['Shopping', 'Winkelen'], washing: ['Washing', 'Wassen'], trash: ['Waste', 'Afval'], planets: ['Planets', 'Planeten'], dinos: ['Dinosaurs', 'Dino\'s'], shapes: ['Shapes', 'Vormen'], train: ['Sorting', 'Sorteren'], pairs: ['Pairs', 'Memory'], counting: ['Counting', 'Tellen'], sums: ['Adding up', 'Optellen'], tracing: ['Tracing', 'Overtrekken'], writing: ['Writing', 'Schrijven'], numbers: ['Numbers', 'Cijfers'], name: ['My name', 'Mijn naam'], first: ['First letter', 'Beginletter'], next: ['What’s next?', 'Wat volgt?'], music: ['Music', 'Muziek'], hiding: ['Hide and seek', 'Verstoppertje'] }
export const games = (more: object = {}, open: Partial<Record<Id, number>> = {}) => ({ left: 1800, finish: true, grow: true, open: { ...Object.fromEntries(IDS.map(g => [g, 1])), ...open }, ...more })
/** What the server says about the games, which changes as it would there. */
export async function open(g: ReturnType<typeof games> | null = games(), more: object = {}, turns = false, /** What the server keeps of games that were left; it changes as it would there. */ saves: Record<string, { level: number; state: Record<string, unknown> }> = {}) {
  drop()
  const what: Record<string, unknown> = hill({ games: g, ...more }), sent: [string, unknown][] = [], off = { value: false }, keep = (id: string) => ({ [`PUT /api/kids/games/${id}/saved`]: ({ body }: { body: unknown }) => { if (off.value) throw new Error('down'); saves[id] = body as never; return { ok: true } }, [`DELETE /api/kids/games/${id}/saved`]: () => { if (off.value) throw new Error('down'); delete saves[id]; return { ok: true } } })
  const s = await openKids(what, { turns, answers: {
    'GET /api/kids/now': () => ({ time: what.time, goes_on: true, sign: 'one', coming: null, games: what.games }),
    'POST /api/kids/games/playing': ({ body }) => { sent.push(['playing', body]); if (off.value) throw new Error('down'); const now = what.games as ReturnType<typeof games>; what.games = { ...now, left: now.left === null ? null : Math.max(0, now.left - (body as { seconds: number }).seconds) }; return { time: what.time, goes_on: true, sign: 'one', coming: null, games: what.games } },
    'POST /api/kids/games/signs': ({ body }) => { sent.push(['signs', body]); if (off.value) throw new Error('down'); return { ok: true } },
    'GET /api/kids/drawings': () => ({ drawings: [{ id: 2, made: '2026-12-25T10:00:00', picture: '/api/kids/drawings/2/picture' }] }),
    'GET /api/kids/games/saved': () => ({ saved: JSON.parse(JSON.stringify(saves)) as object }), ...Object.assign({}, ...[...IDS, 'sheet'].map(keep)) as object,
    ...Object.fromEntries(IDS.map(id => [`POST /api/kids/games/${id}`, ({ body }: { body: unknown }) => { sent.push([id, body]); if (off.value) throw new Error('down'); const now = what.games as ReturnType<typeof games>, l = (body as { level: number }).level; what.games = { ...now, open: { ...now.open, [id]: now.grow ? Math.max(now.open[id]!, l + 1) : now.open[id] } }; return { games: what.games } }])),
  } })
  return Object.assign(s, { what, sent, off, saves })
}
/** Thrown by what a child does next, once `halt` says that it has had enough. */
export class Halt extends Error {}
export const stop: { halt?: (() => boolean) | undefined } = {}
const goes = () => { if (stop.halt?.()) throw new Halt('enough') }
export const click = (el: Element) => { goes(); fireEvent.click(el) }
const press = (el: Element, key: string) => { goes(); fireEvent.keyDown(el, { key }) }
/** Lets time run on by itself, and faster when `pass` asks for it. Before the game opens. */
export const quick = () => { vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 10 }) }
export const pass = (ms: number) => act(async () => { if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(ms); else await new Promise(go => setTimeout(go, ms)) })
export const over = () => !!screen.queryByRole('dialog')
/** Again and again, with time in between, until the end is said. */
export const until = async (once: () => void, ms = 250, times = 400) => { for (let i = 0; i < times && !over(); i++) { once(); await pass(ms) } }
export const hub = async (dutch = false) => { click(await screen.findByRole('button', { name: dutch ? 'Spelletjes' : 'Games' })); await screen.findByRole('heading', { name: dutch ? 'Wat gaan we spelen?' : 'What shall we play?' }, { timeout: 5000 }); await known() }
/** Until it is known what was left: from then on a game begins with the tap itself. */
const known = async () => { for (let i = 0; i < 300 && !ready.peek(); i++) await pass(1) }
export const start = async (id: Id, dutch = false) => { await hub(dutch); click(screen.getByRole('button', { name: NAMES[id][dutch ? 1 : 0] })); const game = await screen.findByRole('region', { name: NAMES[id][dutch ? 1 : 0] }); return game }
export const buttons = (game: Element, kind: string) => [...game.querySelectorAll<HTMLButtonElement>(kind)]

/** Plays a level as a child would that tries everything. */
export const PLAY: Record<string, (game: HTMLElement) => Promise<void> | void> = {
  carry: game => { for (const thing of buttons(game, '.g-carry')) { for (const goal of buttons(game, '.g-goal')) { if (thing.dataset.placed !== undefined) break; if (thing.getAttribute('aria-pressed') !== 'true') click(thing); click(goal) } expect(thing.dataset.placed, thing.getAttribute('aria-label')!).toBe('') } },
  // Remembers nothing: every door with every other one.
  pairs: async game => {
    const doors = buttons(game, '.act-door'), two = doors.flatMap((a, i) => doors.slice(i + 1).map(b => [a, b] as const)), shut = (d: HTMLElement) => d.dataset.gone === undefined, tapped = async (d: HTMLElement) => { for (let i = 0; i < 60 && d.dataset.open === undefined; i++) { click(d); if (d.dataset.open === undefined) await pass(250) } }
    await pass(5000)
    for (let round = 0; round < 4 && !over(); round++) for (const [a, b] of two) if (!over() && shut(a) && shut(b)) { await tapped(a); await tapped(b); await pass(1600) }
    await pass(3000)
  },
  // One after another, and brought each time: too few is not wrong.
  counting: game => until(() => { const guest = game.querySelector<HTMLElement>('.act-guest')!; if (guest.dataset.mood === 'glad' || guest.dataset.mood === 'eats') return; for (const c of ['red', 'green']) { const apple = game.querySelector(`.act-carry.tree.${c}`), wants = game.querySelector(`[data-wants=${c}] i:not([data-on])`) ?? (c === 'red' && !game.querySelector('[data-wants]')); if (apple && wants) click(apple) } const bring = game.querySelector('.act-bring'); if (bring) click(bring) }),
  // Everything that hangs there, on everybody, and then out.
  dressing: game => until(() => { const jump = game.querySelector('.dress-jumps'); if (jump) { click(jump); return } for (const d of game.querySelectorAll('.dress-doll').length > 1 ? [0, 1] : [-1]) for (const h of buttons(game, '.dress-hangs')) if (h.isConnected) { if (h.getAttribute('aria-pressed') !== 'true') click(h); if (d >= 0) click(buttons(game, '.dress-doll')[d]!) } }, 500),
  // Everything there is, and the curtain when there is one.
  differences: game => until(() => { const c = game.querySelector<HTMLButtonElement>('.diff-curtain'); if (c && c.dataset.calls !== undefined) click(c); else for (const s of buttons(game, '.diff-spot:not([data-found])')) click(s) }, 500),
  // Apart, and every thing in every bin.
  trash: game => until(() => { for (const h of buttons(game, '.trash-whole')) click(h); for (const p of buttons(game, '.trash-piece:not(:disabled)')) for (const b of buttons(game, '.trash-bin')) if (p.isConnected && !p.disabled) { if (p.getAttribute('aria-pressed') !== 'true') click(p); click(b) } }),
  // All there is on the shelves, everything over the beam, and coins until it is right. What lies there is given before another one is added: then no amount is passed over, also not by a child that left in between.
  shop: game => until(() => { const buy = buttons(game, '.shop-buy:not(:disabled)'); if (buy.length) { for (const b of buy) click(b); return } const give = game.querySelector('.shop-give'), pile = game.querySelector('.shop-pile:not(:disabled)'); if (pile) { if (give && game.querySelector('.shop-coin')) click(give); if (game.querySelectorAll('.shop-coin').length >= 12) { for (const c of buttons(game, '.shop-coin').slice(0, 4)) click(c); click(buttons(game, '.shop-pile').at(-1)!) } else click(pile); return } for (const w of buttons(game, '.shop-ware:not(:disabled)')) click(w) }, 400),
  // Every tool, again and again.
  dentist: game => until(() => { const thing = game.querySelector('.bench-thing')!; for (const b of buttons(game, '.bench-tool:not(:disabled)')) if (b.isConnected) { click(b); for (let i = 0; i < 6; i++) click(thing) } }, 60, 900),
  // Every tool, again and again.
  hairdresser: game => until(() => { const thing = game.querySelector('.bench-thing')!; for (const b of buttons(game, '.bench-tool:not(:disabled)')) if (b.isConnected) { click(b); for (let i = 0; i < 6; i++) click(thing) } }, 60, 900),
  // Every tool, again and again.
  caring: game => until(() => { const thing = game.querySelector('.bench-thing')!; for (const b of buttons(game, '.bench-tool:not(:disabled)')) if (b.isConnected) { click(b); for (let i = 0; i < 6; i++) click(thing) } }, 60, 900),
  // Every tool, again and again.
  baby: game => until(() => { const thing = game.querySelector('.bench-thing')!; for (const b of buttons(game, '.bench-tool:not(:disabled)')) if (b.isConnected) { click(b); for (let i = 0; i < 6; i++) click(thing) } }, 60, 900),
  // Everything to every place, every planet that is asked, and the rocket from one to the next.
  planets: game => until(() => { const rocket = game.querySelector<HTMLButtonElement>('.sky-rocket:not(:disabled)'); if (rocket) { click(rocket); return } const next = game.querySelector<HTMLElement>('[data-next]')?.dataset.next; if (next) { click(game.querySelector(`button[data-planet=${next}]`)!); return } if (buttons(game, '.g-carry:not([data-placed])').length) void PLAY.carry!(game) }, 300),
  // The sand away, the eggs open, everything where it belongs, and past the film.
  dinos: game => until(() => { const on = game.querySelector('.film-on'); if (on) { click(on); return } const sand = game.querySelector('.dino-sand'); if (sand) { click(sand); return } const shut = buttons(game, '.g-carry').find(e => e.dataset.cracks && e.dataset.cracks !== '3'); if (shut) { click(shut); return } if (buttons(game, '.g-carry:not([data-placed])').length) void PLAY.carry!(game) }, 400),
  // Every card, or every digit on every slate.
  sums: game => until(() => { if (game.querySelector('.sum-together')) return; for (const c of buttons(game, '.sum-card')) click(c); for (const s of buttons(game, '.sum-slate')) for (let d = 0; d < 10; d++) if (s.isConnected && s.dataset.ready === undefined) press(s, `${d}`) }),
  // A piece that is upside down is turned by the first tap; when it is whole everything in it can be tapped.
  puzzle: async game => { const pick = game.querySelector('.act-pick'); if (pick) click(pick); await until(() => { const alive = buttons(game, '.act-touch'); if (alive.length) { for (const a of alive) click(a); return } for (const p of buttons(game, '.g-carry')) if (p.dataset.placed === undefined && !p.disabled) { if (p.getAttribute('aria-pressed') !== 'true') click(p); for (const g of buttons(game, '.g-goal')) if (!g.disabled && p.dataset.placed === undefined) { if (p.getAttribute('aria-pressed') !== 'true') click(p); if (!g.disabled) click(g) } } }, 400) },
  // The pump, the numbers, and then always to where the next one comes down.
  shapes: async game => { await PLAY.carry!(game); await until(() => {
    const push = game.querySelector('.act-pump, .act-count'), steer = game.querySelector('.act-steer'), next = [...game.querySelectorAll<HTMLElement>('.act-star[data-good]')].at(0)
    if (push) click(push); if (steer && next) goes(); if (steer && next) fireEvent.pointerDown(steer, { clientX: Number(/translate\((-?[\d.]+)px/.exec(next.style.transform)![1]) + parseFloat(next.style.width) / 2, button: 0, pointerId: 1 })
  }, 120, 900) },
  train: async game => { await pass(1700); await PLAY.carry!(game); await until(() => { const rope = game.querySelector('.act-rope'); if (rope && !game.querySelector('[data-ride]')) click(rope) }) },
  tracing: game => until(() => { const bee = game.querySelector('.g-bee')!; for (let i = 0; i < 90; i++) press(bee, 'ArrowRight') }, 700, 60),
  // Along the letters, and then what comes after it: ducks to count, or stickers for the sign.
  writing: game => until(() => { for (let i = 0; i < 400; i++) { const pen = game.querySelector('.g-pen'); if (!pen) break; press(pen, 'ArrowRight') } for (const d of buttons(game, '.act-count-me')) if (d.dataset.on === undefined) click(d); const ready = game.querySelector('.act-ready'); if (ready) click(ready) }, 400),
  // Every picture or letter; and with monsters everything on offer to each of them in turns.
  first: async game => { let step = 0; await until(() => {
    for (const b of buttons(game, '.g-word-card, .g-choice')) if (!b.disabled) click(b)
    const monsters = buttons(game, '.act-monster'); step++; buttons(game, '.act-carry.meal').forEach((m, i) => { if (monsters.length && m.isConnected) { click(m); click(monsters[(step + i) % monsters.length]!) } })
  }, 300) },
  // Every piece until it is whole, and then the cocoon.
  next: game => until(() => { const cocoon = game.querySelector('.act-cocoon'); if (cocoon) click(cocoon); else for (const t of buttons(game, '.act-carry.ball')) if (game.querySelector('.g-gap')) click(t) }),
  // Sings it back, and then conducts: any tap is the next note.
  music: async game => { await pass(20); await until(() => { if (game.querySelector('.act-stage[data-concert]')) { click(game.querySelector('.g-singer')!); return } for (const s of buttons(game, '.g-singer')) if (game.querySelector('.g-tune i:not([data-on])')) click(s) }, 300) },
  hiding: game => { let i = 0; return until(() => { const count = game.querySelector('.act-count'), spots = buttons(game, '.act-spot'); if (count) click(count); else click(spots[i++ % spots.length]!) }) },
  building: game => { for (let i = 0; i < 16 && buttons(game, '.g-spot').some(b => b.dataset.full === undefined); i++) for (const b of buttons(game, '.g-brick')) for (const s of buttons(game, '.g-spot[data-open]')) { if (b.dataset.placed !== undefined) break; if (b.getAttribute('aria-pressed') !== 'true') click(b); click(s) } return until(() => { for (const b of buttons(game, '.act-home')) if (b.dataset.on === undefined) click(b) }) },
  // Everything on the shelf as often as it goes on the board, cut, into the pan, then stirring.
  // What has to be done now goes first; of what lies there everything is tried, as the card says no to what is not asked.
  cooking: async game => {
    for (const till = performance.now() + 25_000; performance.now() < till && !screen.queryByRole('dialog');) {
      const now = ['.act-bite', '.g-cut', '.g-slices', '.g-slice', '.g-oven[data-calls]', '.ck-hold', '.g-stir'].map(s => game.querySelector<HTMLButtonElement>(s)).find(Boolean)
      if (now?.matches('.act-bite') && game.dataset.waits) return
      if (now) click(now); else for (const t of buttons(game, '.ck-rub, .act-carry, .ck-tub, .g-take')) if (t.isConnected && !t.disabled && !game.querySelector('.g-cut')) { click(t); await act(async () => {}) }
      await act(() => new Promise(go => setTimeout(go, 10)))
    }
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
    let time = 0; const raf = requestAnimationFrame, caf = cancelAnimationFrame; vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => setTimeout(() => f(time += 50), 0)); vi.stubGlobal('cancelAnimationFrame', clearTimeout)
    try {
      click(game.querySelector('.g-lights')!)
      for (let i = 0; i < 4000 && !screen.queryByRole('dialog'); i++) { await act(() => new Promise(go => setTimeout(go, 1))); const horn = game.querySelector('.act-horn[data-calls]'); if (horn) click(horn); const star = [...game.querySelectorAll<HTMLElement>('.g-star:not([data-got])')].find(s => parseFloat(s.style.left) > passed(game)), lane = star && buttons(game, '.g-lanes button').findIndex(b => Math.abs(parseFloat(b.style.top) + parseFloat(b.style.height) / 2 - parseFloat(star.style.top)) < 2); if (lane !== undefined && lane >= 0) click(buttons(game, '.g-lanes button')[lane]!) }
    } finally { vi.stubGlobal('requestAnimationFrame', raf); vi.stubGlobal('cancelAnimationFrame', caf) }
  },
}
/** So far the road went by. */
const passed = (game: HTMLElement) => -Number(/translate3d\((-?[\d.]+)px/.exec(game.querySelector<HTMLElement>('.g-course')!.style.transform)?.[1] ?? 0)
PLAY.name = PLAY.writing!; PLAY.numbers = PLAY.writing!
export const play = (id: Id, game: HTMLElement) => (PLAY[id] ?? PLAY.carry!)(game)

/** Of the games that go on in another way every ten levels: one of each. */
export const OTHER: [Id, number[]][] = [['hiding', [12, 25, 33, 47, 58]], ['counting', [5, 14, 24, 31, 40, 52]], ['pairs', [12, 21, 32, 43, 52]], ['sums', [15, 25, 30, 45, 60]], ['dressing', [15, 25, 35, 45, 60]], ['differences', [15, 25, 35, 45, 60]], ['trash', [15, 25, 35, 45, 60]], ['dinos', [2, 6, 8, 19, 20, 33, 42, 45, 54, 55, 56]], ['planets', [15, 25, 35, 43, 48, 60]], ['baby', [6, 15, 28, 38, 43, 48, 60]], ['caring', [6, 15, 28, 38, 48, 60]], ['hairdresser', [6, 18, 25, 35, 45, 60]], ['dentist', [6, 15, 25, 35, 45, 60]], ['shop', [6, 15, 23, 28, 35, 45, 60]], ['train', [15, 30, 60]], ['shapes', [22, 43]], ['next', [16, 34, 60]], ['first', [12, 31, 36, 43, 55, 60]], ['puzzle', [2, 3, 5, 7, 41]], ['tracing', [12, 22, 45]], ['music', [12, 33, 60]]]
