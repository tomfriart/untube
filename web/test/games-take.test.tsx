/** Taking something of which there is enough, with a finger that is quicker than the browser. */
import { act, fireEvent, render, screen } from '@testing-library/preact'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useTake } from '../src/games/take'

const onTap = vi.fn(), onDrop = vi.fn()
function Shelf() { const { held, from, copy } = useTake<string>({ onTap, onDrop }); return <div class="g-field"><button type="button" {...from('olive')}>Olive</button><button type="button" {...from('corn')}>Corn</button>{held && <i ref={copy} data-testid="copy">{held.what}</i>}</div> }
const at = (x: number, y: number, pointerId = 1) => ({ pointerId, clientX: x, clientY: y, button: 0 }), olive = () => screen.getByRole('button', { name: 'Olive' }), corn = () => screen.getByRole('button', { name: 'Corn' })
beforeEach(() => { onTap.mockClear(); onDrop.mockClear(); render(<Shelf />) })

describe('taking', () => {
  it('a tap counts when the finger goes up, also when the browser forgets the click, and only once', () => {
    fireEvent.pointerDown(olive(), at(5, 5)); fireEvent.pointerUp(olive(), at(6, 6)); expect(onTap.mock.calls).toEqual([['olive']]); fireEvent.click(olive()); expect(onTap).toHaveBeenCalledTimes(1)
    fireEvent.pointerDown(corn(), at(5, 5, 2)); fireEvent.pointerUp(corn(), at(5, 5, 2)); expect(onTap.mock.calls.at(-1)).toEqual(['corn'])
  })
  it('a click of its own, from a keyboard, counts too', () => { fireEvent.click(olive()); expect(onTap.mock.calls).toEqual([['olive']]) })
  it('a copy goes along with the finger, and where it was let go is told', () => {
    fireEvent.pointerDown(olive(), at(5, 5)); fireEvent.pointerMove(olive(), at(40, 5)); expect(screen.getByTestId('copy').textContent).toBe('olive'); fireEvent.pointerMove(olive(), at(90, 60)); expect(screen.getByTestId('copy').style.translate).toBe('50px 55px')
    fireEvent.pointerUp(olive(), at(90, 60)); fireEvent.click(olive()); expect(onDrop.mock.calls).toEqual([['olive', { x: 90, y: 60 }]]); expect(onTap).not.toHaveBeenCalled(); expect(screen.queryByTestId('copy')).toBeNull()
  })
  it('a second finger does nothing while one is at it, but a mouse that was let go elsewhere can take again', () => {
    fireEvent.pointerDown(olive(), at(5, 5, 1)); fireEvent.pointerDown(corn(), at(5, 5, 2)); fireEvent.pointerUp(corn(), at(5, 5, 2)); expect(onTap).not.toHaveBeenCalled()
    fireEvent.pointerDown(corn(), at(5, 5, 1)); fireEvent.pointerMove(corn(), at(60, 5, 1)); expect(screen.getByTestId('copy').textContent).toBe('corn'); act(() => { fireEvent.pointerCancel(corn(), at(0, 0, 1)) }); expect(onDrop.mock.calls).toEqual([['corn', { x: -1e4, y: -1e4 }]])
  })
})
