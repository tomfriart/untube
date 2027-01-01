import { act, fireEvent, render, screen, waitFor } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { useState } from 'preact/hooks'
import { describe, expect, it, vi } from 'vitest'
import { Avatar } from '../src/ui/Avatar'
import { Button, IconButton } from '../src/ui/Button'
import { ButtonGroup } from '../src/ui/ButtonGroup'
import { Dialog } from '../src/ui/Dialog'
import { Menu } from '../src/ui/Menu'
import { Ring, Wave } from '../src/ui/Progress'
import { Switch } from '../src/ui/Switch'
import { Toasts, clearToasts, toast } from '../src/ui/Toast'

describe('Button', () => {
  it('is a link when it has an address', () => {
    render(<><Button href="#feed">Feed</Button><Button onClick={() => {}}>Save</Button></>)
    expect(screen.getByRole('link', { name: 'Feed' })).toHaveAttribute('href', '#feed')
    expect(screen.getByRole('button', { name: 'Save' })).toHaveAttribute('type', 'button')
  })
  it('cannot be pressed twice while busy, and keeps its name', async () => {
    const click = vi.fn()
    render(<Button busy onClick={click}>Save</Button>)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(click).not.toHaveBeenCalled()
    expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true')
  })
  it('icon buttons have a name', () => {
    render(<IconButton icon="search" label="Search" />)
    expect(screen.getByRole('button', { name: 'Search' })).toHaveAttribute('title', 'Search')
  })
})

describe('ButtonGroup', () => {
  const Group = ({ onChange = () => {} }: { onChange?: (v: string) => void }) => {
    const [v, set] = useState('b')
    return <ButtonGroup label="Theme" value={v} options={[['a', 'Auto'], ['b', 'Light'], ['c', 'Dark']]} onChange={x => { set(x); onChange(x) }} />
  }
  it('works as one choice with the arrow keys', async () => {
    const change = vi.fn(); render(<Group onChange={change} />)
    const [a, b, c] = screen.getAllByRole('radio') as [HTMLElement, HTMLElement, HTMLElement]
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeInTheDocument()
    expect([a.tabIndex, b.tabIndex, c.tabIndex]).toEqual([-1, 0, -1])
    b.focus(); await userEvent.keyboard('{ArrowRight}')
    expect(c).toHaveFocus(); expect(c).toHaveAttribute('aria-checked', 'true')
    await userEvent.keyboard('{ArrowRight}'); expect(a).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}'); expect(c).toHaveFocus()
    expect(change.mock.calls.map(x => x[0])).toEqual(['c', 'a', 'c'])
  })
  it('does not report the value it already has', async () => {
    const change = vi.fn(); render(<Group onChange={change} />)
    await userEvent.click(screen.getByRole('radio', { name: 'Light' }))
    expect(change).not.toHaveBeenCalled()
  })
  it('can still be reached when the value is unknown', () => {
    render(<ButtonGroup label="x" value="gone" options={[['a', 'A'], ['b', 'B']]} onChange={() => {}} />)
    expect(screen.getAllByRole('radio').map(r => r.tabIndex)).toEqual([0, -1])
  })
})

it('Switch toggles with the keyboard', async () => {
  const change = vi.fn(); render(<Switch label="Incognito" checked={false} onChange={change} />)
  const s = screen.getByRole('switch', { name: 'Incognito' }); s.focus()
  await userEvent.keyboard(' ')
  expect(change).toHaveBeenCalledWith(true); expect(s).toHaveAttribute('aria-checked', 'false')
})

describe('progress', () => {
  it('reports a value between 0 and 100', () => {
    for (const [value, shown] of [[50, '50'], [-5, '0'], [140, '100'], [NaN, '0'], [33.4, '33']] as const) {
      const a = render(<Wave value={value} label="Download" />)
      expect(screen.getByRole('progressbar', { name: 'Download' })).toHaveAttribute('aria-valuenow', shown); a.unmount()
      const b = render(<Ring value={value} label="Download" />)
      expect(screen.getByRole('progressbar', { name: 'Download' })).toHaveAttribute('aria-valuenow', shown); b.unmount()
    }
  })
  it('is decoration without a label', () => {
    render(<Wave value={50} />); expect(screen.queryByRole('progressbar')).toBeNull()
  })
  it('a small part shows too: the wave starts before the bar and is as long as any', () => {
    const wave = render(<Wave value={3} />).container.querySelector('rect')!; expect(wave).toHaveAttribute('x', '-28'); expect(wave.getAttribute('width')).toMatch(/^\d+$/); expect(Number(wave.getAttribute('width'))).toBeGreaterThan(1900)
  })
})

describe('Avatar', () => {
  it('has a real size', () => {
    const { container } = render(<Avatar id="1" name="S" size={36} />)
    expect(container.querySelector('.av')).toHaveStyle({ width: '36px', height: '36px', fontSize: '15px' })
  })
  it('shows a letter when there is no picture or it fails', () => {
    const { container, rerender } = render(<Avatar id="1" name="slow Rails" />)
    expect(container).toHaveTextContent('S')
    rerender(<Avatar id="1" name="slow Rails" src="/x.jpg" />)
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull(); expect(container).toHaveTextContent('S')
    rerender(<Avatar id="1" name="  " />); expect(container).toHaveTextContent('?')
    rerender(<Avatar id="1" name="👩‍🚀 Orbit" />); expect(container).toHaveTextContent('👩‍🚀')
  })
  it('tries again when the picture changes', () => {
    const { container, rerender } = render(<Avatar id="1" name="S" src="/x.jpg" />)
    fireEvent.error(container.querySelector('img')!)
    rerender(<Avatar id="1" name="S" src="/y.jpg" />)
    expect(container.querySelector('img')).toHaveAttribute('src', '/y.jpg')
  })
})

describe('Dialog', () => {
  it('has a title, closes with Escape and returns focus', async () => {
    const Page = () => { const [open, set] = useState(false); return <><button onClick={() => set(true)}>Open</button><Dialog open={open} title="Enter key" onClose={() => set(false)}><input aria-label="Key" /></Dialog></> }
    render(<Page />)
    const opener = screen.getByRole('button', { name: 'Open' }); await userEvent.click(opener)
    const d = screen.getByRole('dialog', { name: 'Enter key' })
    fireEvent(d, new Event('cancel', { cancelable: true }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(opener).toHaveFocus()
  })
})

describe('Menu', () => {
  const pick = vi.fn()
  const show = () => render(<Menu label="More options" items={[{ label: 'Reject', onSelect: () => pick('reject') }, { label: 'Delete', onSelect: () => pick('delete'), danger: true }]} trigger={p => <button {...p}>More</button>} />)
  it('opens, moves with the arrows, picks and returns focus', async () => {
    show(); const more = screen.getByRole('button', { name: 'More' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menuitem', { name: 'Reject' })).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}'); expect(screen.getByRole('menuitem', { name: 'Delete' })).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}'); expect(screen.getByRole('menuitem', { name: 'Reject' })).toHaveFocus()
    await userEvent.keyboard('{End}{Enter}')
    expect(pick).toHaveBeenCalledWith('delete'); expect(more).toHaveFocus()
    expect(screen.queryByRole('menu')).toBeNull()
  })
  it('closes with Escape and on a click elsewhere', async () => {
    show(); const more = screen.getByRole('button', { name: 'More' })
    await userEvent.click(more); expect(screen.getByRole('menu')).toBeVisible()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull(); expect(more).toHaveFocus()
    await userEvent.click(more); expect(screen.getByRole('menu')).toBeVisible()
    await userEvent.click(document.body)
    expect(screen.queryByRole('menu')).toBeNull()
  })
  it('closes when the screen becomes another size, as that of a phone that is turned: it would hang in the wrong place', () => {
    const wrong = vi.fn(); addEventListener('error', wrong)
    show(); fireEvent.click(screen.getByRole('button')); expect(screen.getByRole('menu')).toBeTruthy()
    act(() => { dispatchEvent(new Event('resize')) })
    removeEventListener('error', wrong); expect(wrong).not.toHaveBeenCalled(); expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('messages', () => {
  it('are announced, limited to three, and errors are urgent', () => {
    render(<Toasts />)
    act(() => { clearToasts(); ['one', 'two', 'three', 'four'].forEach(t => toast(t)); toast('Could not save', { kind: 'error' }) })
    expect(screen.getAllByRole('status').map(e => e.textContent)).toEqual(['three', 'four'])
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save')
  })
  it('leave after a while, errors stay longer, and an action runs once', async () => {
    vi.useFakeTimers(); const undo = vi.fn(); render(<Toasts />)
    act(() => { clearToasts(); toast('Saved'); toast('Broken', { kind: 'error' }); toast('Moved', { action: ['Undo', undo] }) })
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(undo).toHaveBeenCalledTimes(1); expect(screen.queryByText('Moved')).toBeNull()
    act(() => { vi.advanceTimersByTime(5000) })
    expect(screen.queryByText('Saved')).toBeNull(); expect(screen.getByText('Broken')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(6000) }); expect(screen.queryByText('Broken')).toBeNull()
  })
})
