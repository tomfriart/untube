/** A child leaves a game in the middle and comes back: everything is as it was, and it can go on. */
import { screen, waitFor, within } from '@testing-library/preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { chance } from '../src/games/chance'
import { buttons, click, games, Halt, IDS, NAMES, open, OTHER, over, pass, play, quick, stop, type Id } from './games'

afterEach(() => { stop.halt = undefined; vi.useRealTimers(); vi.unstubAllGlobals() })
const ABOUT = { name: 'Zoë', language: 'en' as const, pictures: ['/a', '/b', '/c'] }
/** What goes on by itself is somewhere else by the time one is back, or is followed on the clock. */
const MOVES: Partial<Record<Id, (level: number) => boolean>> = { racing: () => true, trash: l => l > 20 }, REAL = ['racing', 'washing', 'cooking']
/** These ask again when one comes back. */
const ASKS: Id[] = ['next', 'first', 'music', 'puzzle'], PICKED = '.g-carry, .g-goal, .act-carry, .g-brick, .g-spot, .trash-piece, .trash-bin, .dress-hangs, .dress-doll, .act-monster'
/** Not among those that go on in another way every ten levels, but each with something else to keep. */
const MORE: [Id, number[]][] = [['cooking', [2, 3, 4, 5, 6, 7, 8]], ['writing', [20, 40, 60]], ['numbers', [12, 30, 60]], ['name', [7, 20, 47]]]
/** What was drawn by hand may be a tenth of a point beside it. */
const same = (a = '', b = '') => { if (a === b || !a.includes(' d=')) return a === b; const x = a.split(/(-?\d+\.?\d*)/), y = b.split(/(-?\d+\.?\d*)/); return x.length === y.length && x.every((t, i) => t === y[i] || (i % 2 === 1 && Math.abs(Number(t) - Number(y[i])) < .15)) }
/** The first lines that are not the same. */
const other = (a: string, b: string) => { const x = a.split('\n'), y = b.split('\n'), i = Array.from({ length: Math.max(x.length, y.length) }, (_, k) => same(x[k], y[k])).indexOf(false); return i < 0 ? '' : `\n${x.slice(i, i + 4).join('\n')}\n — now —\n${y.slice(i, i + 4).join('\n')}` }
/** All there is to see, but for what only shows the way or says that something is new. */
const picture = (game: HTMLElement, moves: boolean) => {
  const all = game.cloneNode(true) as HTMLElement; for (const gone of all.querySelectorAll('.g-hand, .g-chop, .roof, .act-eyes, .act-toot, .act-horn, .g-start, .trash-face, .act-monster svg')) gone.remove()
  // What was picked up lies where it was, and its name is gone with it.
  if (all.querySelector('.act-carry[aria-pressed=true]')) all.querySelector('.act-word')?.remove()
  for (const thing of all.querySelectorAll(PICKED)) { thing.removeAttribute('aria-pressed'); thing.removeAttribute('disabled'); (thing as HTMLElement).style.removeProperty('--scale'); (thing as HTMLElement).style.removeProperty('--k'); if (thing.matches('.trash-bin, .act-monster')) thing.removeAttribute('data-open') }
  for (const el of all.querySelectorAll('.g-field *')) { el.classList.remove('act-bumps', 'act-rustles', 'calls'); if (!el.classList.length) el.removeAttribute('class'); (el as HTMLElement).style.removeProperty('--o'); if (!el.getAttribute('style')) el.removeAttribute('style') }
  const lines = [ASKS.includes(all.dataset.game as Id) ? '' : all.querySelector('h1')?.textContent ?? ''], skip = new RegExp(`^(?:tabindex|data-(?:calls|idle|hint|light)${moves ? '|style|transform|d|data-good|disabled' : ''})$`)
  const one = (a: Attr) => a.name === 'style' ? `style=${a.value.split(/; ?/).filter(x => x && !x.startsWith('animation-delay')).sort().join(';')}` : `${a.name}=${a.value}`
  const walk = (el: Element, deep: number) => { lines.push(`${' '.repeat(deep)}${el.tagName.toLowerCase()} ${[...el.attributes].filter(a => !skip.test(a.name)).map(one).sort().join(' ')}${[...el.childNodes].map(c => c.nodeType === 3 ? ` "${c.textContent}"` : '').join('')}`); for (const c of el.children) walk(c, deep + 1) }
  walk(all.querySelector('.g-field')!, 0); return lines.join('\n').replace(/\d+\.\d+/g, n => `${Number(Number(n).toFixed(3))}`)
}
const home = () => click(screen.getByRole('button', { name: 'Back to the games' }))
const again = async (id: Id) => { await screen.findByRole('heading', { name: 'What shall we play?' }); click(screen.getByRole('button', { name: NAMES[id][0] })); return screen.findByRole('region', { name: NAMES[id][0] }) }

/** Leaves after one tap, then after two more, then after four more, and so on until it is finished. Says how often there was something to go on with. */
async function leaves(id: Id, level: number) {
  if (!REAL.includes(id)) quick()
  const s = await open(games({ left: null }, { [id]: level })), { saved } = await import('../src/games/saves'), moves = !!MOVES[id]?.(level), { start } = await import('./games')
  let game = await start(id), went = 0
  for (let n = 1; n < 400; n = Math.ceil(n * 1.6)) {
    let left = id === 'racing' ? n * 40 : n; stop.halt = () => { dispatchEvent(new Event('pointerdown')); return !left-- }
    try { await play(id, game); stop.halt = undefined; break } catch (e) { stop.halt = undefined; if (!(e instanceof Halt)) throw e }
    if (!moves) await pass(REAL.includes(id) ? id === 'racing' ? 800 : 2500 : 9000)
    // Counted already: what comes after that is only for fun.
    if (over()) break
    if (s.sent.some(([w]) => w === id)) { home(); expect((await again(id)).dataset.level).toBe(`${Math.min(60, level + 1)}`); await pass(50); expect(s.saves[id]).toBeUndefined(); return went }
    const before = picture(game, moves), kept = !!saved(id); home(); game = await again(id); await pass(50)
    expect(game.dataset.level).toBe(`${level}`); if (!kept) continue
    // Shown again for a moment, such as a picture to remember.
    went++; if (other(before, picture(game, moves)) && !REAL.includes(id)) await pass(9000)
    expect(other(before, picture(game, moves)), `left after ${n}`).toBe('')
  }
  expect(await screen.findByRole('dialog', {}, { timeout: 5000 })).toBeTruthy(); expect(s.sent.filter(([w]) => w === id)).toEqual([[id, { level }]])
  click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Other games' })); await pass(50); await waitFor(() => expect(s.saves[id]).toBeUndefined())
  return went
}

describe('a game that is left', () => {
  it('each level can be written down and read back', async () => {
    const { ALL } = await import('../src/games/Games')
    for (const id of IDS) for (let level = 1; level <= 60; level++) { const round = ALL[id].make(level, chance(level * 7), { ...ABOUT, at: level }); expect(JSON.parse(JSON.stringify(round)), `${id} ${level}`).toEqual(round); expect(JSON.stringify(round).length, `${id} ${level}`).toBeLessThan(60_000) }
  }, 30_000)
  it.each(IDS.filter(id => id !== 'drawing').map(id => [id, 1] as const))('%s, level %i goes on where it was', async (id, level) => { expect(await leaves(id, level)).toBeGreaterThan(['next', 'shop'].includes(id) ? -1 : 0) /* there one piece is all of it */ }, 60_000)
  it.each([...OTHER, ...MORE].flatMap(([id, levels]) => levels.map(level => [id, level] as const)))('%s, level %i goes on where it was', async (id, level) => { await leaves(id, level) }, 60_000)
})

describe('what is kept of a game', () => {
  /** So many taps in it. */
  const taps = async (id: Id, game: HTMLElement, n: number) => { let left = n; stop.halt = () => !left--; try { await play(id, game) } catch (e) { if (!(e instanceof Halt)) throw e } finally { stop.halt = undefined } }, bits = (s: { saves: Record<string, { state: Record<string, unknown> }> }, id: Id) => s.saves[id]?.state.bits
  const card = (name = 'Getting dressed') => screen.getByRole('button', { name }), opened = async (n: number, more?: object) => { quick(); const s = await open(games({ left: null }, { dressing: 15 }), more), { start } = await import('./games'), game = await start('dressing', !!more); if (n) await taps('dressing', game, n); return { s, game } }
  it('the server hears of it within seconds, and nothing when nobody touched anything', async () => {
    const { s } = await opened(0); await pass(20_000); expect(s.saves).toEqual({}); home(); await again('dressing'); home(); await pass(6000); expect(s.saves).toEqual({}); expect(card().getAttribute('aria-description')).toBeNull(); expect(card().querySelector('.g-left-here')).toBeNull()
    await taps('dressing', await again('dressing'), 4); expect(s.saves).toEqual({}); await pass(6500); expect(s.saves.dressing).toMatchObject({ level: 15 }); expect(Object.keys(bits(s, 'dressing') as object).length).toBeGreaterThan(0)
  })
  it.each([[undefined, 'Getting dressed', 'Goes on where you were'], [{ language: 'nl' }, 'Aankleden', 'Gaat verder waar je was']])('its card says so, %o', async (more, name, says) => {
    const { s } = await opened(4, more); await pass(1000); click(screen.getByRole('button', { name: /^(Back to the games|Terug naar de spelletjes)$/ })); await pass(50); expect(card(name).getAttribute('aria-description')).toBe(says); expect(card(name).querySelector('.g-left-here')).toBeTruthy(); expect(s.saves.dressing).toBeTruthy()
  })
  it('on another device it goes on where it was', async () => {
    const { s, game } = await opened(4); await pass(9000); const was = picture(game, false); home(); await pass(50); const { saves } = s, { cleanup } = await import('@testing-library/preact'); cleanup(); vi.useRealTimers(); quick()
    await open(games({ left: null }, { dressing: 15 }), {}, false, saves); const { hub } = await import('./games'); await hub(); const there = await again('dressing'); await pass(50); expect(other(was, picture(there, false))).toBe('')
  })
  it('a level that is picked begins anew, also the same one; only looking at the levels changes nothing', async () => {
    const { s, game } = await opened(4); await pass(9000); const was = picture(game, false), steps = () => click(screen.getByRole('button', { name: /^All levels/ })), there = () => screen.findByRole('region', { name: 'Getting dressed' })
    steps(); await pass(50); click(screen.getByRole('button', { name: 'Getting dressed' })); let now = await there(); await pass(50); expect(other(was, picture(now, false))).toBe('')
    steps(); await pass(50); click(screen.getByRole('button', { name: 'Level 15' })); now = await there(); await pass(50); expect(other(was, picture(now, false))).not.toBe(''); await pass(6000); expect(s.saves.dressing).toBeUndefined()
  })
  it.each([['of a round that is not there any more', { bits: { on: 7, over: 'x' } }], ['in another language', { language: 'nl' }], ['from another form of UnTube', { v: 99 }], ['without a round', { round: null }]])('what makes no sense is begun anew: %s', async (_, wrong) => {
    const { s } = await opened(4); await pass(9000); home(); await pass(50); const { saves } = s, { cleanup } = await import('@testing-library/preact'); cleanup(); vi.useRealTimers(); quick(); vi.spyOn(console, 'error').mockImplementation(() => {})
    Object.assign(saves.dressing!.state, wrong); await open(games({ left: null }, { dressing: 15 }), {}, false, saves); const { hub } = await import('./games'); await hub(); const game = await again('dressing'); await pass(50); expect(game.dataset.level).toBe('15'); expect(buttons(game, '.dress-hangs').length).toBeGreaterThan(1)
    await play('dressing', game); expect(await screen.findByRole('dialog')).toBeTruthy(); vi.restoreAllMocks()
  })
  it('a level that closed in the meantime does not open again', async () => {
    const { s } = await opened(4); await pass(1000); home(); await pass(50); const { saves } = s, { cleanup } = await import('@testing-library/preact'); cleanup(); vi.useRealTimers(); quick()
    await open(games({ left: null }, { dressing: 3 }), {}, false, saves); const { hub } = await import('./games'); await hub(); expect((await again('dressing')).dataset.level).toBe('3')
  })
})
