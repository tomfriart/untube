import { screen } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { click, games, hub, IDS, NAMES, open } from './games'
import { time } from './kids'

describe('the way there', () => {
  it('Games stands beside the child, the star and the hand across from it', async () => {
    await open(games()); const said = (at: string) => [...document.querySelectorAll(`${at} button`)].map(b => b.getAttribute('aria-label')); await screen.findByRole('button', { name: 'Games' }); expect([said('.signs.mine'), said('.signs:not(.mine)')]).toEqual([['Games'], ['My favourites', expect.any(String)]])
    expect(document.querySelector('.myself')!.nextElementSibling).toBe(document.querySelector('.signs.mine'))
  })
  it('a child without games does not see them', async () => { await open(null); await screen.findByRole('button', { name: 'My favourites' }); expect(screen.queryByRole('button', { name: 'Games' })).toBeNull() })
  it('nor when the time for them is up, or every game is off', async () => { await open(games({ left: 0 })); await screen.findByRole('button', { name: 'My favourites' }); expect(screen.queryByRole('button', { name: 'Games' })).toBeNull(); document.body.innerHTML = ''; await open(games({ open: {} })); await screen.findByRole('button', { name: 'My favourites' }); expect(screen.queryByRole('button', { name: 'Games' })).toBeNull() })
  it('the hill leads to all of them, with the time that is left', async () => {
    await open(games({}, { train: 12 })); await hub()
    expect([...screen.getByRole('group', { name: 'What shall we play?' }).children].map(b => b.textContent)).toEqual(IDS.map(id => NAMES[id][0]))
    expect(screen.getByRole('status').textContent).toBe('30 minutes')
    click(screen.getByRole('button', { name: 'Back to the videos' })); await screen.findByRole('button', { name: 'My favourites' })
  })
  it('in Dutch every word is Dutch', async () => {
    await open(games(), { language: 'nl' }); await hub(true)
    expect([...screen.getByRole('group', { name: 'Wat gaan we spelen?' }).children].map(b => b.textContent)).toEqual(IDS.map(id => NAMES[id][1]))
    expect(screen.getByRole('button', { name: 'Terug naar de filmpjes' })).toBeTruthy(); expect(screen.getByRole('button', { name: 'Mijn tekeningen' })).toBeTruthy()
  })
  it('a game that is off is not there, and without drawing there is no room', async () => { const g = games(); delete (g.open as Record<string, number>).drawing; await open(g); await hub(); expect(screen.queryByRole('button', { name: /^Drawing/ })).toBeNull(); expect(screen.queryByRole('button', { name: 'My drawings' })).toBeNull(); expect(screen.getByRole('button', { name: /^Puzzle/ })).toBeTruthy() })
  it('without an end there is no clock', async () => { await open(games({ left: null })); await hub(); expect(screen.queryByRole('status')).toBeNull() })
  it('the older look has them in its bar', async () => { await open(games(), { look: 'older' }); await hub(); expect(screen.getByRole('button', { name: /^Music/ })).toBeTruthy() })
  it('when the videos are over one can still play, if the games have their own time', async () => { await open(games({ left: 600 }), { time: time(0) }); click(await screen.findByRole('button', { name: 'You can still play a game' })); await screen.findByRole('heading', { name: 'What shall we play?' }, { timeout: 5000 }) })
  it('and not when they share it', async () => { await open(games({ left: 0 }), { time: time(0) }); await screen.findByRole('heading', { name: 'All done for today' }); expect(screen.queryByRole('button', { name: 'You can still play a game' })).toBeNull() })
})

it('the drawings hang in a room, and one can be seen large', async () => { await open(); await hub(); click(screen.getByRole('button', { name: 'My drawings' })); click(await screen.findByRole('button', { name: 'Drawing 1' })); click(screen.getByRole('button', { name: 'Back' })); expect(screen.queryByRole('button', { name: 'Back' })).toBeNull(); click(screen.getByRole('button', { name: 'Back to the games' })); await screen.findByRole('heading', { name: 'What shall we play?' }) })

it('says the same things in both languages, and nothing was left in the other one', async () => {
  const { WORDS: { en, nl } } = await import('../src/games/words'), same = new Set(['Baby', 'Venus', 'Mars', 'Jupiter', 'Uranus', 'Tyrannosaurus rex', 'Triceratops', 'Stegosaurus', 'Brachiosaurus', 'Ankylosaurus', 'Velociraptor', 'Spinosaurus', 'Iguanodon', 'Diplodocus', 'Carnotaurus', 'Styracosaurus', 'Pachycephalosaurus', 'Therizinosaurus', 'Dilophosaurus', 'Compsognathus', 'Pan', 'Bus', 'Lamp', 'Tent', 'Zebra', 'Cactus', 'Ring', 'plus', 'Broccoli', 'Kiwi', 'Start', 'Sticker', 'Monster 3', 'Bravo!']) // the same word in both
  const look = (a: unknown, b: unknown, path: string) => {
    expect(typeof b, path).toBe(typeof a)
    if (typeof a === 'string') { if (!same.has(a)) expect(b, path).not.toBe(a) }
    else if (typeof a === 'function') { const n = a.length, args = path.endsWith('.isFor') ? ['n', 'nose'] : [3, 5].slice(0, n), [x, y] = [a(...args), (b as typeof a)(...args)]; expect(y, path).toMatch(/\S/); if (/[a-z]/.test(x) && !same.has(x)) expect(y, path).not.toBe(x) }
    else { expect(Object.keys(b as object), path).toEqual(Object.keys(a as object)); for (const k of Object.keys(a as object)) look((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`) }
  }
  look(en, nl, 'words')
})
