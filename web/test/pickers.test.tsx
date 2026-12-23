import { fireEvent, render, screen, within } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Video } from '../src/data/types'
import { TimeField } from '../src/pages/settings/Clock'
import { readCode, toHex, toHsv } from '../src/pages/settings/Colour'
import { Card } from '../src/video/Card'
import { Row } from '../src/video/Row'

describe('a time of day', () => {
  const open = async (value = '23:00') => { const change = vi.fn(); render(<TimeField label="Start" value={value} onChange={change} />); await userEvent.click(screen.getByRole('button', { name: `Start: ${value || 'not set'}` })); return { change, d: within(screen.getByRole('dialog', { name: 'Start' })) } }
  const shown = () => screen.getAllByRole('spinbutton').map(e => e.textContent)
  /** A tap on the face, 200 px wide: how far round in degrees, and how far from the middle in px. */
  const tap = (turn: number, far: number, to?: number) => {
    const face = document.querySelector<HTMLElement>('.dial')!, at = (t: number) => ({ clientX: 100 + far * Math.sin(t * Math.PI / 180), clientY: 100 - far * Math.cos(t * Math.PI / 180) }); face.getBoundingClientRect = () => new DOMRect(0, 0, 200, 200)
    fireEvent.pointerDown(face, at(turn)); if (to !== undefined) fireEvent.pointerMove(face, at(to)); fireEvent.pointerUp(face, at(to ?? turn))
  }
  it('is chosen on the clock: first the hour, then the minutes', async () => {
    const { change, d } = await open(); expect(shown()).toEqual(['23', '00']); expect(d.getByRole('spinbutton', { name: 'Hour' })).toHaveFocus()
    tap(90, 82); expect(shown()).toEqual(['03', '00']); tap(180, 82); expect(shown()).toEqual(['03', '30']); await userEvent.click(d.getByRole('button', { name: 'Save' })); expect(change.mock.calls).toEqual([['03:30']]); expect(screen.queryByRole('dialog')).toBeNull()
  })
  it.each([[0, 82, '12'], [0, 53, '00'], [30, 53, '13'], [330, 53, '23'], [330, 82, '11']])('%d degrees, %d px from the middle is %s', async (turn, far, hour) => { await open('05:00'); tap(turn, far); expect(shown()[0]).toBe(hour) })
  it('dragging reaches every minute, a tap every five', async () => { await open('10:00'); await userEvent.click(screen.getByRole('spinbutton', { name: 'Minutes' })); tap(43, 82); expect(shown()[1]).toBe('05'); tap(20, 82, 43); expect(shown()[1]).toBe('07'); tap(300, 82, 359); expect(shown()[1]).toBe('00') })
  it('can be typed', async () => { const { change } = await open(''); await userEvent.keyboard('0745'); expect(shown()).toEqual(['07', '45']); await userEvent.keyboard('{Enter}'); expect(change.mock.calls).toEqual([['07:45']]) })
  it('goes on to the minutes when no second digit can follow', async () => { await open(); await userEvent.keyboard('9'); expect(shown()[0]).toBe('09'); expect(screen.getByRole('spinbutton', { name: 'Minutes' })).toHaveFocus(); await userEvent.keyboard('8'); expect(shown()[1]).toBe('08') })
  it('goes round with the arrow keys', async () => { await open(); await userEvent.keyboard('{ArrowUp}'); expect(shown()[0]).toBe('00'); await userEvent.keyboard('{ArrowDown}{Tab}{PageDown}'); expect(shown()).toEqual(['23', '50']) })
  it('is left alone by Cancel, and by saving the same', async () => { const { change, d } = await open(); tap(90, 82); await userEvent.click(d.getByRole('button', { name: 'Cancel' })); await userEvent.click(screen.getByRole('button', { name: 'Start: 23:00' })); expect(shown()).toEqual(['23', '00']); await userEvent.keyboard('{Enter}'); expect(change).not.toHaveBeenCalled() })
})

it('colours become three numbers and back without a change', () => { for (const c of ['#000000', '#ffffff', '#808080', '#7b9cff', '#6366f1', '#00bcd4', '#ff0000', '#00ff00', '#0000ff', '#c2185b', '#123456']) expect(toHex(toHsv(c))).toBe(c) })
it('reads a code with or without #, short or long', () => { expect(['#ABCDEF', 'abcdef', ' #3f0 ', '#12', 'zzz', ''].map(readCode)).toEqual(['#abcdef', '#abcdef', '#33ff00', null, null, null]) })

it('one line shows how far a video was watched, on every kind of card', () => {
  const v = { id: 'v', title: 'Fog', channel_id: 'a', channel_name: 'Rails', duration: 100, time: 40, watched: false } as Video, line = () => { const e = screen.getByRole('progressbar', { name: 'Watched' }); return [e.className, e.getAttribute('aria-valuenow'), e.closest('.th') ? 'on the picture' : 'under the title'] }
  for (const [what, where] of [[<Card v={v} />, 'on the picture'], [<Row v={v} />, 'on the picture'], [<Row v={v} wave />, 'under the title']] as const) { const r = render(<ul>{what}</ul>); expect(line()).toEqual(['wave', '40', where]); r.unmount() }
  render(<ul><Card v={{ ...v, time: 0 }} /></ul>); expect(screen.queryByRole('progressbar')).toBeNull(); expect(document.querySelector('.len')).toHaveTextContent('1:40')
})
