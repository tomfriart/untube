import { fireEvent, screen, waitFor, within } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { buttons, click, games, IDS, NAMES, open, play, start } from './games'

describe('each game', () => {
  it.each(IDS.filter(id => id !== 'drawing'))('%s: the first level can be won by tapping, is told, and opens the next', async id => {
    const s = await open(), game = await start(id)
    expect(game.dataset.level).toBe('1')
    await waitFor(() => expect(game.querySelector('.g-hand'), 'the hand shows what to do').toBeTruthy(), { timeout: 4000 })
    await play(id, game)
    const end = await screen.findByRole('dialog', {}, { timeout: 5000 })
    expect(s.sent.filter(([w]) => w === id)).toEqual([[id, { level: 1 }]])
    click(within(end).getByRole('button', { name: 'Go on' }))
    expect(screen.queryByRole('dialog')).toBeNull(); expect(screen.getByRole('region', { name: NAMES[id][0] }).dataset.level).toBe('2')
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
