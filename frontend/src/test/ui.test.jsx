import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmProvider, EmptyState, ToastProvider, useConfirm, useToast } from '../components/ui'

function ToastButton() {
  const { toast } = useToast()
  return <button onClick={() => toast('Saved successfully', { type: 'success' })}>Save</button>
}

function ConfirmButton() {
  const confirm = useConfirm()
  return (
    <button onClick={async () => {
      const ok = await confirm({ title: 'Delete it?', message: 'This cannot be undone.', confirmLabel: 'Yes, delete', danger: true })
      document.body.dataset.confirmed = String(ok)
    }}>Delete</button>
  )
}

describe('ui primitives', () => {
  it('shows and dismisses a toast', async () => {
    const user = userEvent.setup()
    render(<ToastProvider><ToastButton /></ToastProvider>)
    await user.click(screen.getByText('Save'))
    expect(screen.getByText('Saved successfully')).toBeInTheDocument()
  })

  it('resolves a confirm dialog', async () => {
    const user = userEvent.setup()
    render(<ConfirmProvider><ConfirmButton /></ConfirmProvider>)
    await user.click(screen.getByText('Delete'))
    expect(screen.getByText('Delete it?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    expect(document.body.dataset.confirmed).toBe('true')
  })

  it('returns the state of a confirm dialog checkbox', async () => {
    const user = userEvent.setup()
    function RemoveButton() {
      const confirm = useConfirm()
      return (
        <button onClick={async () => {
          const answer = await confirm({ title: 'Remove channel?', confirmLabel: 'Remove channel', checkbox: 'Keep the files' })
          document.body.dataset.answer = JSON.stringify(answer)
        }}>Open</button>
      )
    }
    render(<ConfirmProvider><RemoveButton /></ConfirmProvider>)

    await user.click(screen.getByText('Open'))
    await user.click(screen.getByRole('button', { name: 'Remove channel' }))
    expect(JSON.parse(document.body.dataset.answer)).toEqual({ checked: false })

    await user.click(screen.getByText('Open'))
    await user.click(screen.getByRole('checkbox', { name: 'Keep the files' }))
    await user.click(screen.getByRole('button', { name: 'Remove channel' }))
    expect(JSON.parse(document.body.dataset.answer)).toEqual({ checked: true })

    await user.click(screen.getByText('Open'))
    expect(screen.getByRole('checkbox', { name: 'Keep the files' })).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(JSON.parse(document.body.dataset.answer)).toBe(false)
  })

  it('renders empty states', () => {
    render(<EmptyState title="Nothing here" text="Add something first." />)
    expect(screen.getByText('Nothing here')).toBeInTheDocument()
    expect(screen.getByText('Add something first.')).toBeInTheDocument()
  })
})
