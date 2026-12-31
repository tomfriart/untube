import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HATS, MOUTHS, nth, ofChild, TOYS, wearsOf } from '../src/kids/looks'
import { WORDS } from '../src/kids/words'
import { FINN, hill, openKids } from './kids'
import { refuse } from './library'

const button = (name: string | RegExp) => screen.findByRole('button', { name })
const press = async (...names: (string | RegExp)[]) => { for (const n of names) await userEvent.click(await button(n)) }
const pick = async (name: string | RegExp) => { await userEvent.click(await screen.findByRole('radio', { name })) }
beforeEach(() => { sessionStorage.clear() })

describe('the looks', () => {
  const kids = Array.from({ length: 16 }, (_, id) => ({ id, shape: '', tint: (id * 3 + 2) % 8 }))
  it('a child that picked nothing keeps the look it had', () => { expect(ofChild({ id: 4, shape: '', tint: 6 })).toMatchObject({ shape: 'sun', colour: '#ff8ccb' }); expect(ofChild({ id: 5, shape: '', tint: 1 })).toMatchObject({ shape: 'c6', colour: '#ff9d42' }) })
  it('another colour changes no shape, and another shape no colour', () => { expect(ofChild({ id: 4, shape: '', tint: 5 })).toMatchObject({ shape: 'sun', colour: '#5b9dff' }); expect(ofChild({ id: 4, shape: 'sq', tint: 6 })).toMatchObject({ shape: 'sq', colour: '#ff8ccb' }) })
  it('no channel looks like the child, and only one changes when it picks another colour', () => {
    for (const who of kids) for (let tint = 0; tint < 8; tint++) {
      const now = { ...who, tint }, channels = [0, 1, 2, 3, 4, 5, 6].map(n => nth(n, now).colour), before = [0, 1, 2, 3, 4, 5, 6].map(n => nth(n, who).colour)
      expect(channels).not.toContain(ofChild(now).colour); expect(new Set(channels).size).toBe(7); expect(channels.filter((c, i) => c !== before[i])).toHaveLength(tint === who.tint ? 0 : 1)
    }
  })
})

describe('making the own figure', () => {
  const mine = () => { const f = document.querySelector<HTMLElement>('.big-me .fig')!; return [f.style.getPropertyValue('--c'), f.querySelector<HTMLElement>('.skin')!.style.clipPath] }
  const open = async (answers = {}) => { const s = await openKids(hill(), { answers: { 'PUT /api/kids/me': () => ({ ok: true, sign: 'two' }), ...answers } }); await press('Finn'); await screen.findByRole('heading', { name: 'Finn' }); return s }

  it('shows it at once, and "That’s me!" keeps it', async () => {
    const s = await open(); expect(mine()).toEqual(['#ff8ccb', 'var(--x-sun)']); expect(within(screen.getByRole('radiogroup', { name: 'Shape' })).getAllByRole('radio')).toHaveLength(8); expect(within(screen.getByRole('radiogroup', { name: 'Colour' })).getAllByRole('radio')).toHaveLength(8)
    expect(screen.getByRole('radio', { name: 'Sun' })).toBeChecked(); expect(screen.getByRole('radio', { name: 'Pink' })).toBeChecked(); await pick('Clover'); await pick('Blue'); expect(mine()).toEqual(['#5b9dff', 'var(--x-clover)']); expect(s.sent('PUT', '/api/kids/me')).toEqual([])
    await press('That’s me!'); await button('Watch The night train'); expect(s.sent('PUT', '/api/kids/me').map(c => c.body)).toEqual([{ shape: 'clover', tint: 5 }])
    expect(document.querySelector<HTMLElement>('.myself .fig')!.style.getPropertyValue('--c')).toBe('#5b9dff'); expect(JSON.parse(localStorage.getItem('untube_me')!)).toMatchObject({ shape: 'clover', tint: 5, name: 'Finn' })
  })
  it('going home without it does not', async () => { const s = await open(); await pick('Blue'); await press('Back to all videos'); await button('Watch The night train'); expect(s.sent('PUT', '/api/kids/me')).toEqual([]); expect(document.querySelector<HTMLElement>('.myself .fig')!.style.getPropertyValue('--c')).toBe('#ff8ccb') })
  it('nothing changed: "That’s me!" only goes back', async () => { const s = await open(); await press('That’s me!'); await button('Watch The night train'); expect(s.sent('PUT', '/api/kids/me')).toEqual([]) })
  it('it could not be kept: says so and stays', async () => { await open({ 'PUT /api/kids/me': () => refuse(502, {}) }); await pick('Blue'); await press('That’s me!'); expect(await screen.findByRole('alert')).toHaveTextContent('That did not work. Try again.'); await waitFor(async () => expect(await button('That’s me!')).toBeEnabled()) })
  it('in Dutch', async () => { await openKids(hill({ language: 'nl' })); await press('Finn'); await pick('Zon'); await pick('Roze'); await button('Dat ben ik!'); expect([Object.keys(WORDS.nl.shapes), WORDS.nl.colours.length]).toEqual([Object.keys(WORDS.en.shapes), 8]) })
  it('the child of these tests is pink', () => { expect(ofChild(FINN).colour).toBe('#ff8ccb') })
})

describe('hat, mouth and toy', () => {
  const open = async (more = {}) => { const s = await openKids(hill(), { answers: { 'PUT /api/kids/me': () => ({ ok: true, sign: 'two' }), ...more } }); await press('Finn'); await screen.findByRole('heading', { name: 'Finn' }); return s }
  const tab = async (name: string) => { await userEvent.click(await screen.findByRole('tab', { name })) }, on = (part: string, at = '.big-me') => document.querySelector(`${at} .fig [data-${part}]`)?.getAttribute(`data-${part}`) ?? ''
  it('what the server says is read with care', () => {
    expect(wearsOf('crown/grin/ball')).toEqual({ hat: 'crown', mouth: 'grin', toy: 'ball' }); expect(wearsOf('/tongue/')).toEqual({ hat: '', mouth: 'tongue', toy: '' }); for (const no of [undefined, '', 'x/y/z', 'crown']) expect(Object.values(wearsOf(no)).filter(v => v && v !== 'crown'), `${no}`).toEqual([])
    expect(ofChild({ id: 4, shape: '', tint: 6, wears: 'cap//car' })).toMatchObject({ shape: 'sun', hat: 'cap', mouth: '', toy: 'car' })
  })
  it('the server knows the same ones', async () => {
    const { readFileSync } = await import('node:fs'), py = readFileSync('../backend/people.py', 'utf8'), of = (n: string) => [...py.match(new RegExp(`^${n} = \\((.*)\\)`, 'm'))![1]!.matchAll(/'([a-z]*)'/g)].map(m => m[1]); expect([of('HATS'), of('MOUTHS'), of('TOYS')]).toEqual([HATS, MOUTHS, TOYS])
  })
  it('each has a page of its own with eight to choose from, and is worn at once', async () => {
    const s = await open(); expect(screen.getAllByRole('tab').map(t => t.getAttribute('aria-label'))).toEqual(['Shape and colour', 'Hat', 'Mouth', 'Toy']); expect(screen.getByRole('tab', { name: 'Shape and colour' })).toHaveAttribute('aria-selected', 'true')
    for (const [name, one, part, id] of [['Hat', 'Crown', 'hat', 'crown'], ['Mouth', 'Tongue out', 'mouth', 'tongue'], ['Toy', 'Balloon', 'toy', 'balloon']] as const) { await tab(name); expect(screen.queryByRole('radiogroup', { name: 'Shape' })).toBeNull(); expect(within(screen.getByRole('radiogroup', { name })).getAllByRole('radio')).toHaveLength(8); expect(on(part)).toBe(''); await pick(one); expect(on(part)).toBe(id); expect(screen.getByRole('radio', { name: one })).toBeChecked() }
    expect(s.sent('PUT', '/api/kids/me')).toEqual([]); await press('That’s me!'); await button('Watch The night train'); expect(s.sent('PUT', '/api/kids/me').map(c => c.body)).toEqual([{ shape: FINN.shape, tint: 6, wears: 'crown/tongue/balloon' }]); expect([on('hat', '.myself'), on('mouth', '.myself'), on('toy', '.myself')]).toEqual(['crown', 'tongue', 'balloon'])
  })
  it('is what the server says it is, also on a device that did not know it, and when it was changed on another one', async () => {
    const { pin: _, asks: _a, password_at: _p, shared: _s, others: _o, children: _c, ...card } = FINN, at = (part: string) => on(part, '.myself'), kept = () => JSON.parse(localStorage.getItem('untube_me')!)
    const s = await openKids(hill({ who: { ...card, tint: 5, wears: 'crown/tongue/wand' } })); await button('Watch The night train'); await waitFor(() => expect([at('hat'), at('mouth'), at('toy')]).toEqual(['crown', 'tongue', 'wand']))
    expect(kept()).toMatchObject({ id: 4, name: 'Finn', tint: 5, wears: 'crown/tongue/wand', password_at: '' }); s.now.hill = hill({ sign: 'two', who: card })
    const { load } = await import('../src/kids/state'); await act(() => load()); await waitFor(() => expect([at('hat'), at('mouth'), at('toy')]).toEqual(['', '', ''])); expect(kept()).not.toHaveProperty('wears')
  })
  it('and can be taken off again', async () => { const s = await open(); await tab('Hat'); await pick('Cap'); await pick('No hat'); expect(on('hat')).toBe(''); await press('That’s me!'); await button('Watch The night train'); expect(s.sent('PUT', '/api/kids/me')).toEqual([]) })
  it('in Dutch everything has a name of its own', () => { for (const k of ['hats', 'mouths', 'toys'] as const) { expect(Object.keys(WORDS.nl[k])).toEqual(Object.keys(WORDS.en[k])); expect(new Set(Object.values(WORDS.nl[k])).size).toBe(8) } expect(Object.keys(WORDS.en.hats)).toEqual([...HATS]); expect(Object.keys(WORDS.en.mouths)).toEqual([...MOUTHS]); expect(Object.keys(WORDS.en.toys)).toEqual([...TOYS]) })
  it('asleep it has no mouth of its own', async () => { const { render } = await import('@testing-library/preact'), { Figure } = await import('../src/kids/Figure'), look = ofChild({ id: 4, shape: '', tint: 6, wears: 'crown/grin/ball' }); const { container, rerender } = render(<Figure look={look} mood="asleep" />); expect(container.querySelector('[data-mouth]')).toBeNull(); expect(container.querySelector('[data-hat]')).not.toBeNull(); rerender(<Figure look={look} />); expect(container.querySelector('[data-mouth]')).not.toBeNull() })
})

describe('tapping it', () => {
  const buddy = () => screen.getByRole('button', { name: 'Play with Finn' }), does = () => buddy().dataset.trick ?? '', tap = async () => { fireEvent.click(buddy()); await act(async () => {}) }
  const start = async () => { await openKids(hill()); await press('Finn'); await screen.findByRole('heading', { name: 'Finn' }); vi.useFakeTimers({ shouldAdvanceTime: false }) }, later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  it('it jumps, dances, laughs, spins or waves: something else each time, and then it is quiet again', async () => {
    await start(); try { const seen: string[] = []; for (let i = 0; i < 40; i++) { await tap(); expect(does()).not.toBe(seen.at(-1)); seen.push(does()); await later(3000); expect(does()).toBe('') } expect([...new Set(seen)].sort()).toEqual(['dances', 'jumps', 'laughs', 'spins', 'waves']) } finally { vi.useRealTimers() }
  })
  it('held, or tapped twice quickly, it is tickled', async () => {
    await start(); try { const at = { pointerId: 1, button: 0 }; fireEvent.pointerDown(buddy(), at); await later(600); expect(does()).toBe('tickled'); fireEvent.pointerUp(buddy(), at); fireEvent.click(buddy()); await later(10); expect(does()).toBe('tickled'); await later(3000); expect(does()).toBe(''); await tap(); await later(150); await tap(); expect(does()).toBe('tickled') } finally { vi.useRealTimers() }
  })
  it('a finger that slides away changes nothing', async () => { await start(); try { fireEvent.pointerDown(buddy(), { pointerId: 1, button: 0 }); await later(100); fireEvent.pointerCancel(buddy(), { pointerId: 1 }); await later(2000); expect(does()).toBe('') } finally { vi.useRealTimers() } })
})
