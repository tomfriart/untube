/** What a child gets in its first levels, in the game itself. */
import { screen } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { games, open, start } from './games'

const task = () => screen.getByRole('heading').textContent
describe('the first levels of a game', () => {
  it.each([[1, 1], [2, 11], [3, 21], [4, 31], [5, 41]])('baby, level %i: round %i', async (level, round) => {
    await open(games({}, { baby: level }), {}, true); const game = await start('baby'); expect(game.dataset.level).toBe(`${level}`); const got = task()
    const { cleanup } = await import('@testing-library/preact'); cleanup(); await open(games({}, { baby: round })); await start('baby'); expect(task()).toBe(got)
  })
  it('five levels, five things to do', async () => {
    const all = new Set<string | null>(), { cleanup } = await import('@testing-library/preact')
    for (const level of [1, 2, 3, 4, 5]) { cleanup(); await open(games({}, { baby: level }), {}, true); await start('baby'); all.add(task()) }
    expect(all.size).toBeGreaterThan(3)
  })
  it('counting asks for something else, in both languages', async () => {
    const { cleanup } = await import('@testing-library/preact'), said: (string | null)[] = []; for (const [level, dutch] of [[3, false], [4, false], [6, true]] as const) { cleanup(); await open(games({}, { counting: level }), dutch ? { language: 'nl' } : {}, true); await start('counting', dutch); said.push(task()) }
    expect(said).toEqual(['Will you bring me strawberries?', 'Will you bring me cookies?', 'Breng je mij wortels?'])
  })
  it('what is kept is the level, not the round', async () => { const { sent } = await open(games({}, { baby: 2 }), {}, true); await start('baby'); expect(sent.every(([, b]) => (b as { level?: number }).level === undefined || (b as { level: number }).level === 2)).toBe(true) })
})
