import { fireEvent, screen, waitFor, within } from '@testing-library/preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buttons, click, games, IDS, NAMES, open, pass, play, quick, start, until, type Id } from './games'

afterEach(() => { vi.useRealTimers() })
/** Of the games that go on in another way every ten levels: one of each. */
const OTHER: [Id, number[]][] = [['hiding', [12, 25, 33, 47, 58]], ['counting', [5, 14, 24, 31, 40, 52]], ['pairs', [12, 21, 32, 43, 52]], ['sums', [15, 25, 30, 45, 60]], ['dressing', [15, 25, 35, 45, 60]], ['differences', [15, 25, 35, 45, 60]], ['trash', [15, 25, 35, 45, 60]], ['dinos', [2, 6, 8, 19, 20, 33, 42, 45, 54, 55, 56]], ['planets', [15, 25, 35, 43, 48, 60]], ['baby', [6, 15, 28, 38, 43, 48, 60]], ['caring', [6, 15, 28, 38, 48, 60]], ['hairdresser', [6, 18, 25, 35, 45, 60]], ['dentist', [6, 15, 25, 35, 45, 60]], ['shop', [6, 15, 23, 28, 35, 45, 60]], ['train', [15, 30, 60]], ['shapes', [22, 43]], ['next', [16, 34, 60]], ['first', [12, 31, 36, 43, 55, 60]], ['puzzle', [2, 3, 5, 7, 41]], ['tracing', [12, 22, 45]], ['music', [12, 33, 60]]]

describe('each game', () => {
  it.each(IDS.filter(id => id !== 'drawing'))('%s: the first level can be won by tapping, is told, and opens the next', async id => {
    if (!['racing', 'washing', 'cooking'].includes(id)) quick()
    const s = await open(), game = await start(id)
    expect(game.dataset.level).toBe('1')
    await waitFor(() => expect(game.querySelector('.g-hand'), 'the hand shows what to do').toBeTruthy(), { timeout: 4000 })
    await play(id, game)
    const end = await screen.findByRole('dialog', {}, { timeout: 5000 })
    expect(s.sent.filter(([w]) => w === id)).toEqual([[id, { level: 1 }]])
    click(within(end).getByRole('button', { name: 'Go on' }))
    expect(screen.queryByRole('dialog')).toBeNull(); expect(screen.getByRole('region', { name: NAMES[id][0] }).dataset.level).toBe('2')
  }, 20_000)
  it.each(OTHER.flatMap(([id, levels]) => levels.map(level => [id, level] as const)))('%s, level %i can be played to the end by tapping', async (id, level) => {
    quick()
    const s = await open(games({}, { [id]: level })), game = await start(id)
    expect(game.dataset.level).toBe(`${level}`); await play(id, game)
    expect(await screen.findByRole('dialog', {}, { timeout: 5000 })).toBeTruthy(); expect(s.sent.filter(([w]) => w === id)).toEqual([[id, { level }]])
  }, 20_000)
  it.each(IDS)('%s: every tenth level is drawn, in both languages, and says something for each button', async id => {
    for (const dutch of [false, true]) for (const level of id === 'writing' || id === 'name' ? [10, 20, 30, 40, 50, 60] : [15, 30, 45, 60]) {
      document.body.innerHTML = ''
      await open(games({}, { [id]: level }), dutch ? { language: 'nl' } : {}); const game = await start(id, dutch)
      expect(game.dataset.level).toBe(`${level}`)
      expect(buttons(game, 'button').length).toBeGreaterThan(2)
      for (const b of buttons(game, 'button, [role=button], [role=radio]')) expect(b.getAttribute('aria-label') ?? '', b.outerHTML.slice(0, 80)).toMatch(/\S/)
      expect(game.textContent + buttons(game, '[aria-label]').map(b => b.getAttribute('aria-label')).join()).not.toMatch(/undefined|NaN|\[object/)
      expect(game.innerHTML).not.toMatch(/NaN|undefined|Infinity/)
    }
  }, 60_000)
  it('drawing: a tap on a part gives it the colour, and what is drawn can be hung up', async () => {
    const s = await open(), game = await start('drawing'), part = within(game).getByRole('button', { name: 'Part 1' }), hang = within(game).getByRole('button', { name: 'Ready: hang it up' }) as HTMLButtonElement
    expect(hang.disabled).toBe(true)
    click(within(game).getByRole('radio', { name: 'Blue' })); fireEvent.keyDown(part, { key: 'Enter' })
    expect(within(game).getByRole('button', { name: 'Part 1, blue' })).toBeTruthy(); expect(game.querySelector('.g-sheet path')!.getAttribute('fill')).toBe('#5b9dff'); expect(hang.disabled).toBe(false)
    click(hang); expect((await within(game).findByRole('alert')).textContent).toMatch(/could not be kept/) // no canvas in this test
    click(hang); expect((await screen.findByRole('dialog', { name: 'Well done!' })).textContent).toMatch(/could not be kept/); expect(s.sent.filter(([w]) => w === 'drawing')).toEqual([['drawing', { level: 1 }]]) // the second time the level counts all the same
    click(within(game).getByRole('button', { name: 'Start again' })); expect(game.querySelector('.g-sheet path')!.getAttribute('fill')).toBe('#ffffff')
  })
  it('drawing with dots: the wrong colour does not stay', async () => {
    await open(games({}, { drawing: 8 })); const game = await start('drawing'), part = within(game).getByRole('button', { name: /^Part 1, / }), colour = part.getAttribute('aria-label')!.split(', ')[1]!, all = within(game).getAllByRole('radio'), right = all.find(r => r.getAttribute('aria-label')!.toLowerCase() === colour)!
    click(all.find(r => r !== right)!); fireEvent.keyDown(part, { key: 'Enter' }); expect(game.querySelector('.g-sheet path')!.getAttribute('fill')).toBe('#ffffff')
    click(right); fireEvent.keyDown(part, { key: 'Enter' }); expect(game.querySelector('.g-sheet path')!.getAttribute('fill')).not.toBe('#ffffff')
  })
  it('drawing: a coloured level counts, also when it could not be kept', async () => {
    const s = await open(games({}, { drawing: 8 })), game = await start('drawing')
    for (const paint of within(game).getAllByRole('radio')) { click(paint); for (const part of buttons(game, '.g-part')) fireEvent.keyDown(part, { key: 'Enter' }) }
    expect((await screen.findByRole('dialog', { name: 'Well done!' })).textContent).toMatch(/could not be kept/); expect(s.sent.filter(([w]) => w === 'drawing')).toEqual([['drawing', { level: 8 }]])
  })
  it('a thing that is dragged goes where it is let go, and back when that is wrong', async () => {
    await open(); const game = await start('puzzle'), [a] = buttons(game, '.g-carry'), at = (b: HTMLElement) => ({ x: parseFloat(b.style.left) + parseFloat(b.style.width) / 2, y: parseFloat(b.style.top) + parseFloat(b.style.height) / 2 }), goals = buttons(game, '.g-goal'), from = at(a!)
    const drag = (to: { x: number; y: number }) => { fireEvent.pointerDown(a!, { pointerId: 1, clientX: from.x, clientY: from.y, button: 0 }); fireEvent.pointerMove(a!, { pointerId: 1, clientX: to.x, clientY: to.y }); fireEvent.pointerUp(a!, { pointerId: 1, clientX: to.x, clientY: to.y }) }
    const far = { x: goals[1]!.offsetLeft, y: 0 }; void far
    drag({ x: at(goals[1]!).x + 200, y: at(goals[1]!).y }); expect(a!.dataset.placed).toBeUndefined()
    drag(at(goals[0]!)); expect(a!.dataset.placed).toBe('')
  })
})

describe('the caterpillar', () => {
  it('shows its pattern once more after a wrong piece, and only becomes a butterfly when it is whole', async () => {
    quick()
    await open(games({}, { next: 1 })); const game = await start('next'), shown = () => game.querySelectorAll('.act-worm [data-shows]').length
    await pass(4000); expect(shown()).toBe(0)
    const gap = game.querySelector('.g-gap')!, balls = buttons(game, '.act-carry.ball')
    for (const b of balls) { if (!game.querySelector('.g-gap')) break; click(b); if (game.querySelector('.g-gap')) { await pass(900); expect(shown()).toBe(1); await pass(4000) } }
    expect(gap.isConnected).toBe(false); expect(game.querySelector('.act-cocoon')).toBeNull(); expect(screen.queryByRole('dialog')).toBeNull()
    await until(() => { const c = game.querySelector('.act-cocoon'); if (c) click(c) }); expect(game.querySelector('.act-butterfly')).toBeTruthy()
  }, 20_000)
})

describe('the puzzle', () => {
  it('has pieces with knobs; when it is whole it fills the screen and comes to life by itself: one may tap along, but nothing waits for it', async () => {
    quick()
    const s = await open(games({}, { puzzle: 1 })), game = await start('puzzle'); expect(game.querySelectorAll('clipPath path').length).toBe(4); for (const p of game.querySelectorAll('clipPath path')) expect(p.getAttribute('d')).toMatch(/C/)
    for (const p of buttons(game, '.g-carry')) for (const g of buttons(game, '.g-goal')) if (p.dataset.placed === undefined) { if (p.getAttribute('aria-pressed') !== 'true') click(p); click(g) }
    await waitFor(() => expect(s.sent.filter(([w]) => w === 'puzzle')).toEqual([['puzzle', { level: 1 }]])); expect(screen.queryByRole('dialog')).toBeNull()
    await pass(1500); const parts = buttons(game, '.act-touch'); expect(parts.length).toBeGreaterThan(4); expect(new Set(parts.map(p => p.getAttribute('aria-label'))).size).toBe(parts.length)
    const last = parts.at(-1)!, live = () => game.querySelectorAll('.act-live[data-go]').length, was = live(); expect(was).toBeLessThan(parts.length); click(last); expect(live()).toBe(was + 1); await waitFor(() => screen.getByRole('dialog'), { timeout: 9000 })
  }, 20_000)
  it('with the picture of a video the pieces hop by themselves, one after another, and then it is done without a tap', async () => {
    quick(); await open(games({}, { puzzle: 2 })); const game = await start('puzzle'); expect(game.querySelectorAll('image').length).toBeGreaterThan(0)
    for (const p of buttons(game, '.g-carry')) for (const g of buttons(game, '.g-goal')) if (p.dataset.placed === undefined) { if (p.getAttribute('aria-pressed') !== 'true') click(p); click(g) }
    await pass(1500); const parts = buttons(game, '.act-touch'); expect(parts.length).toBe(4); expect(screen.queryByRole('dialog')).toBeNull(); expect(screen.getByRole('heading').textContent).toBe('It is whole!'); await waitFor(() => expect(game.querySelectorAll('.act-hop[data-go]').length).toBe(4), { timeout: 5000 }); await waitFor(() => screen.getByRole('dialog'), { timeout: 9000 })
  }, 20_000)
  it('a piece that lies upside down is turned by a tap, and only fits after that', async () => {
    quick(); await open(games({}, { puzzle: 41 })); const game = await start('puzzle'), first = buttons(game, '.g-carry').find(p => p.dataset.turned !== undefined)!
    click(first); expect(first.dataset.turned).toBeUndefined(); expect(first.getAttribute('aria-pressed')).toBe('false'); click(first); expect(first.getAttribute('aria-pressed')).toBe('true')
  }, 20_000)
})
