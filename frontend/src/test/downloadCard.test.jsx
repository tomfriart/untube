import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DownloadCard } from '../components/DownloadCard'

const base = { id: 'a', title: 'A video', channel_name: 'Chan' }

describe('DownloadCard', () => {
  it('says Finishing up in the badge only during the last steps', () => {
    const { container } = render(<DownloadCard dl={{ ...base, status: 'processing', progress: 100 }} onCancel={vi.fn()} />)
    expect(container.querySelector('.download-progress-info').textContent).toBe('')
    expect(screen.queryByText(/Processing/)).toBeNull()
    expect(container.querySelector('.downloading-badge').textContent).toBe('Finishing up')
    expect(container.querySelector('.btn-cancel-dl')).not.toBeNull()
  })

  it('shows a full bar while finishing up', () => {
    const { container } = render(<DownloadCard dl={{ ...base, status: 'processing', progress: 37 }} onCancel={vi.fn()} />)
    expect(container.querySelector('.download-progress-fill').style.width).toBe('100%')
  })

  it('still shows progress while downloading', () => {
    const { container } = render(<DownloadCard dl={{ ...base, status: 'downloading', progress: 42 }} onCancel={vi.fn()} />)
    expect(container.querySelector('.download-progress-info').textContent).toBe('42%')
    expect(container.querySelector('.downloading-badge').textContent).toBe('Downloading')
  })
})
