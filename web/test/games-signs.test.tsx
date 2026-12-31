/** What a game tells about letters and numbers: only the first time counts, and not what the hand showed. */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/preact'
import { describe, expect, it } from 'vitest'
import { stateOf } from '../src/pages/child/how'
import { buttons, click, games, open, play, start, type Id } from './games'

type Told = [string, 'know' | 'write', boolean]
const pause = (ms: number) => act(() => new Promise(go => setTimeout(go, ms)))
const at = async (id: Id, level: number, more: object = {}) => { const s = await open(games({}, { [id]: level }), more); return { s, game: await start(id), told: () => s.sent.filter(([w]) => w === 'signs').flatMap(([, b]) => (b as { signs: Told[] }).signs) } }
const leave = () => click(screen.getByRole('button', { name: 'Back to the games' }))
const cards = (game: Element) => buttons(game, '.g-word-card'), wanted = (game: Element) => game.querySelector('.g-letter')!.getAttribute('aria-label')!.at(-1)!.toLowerCase(), begins = (b: Element, l: string) => b.getAttribute('aria-label')![0]!.toLowerCase() === l

describe('a letter', () => {
  it('found at once, or only after another one', async () => {
    const { game, told } = await at('first', 12), one = wanted(game); click(cards(game).find(b => begins(b, one))!); await waitFor(() => expect(wanted(game)).not.toBe(one), { timeout: 5000 })
    const two = wanted(game), wrong = cards(game).filter(b => !begins(b, two)); click(wrong[0]!); click(wrong[1]!); click(cards(game).find(b => begins(b, two))!); leave(); await waitFor(() => expect(told()).toEqual([[one, 'know', true], [two, 'know', false]]))
  }, 10_000)
  it('that the hand pointed at says nothing', async () => { const { s, game, told } = await at('first', 1), one = wanted(game); await waitFor(() => expect(game.querySelector('.g-hand')).toBeTruthy()); click(cards(game).find(b => begins(b, one))!); leave(); await pause(60); expect(told()).toEqual([]); expect(s.sent.filter(([w]) => w === 'signs')).toEqual([]) })
  it('that is missing in a word', async () => {
    const { game, told } = await at('first', 46), word = () => game.querySelector('.g-riddle')!.getAttribute('aria-label')!; expect(word()).toContain('?'); const n = buttons(game, '.g-choice').length; let tries = 0
    for (; tries < n && word().includes('?'); tries++) click(buttons(game, '.g-choice')[tries]!); const right = buttons(game, '.g-choice')[tries - 1]!.getAttribute('aria-label')!.at(-1)!.toLowerCase(); leave(); await waitFor(() => expect(told()).toEqual([[right, 'know', tries === 1]]))
  })
  it('fed to its monster, or to another one', async () => {
    const { game, told } = await at('first', 43), monsters = () => buttons(game, '.act-monster'), of = (m: Element) => m.querySelector('text')!.textContent![0]!.toLowerCase(), food = () => buttons(game, '.act-carry.meal'), [a, b] = monsters().map(of) as [string, string]
    click(food().find(f => begins(f, a))!); click(monsters()[0]!); await pause(20); click(food().find(f => begins(f, b))!); click(monsters()[0]!); leave(); await waitFor(() => expect(told()).toEqual([[a, 'know', true], [b, 'know', false]]))
  })
  it('written by oneself, when it was right at once; along the road does not count', async () => {
    const write = async (level: number) => { document.body.innerHTML = ''; const a = await at('writing', level), pen = () => a.game.querySelector('.g-pen'); for (let i = 0; i < 400 && pen(); i++) fireEvent.keyDown(pen()!, { key: 'ArrowRight' }); await screen.findByRole('dialog', {}, { timeout: 6000 }); return a.told() }
    expect(await write(2)).toEqual([]); const by = await write(20); expect(by.length).toBe(2); expect(by[0]).toEqual([by[1]![0], 'write', true]); expect(by[0]![0]).toMatch(/^[a-z]$/)
  }, 20_000)
  it('that did not work out is told once, however often it takes', async () => {
    const { game, told } = await at('writing', 20), pad = () => game.querySelector('.g-write')!, x = Number(game.querySelector('.g-turn')!.getAttribute('x')) + 20, l = game.querySelector('.g-strokes')!.getAttribute('data-item')!.toLowerCase()
    for (let i = 0; i < 12; i++) { const p = (y: number) => ({ pointerId: 1, clientX: x + (y % 50), clientY: y }); fireEvent.pointerDown(pad(), p(150 + i * 9)); fireEvent.pointerMove(pad(), p(170 + i * 9)); fireEvent.pointerUp(pad(), p(170 + i * 9)) }
    leave(); await waitFor(() => expect(told()).toEqual([[l, 'write', false]]))
  })
})
describe('a number', () => {
  const bring = async (game: Element, n: number) => { for (let i = 0; i < n; i++) click(buttons(game, '.act-carry.tree')[0]!); click(game.querySelector('.act-bring')!); await pause(0) }
  it('counted right, or too few', async () => {
    const { game, told } = await at('counting', 16), want = () => Number(/\d+/.exec(game.querySelector('.act-wish')!.getAttribute('aria-label')!)![0]), one = want()
    await bring(game, one); await waitFor(() => expect(game.querySelector<HTMLElement>('.act-guest')!.dataset.mood).toBe('glad'), { timeout: 12_000 }); await waitFor(() => expect(game.querySelector<HTMLElement>('.act-guest')!.dataset.mood).toBe('waits'), { timeout: 6000 })
    const two = want(); await bring(game, two - 1); await waitFor(() => expect(game.querySelector<HTMLElement>('.act-guest')!.dataset.mood).toBe('more'), { timeout: 12_000 }); leave(); await waitFor(() => expect(told()).toEqual([[`${one}`, 'know', true], [`${two}`, 'know', false]]))
  }, 40_000)
})
it('without a connection it is told later', async () => {
  const { s, game } = await at('first', 12), one = wanted(game); s.off.value = true; click(cards(game).find(b => begins(b, one))!); leave(); await waitFor(() => expect(s.sent.filter(([w]) => w === 'signs').length).toBe(1)); s.off.value = false
  click(screen.getByRole('button', { name: /^First letter/ })); leave(); await waitFor(() => expect(s.sent.filter(([w]) => w === 'signs').length).toBe(2)); expect(s.sent.filter(([w]) => w === 'signs').map(([, b]) => b)).toEqual([{ signs: [[one, 'know', true]] }, { signs: [[one, 'know', true]] }])
})
void play; void within

it('how it goes: well after three in a row, hard when two of the last four went wrong', () => {
  expect(['111', '0111', '10111', '00000111'].map(stateOf)).toEqual(['well', 'well', 'well', 'well']); expect(['00', '100', '1010', '11100', '0110'].map(stateOf)).toEqual(['hard', 'hard', 'hard', 'hard', 'hard']); expect(['', '1', '0', '11', '110', '1101', '011'].map(stateOf)).toEqual(['some', 'some', 'some', 'some', 'some', 'some', 'some'])
})
