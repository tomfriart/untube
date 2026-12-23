import { act, fireEvent, render, screen } from '@testing-library/preact'
import userEvent from '@testing-library/user-event'
import { choices, choose } from './choose'
import { useState } from 'preact/hooks'
import { describe, expect, it, vi } from 'vitest'
import { Amount } from '../src/ui/Amount'
import { FileButton } from '../src/ui/FileButton'
import { Select } from '../src/ui/Select'
import { TextField } from '../src/ui/TextField'

const saved = vi.fn()
/** Takes a change over, unless it is refused. */
function Held({ start, refuse, children }: { start: unknown; refuse?: boolean; children: (v: never, set: (v: unknown) => void) => preact.ComponentChildren }) {
  const [v, set] = useState(start)
  return <>{children(v as never, x => { saved(x); if (!refuse) set(x) })}</>
}
const amount = (start: number, more: Partial<Parameters<typeof Amount>[0]> = {}, refuse = false) => { saved.mockClear(); return render(<><Held start={start} refuse={refuse}>{(v: number, set) => <Amount label="Every" value={v} min={0} max={100} unit={['minute', 'minutes']} onChange={set} {...more} />}</Held><button>Else</button></>) }
const field = () => screen.getByRole('spinbutton', { name: 'Every' }) as HTMLInputElement
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

describe('Amount', () => {
  it('shows the unit, and the number alone while typing', async () => {
    amount(1); expect(field().value).toBe('1 minute'); await userEvent.click(field()); expect(field().value).toBe('1'); await userEvent.clear(field()); await userEvent.type(field(), '1440'); expect(saved).not.toHaveBeenCalled()
    await press('Else'); expect(saved.mock.calls).toEqual([[100]]); expect(field().value).toBe('100 minutes')
  })
  it('names zero when it has a meaning', () => { amount(0, { none: 'No limit' }); expect(field().value).toBe('No limit'); expect(field()).toHaveAttribute('aria-valuetext', 'No limit') })
  it('saves with Enter, once', async () => { amount(5); await userEvent.click(field()); await userEvent.clear(field()); await userEvent.type(field(), '7{Enter}'); expect(saved.mock.calls).toEqual([[7]]); await press('Else'); expect(saved).toHaveBeenCalledTimes(1) })
  it.each(['', 'abc', '-'])('goes back to the old number after "%s"', async text => { amount(5); await userEvent.click(field()); await userEvent.clear(field()); if (text) await userEvent.type(field(), text); await press('Else'); expect(saved).not.toHaveBeenCalled(); expect(field().value).toBe('5 minutes') })
  it('is left alone with Escape', async () => { amount(5); await userEvent.click(field()); await userEvent.type(field(), '9{Escape}'); await press('Else'); expect(saved).not.toHaveBeenCalled(); expect(field().value).toBe('5 minutes') })
  it('steps to the next whole step, also with the arrow keys', async () => {
    amount(16, { step: 15, min: 1 }); await press('Every: more'); await press('Every: more'); await press('Every: less'); expect(saved.mock.calls).toEqual([[30], [45], [30]])
    await userEvent.click(field()); await userEvent.keyboard('{ArrowDown}{ArrowDown}'); expect(saved.mock.calls.slice(3)).toEqual([[15], [1]]); expect(screen.getByRole('button', { name: 'Every: less' })).toHaveAttribute('aria-disabled', 'true')
  })
  it('counts on from what is typed', async () => { amount(5); await userEvent.click(field()); await userEvent.clear(field()); await userEvent.type(field(), '40'); await press('Every: more'); expect(saved.mock.calls).toEqual([[40], [41]]) })
  it('takes halves where they are allowed, and whole numbers elsewhere', async () => {
    const { unmount } = amount(5, { step: .5, unit: ['GB', 'GB'] }); await userEvent.click(field()); await userEvent.clear(field()); await userEvent.type(field(), '7,5{Enter}'); expect(saved.mock.calls).toEqual([[7.5]]); unmount()
    amount(5); await userEvent.click(field()); await userEvent.clear(field()); await userEvent.type(field(), '7.5{Enter}'); expect(saved.mock.calls).toEqual([[8]])
  })
  it('leaves a higher number from elsewhere alone until it is changed', async () => { amount(145); await press('Every: more'); expect(saved).not.toHaveBeenCalled(); await press('Every: less'); expect(saved.mock.calls).toEqual([[144]]) })
  it('keeps what was typed when the page is left', async () => { const { unmount } = amount(5); await userEvent.click(field()); await userEvent.clear(field()); await userEvent.type(field(), '12'); unmount(); expect(saved.mock.calls).toEqual([[12]]) })
  it('shows the old number again when the new one is refused', async () => { amount(5, {}, true); await press('Every: more'); expect(field().value).toBe('5 minutes'); await press('Every: more'); expect(saved.mock.calls).toEqual([[6], [6]]) })
})

describe('TextField', () => {
  const text = (start: string, refuse = false) => { saved.mockClear(); return render(<><Held start={start} refuse={refuse}>{(v: string, set) => <TextField label="Address" value={v} onChange={set} />}</Held><button>Else</button></>) }
  const box = () => screen.getByRole('textbox', { name: 'Address' }) as HTMLInputElement
  it('saves on leaving, trimmed, and only a change', async () => { text('a'); await userEvent.click(box()); await press('Else'); expect(saved).not.toHaveBeenCalled(); await userEvent.type(box(), 'b  '); await press('Else'); expect(saved.mock.calls).toEqual([['ab']]) })
  it('can be emptied', async () => { text('a'); await userEvent.clear(box()); await userEvent.keyboard('{Enter}'); expect(saved.mock.calls).toEqual([['']]) })
  it('goes back when refused', async () => { text('a', true); await userEvent.type(box(), 'b{Enter}'); expect(box().value).toBe('a') })
  it('keeps what was typed when the app goes to the background', async () => { text('a'); await userEvent.type(box(), 'b'); const see = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden'); await act(async () => { document.dispatchEvent(new Event('visibilitychange')) }); expect(saved.mock.calls).toEqual([['ab']]); see.mockRestore() })
})

describe('Select and FileButton', () => {
  it('chooses, and shows a value it does not know', async () => {
    saved.mockClear(); render(<Held start="144">{(v: string, set) => <Select label="Quality" value={v} options={[['720', '720p'], ['best', 'Best']]} onChange={set} />}</Held>)
    const s = screen.getByRole('combobox', { name: 'Quality' }); expect(s).toHaveTextContent('144'); expect(await choices(s)).toEqual(['720p', 'Best']); await choose(s, 'Best'); expect(saved.mock.calls).toEqual([['best']]); expect(s).toHaveTextContent('Best'); await choose(s, 'Best'); expect(saved).toHaveBeenCalledTimes(1)
  })
  it('works with the keyboard alone', async () => {
    saved.mockClear(); render(<Held start="720">{(v: string, set) => <Select label="Quality" value={v} options={[['720', '720p'], ['1080', '1080p'], ['best', 'Best']]} onChange={set} />}</Held>); const s = screen.getByRole('combobox'); s.focus()
    await userEvent.keyboard('{ArrowDown}'); expect(s).toHaveAttribute('aria-expanded', 'true'); expect(screen.getByRole('option', { name: '720p', selected: true })).toHaveFocus(); await userEvent.keyboard('b'); expect(screen.getByRole('option', { name: 'Best' })).toHaveFocus(); await userEvent.keyboard('{ArrowUp}{Enter}'); expect(saved.mock.calls).toEqual([['1080']]); expect(s).toHaveFocus(); expect(screen.queryByRole('listbox')).toBeNull()
    await userEvent.keyboard('{ArrowDown}{Escape}'); expect(screen.queryByRole('listbox')).toBeNull(); expect(saved).toHaveBeenCalledTimes(1)
  })
  it('hands over a file and can take the same one again', async () => {
    const take = vi.fn(), { rerender } = render(<FileButton accept=".txt" onFile={take}>Upload</FileButton>), input = screen.getByLabelText('Upload') as HTMLInputElement, file = new File(['x'], 'a.txt')
    expect(input.accept).toBe('.txt'); await userEvent.upload(input, file); expect(take).toHaveBeenCalledWith(file); expect(input.value).toBe(''); fireEvent.change(input, { target: { files: [] } }); expect(take).toHaveBeenCalledTimes(1)
    rerender(<FileButton accept=".txt" onFile={take} busy>Upload</FileButton>); expect(screen.getByLabelText('Upload')).toBeDisabled()
  })
})
