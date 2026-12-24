import { screen, waitFor, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { nth, ofChild } from '../src/kids/looks'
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
