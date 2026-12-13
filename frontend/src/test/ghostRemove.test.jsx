import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { VideoCard } from '../components/VideoCard'

const ghost = { id: 'g1', title: 'Gone', channel_name: 'C', thumbnail: '', ghost: true }

describe('Remove on a deleted card', () => {
  it('shows a Remove button that calls onRemove', async () => {
    const onRemove = vi.fn(); const onWatch = vi.fn()
    render(<VideoCard v={ghost} wp={{}} onWatch={onWatch} onDelete={() => {}} onRedownload={() => {}} onRemove={onRemove} />)
    await userEvent.click(screen.getByRole('button', { name: /Remove/ }))
    expect(onRemove).toHaveBeenCalledWith(ghost)
    expect(onWatch).not.toHaveBeenCalled()
  })
  it('has no Remove button without onRemove', () => {
    render(<VideoCard v={ghost} wp={{}} onWatch={() => {}} onDelete={() => {}} onRedownload={() => {}} />)
    expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull()
  })
  it('normal cards have no Remove button', () => {
    render(<VideoCard v={{ ...ghost, ghost: false }} wp={{}} onWatch={() => {}} onDelete={() => {}} onRemove={() => {}} />)
    expect(screen.queryByRole('button', { name: /^Remove$/ })).toBeNull()
  })
})
