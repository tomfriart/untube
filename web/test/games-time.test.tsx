import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { click, games, open, play, start } from './games'

afterEach(() => { vi.useRealTimers() })

describe('levels', () => {
  it('all up to the open one can be played again; what is not open can not', async () => {
    await open(games({}, { hiding: 5 })); await start('hiding'); click(screen.getByRole('button', { name: 'All levels. Level 5' }))
    const stones = within(screen.getByRole('region', { name: 'All levels' })).getAllByRole('listitem').map(li => li.querySelector('button')!)
    expect(stones).toHaveLength(60); expect(stones.filter(b => !b.disabled).map(b => b.getAttribute('aria-label'))).toEqual([1, 2, 3, 4, 5].map(n => `Level ${n}`)); expect(stones[5]!.getAttribute('aria-label')).toBe('Level 6, not open yet')
    click(stones[1]!); expect(screen.getByRole('region', { name: 'Hide and seek' }).dataset.level).toBe('2')
  })
  it('an old level again does not open one', async () => { const s = await open(games({}, { hiding: 5 })), game = await start('hiding'); void game; click(screen.getByRole('button', { name: 'All levels. Level 5' })); click(screen.getByRole('button', { name: 'Level 2' })); await play('hiding', screen.getByRole('region', { name: 'Hide and seek' })); click(within(await screen.findByRole('dialog', {}, { timeout: 5000 })).getByRole('button', { name: 'Go on' })); expect(screen.getByRole('region', { name: 'Hide and seek' }).dataset.level).toBe('3'); expect((s.what.games as ReturnType<typeof games>).open.hiding).toBe(5) })
  it('when a grown-up chooses, the next one does not come', async () => { await open(games({ grow: false })); await play('hiding', await start('hiding')); const end = await screen.findByRole('dialog', {}, { timeout: 5000 }); expect(within(end).queryByRole('button', { name: 'Go on' })).toBeNull(); expect(within(end).getByRole('button', { name: 'Again' })).toBeTruthy(); click(within(end).getByRole('button', { name: 'Other games' })); await screen.findByRole('heading', { name: 'What shall we play?' }) })
  it('after the last one there is no next', async () => { await open(games({}, { counting: 61 })); expect((await start('counting')).dataset.level).toBe('60') })
  it('without a connection the next level opens all the same, and it is told later', async () => {
    const s = await open(); const game = await start('hiding'); s.off.value = true
    await play('hiding', game); click(within(await screen.findByRole('dialog', {}, { timeout: 5000 })).getByRole('button', { name: 'Go on' }))
    expect(screen.getByRole('region', { name: 'Hide and seek' }).dataset.level).toBe('2')
    s.off.value = false; await play('hiding', screen.getByRole('region', { name: 'Hide and seek' })); await screen.findByRole('dialog', {}, { timeout: 5000 })
    await waitFor(() => expect(s.sent.filter(([w]) => w === 'hiding').map(([, b]) => (b as { level: number }).level)).toEqual([1, 1, 2]))
  }, 60_000) // two whole levels
})

describe('time', () => {
  const pass = (s: number) => act(async () => { await vi.advanceTimersByTimeAsync(s * 1000) })
  it('counts while a game is played, not on the playground, and stops when nothing is touched', async () => {
    const s = await open(); await start('hiding'); vi.useFakeTimers(); fireEvent.pointerDown(document.body)
    // The clock of the game began before; what counts is what comes to the server.
    click(screen.getByRole('button', { name: 'Back to the games' })); await pass(1); s.sent.length = 0
    click(screen.getByRole('button', { name: /^Hide and seek/ })); await pass(31); expect(s.sent.filter(([w]) => w === 'playing').map(([, b]) => b)).toEqual([{ seconds: 15, game: 'hiding' }, { seconds: 15, game: 'hiding' }])
    await pass(120); expect(s.sent.filter(([w]) => w === 'playing').length).toBeLessThanOrEqual(4)
    click(screen.getByRole('button', { name: 'Back to the games' })); await pass(1); const n = s.sent.length; await pass(60); expect(s.sent.length).toBe(n)
  })
  it('when it is up a level may be finished; then only the way home is left', async () => {
    await open(games({ left: 20 })); await start('hiding'); vi.useFakeTimers(); click(screen.getByRole('button', { name: 'Back to the games' })); click(screen.getByRole('button', { name: /^Hide and seek/ }))
    fireEvent.pointerDown(document.body); await pass(25); const game = screen.getByRole('region', { name: 'Hide and seek' })
    await play('hiding', game); const end = screen.getByRole('dialog'); expect(end.textContent).toContain('That was all for today'); expect(within(end).queryByRole('button', { name: 'Go on' })).toBeNull()
    click(within(end).getByRole('button', { name: 'Back to the videos' })); await pass(1); expect(screen.queryByRole('heading', { name: 'What shall we play?' })).toBeNull()
  })
  it('without that it ends at once', async () => { await open(games({ left: 20, finish: false })); await start('hiding'); vi.useFakeTimers(); click(screen.getByRole('button', { name: 'Back to the games' })); click(screen.getByRole('button', { name: /^Hide and seek/ })); fireEvent.pointerDown(document.body); await pass(25); expect(screen.queryByRole('region', { name: 'Hide and seek' })).toBeNull(); expect(screen.queryByRole('heading', { name: 'What shall we play?' })).toBeNull() })
})
