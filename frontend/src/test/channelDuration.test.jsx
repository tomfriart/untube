import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChannelDurationField, PageChannels } from '../components/settings/pages'
import { ToastProvider } from '../components/ui'

const LABEL = 'Max video duration (minutes)'

function Harness({ initial = null, globalMinutes = 60, onChange }) {
  const [value, setValue] = useState(initial)
  return (
    <ChannelDurationField
      value={value}
      globalMinutes={globalMinutes}
      onChange={v => { setValue(v); onChange(v) }}
    />
  )
}

describe('per-channel max video duration', () => {
  it('shows the global limit while the channel has none of its own', () => {
    render(<ChannelDurationField value={null} globalMinutes={60} onChange={() => {}} />)
    const input = screen.getByLabelText(LABEL)
    expect(input).toHaveValue(null)
    expect(input).toHaveAttribute('placeholder', 'Global (60 min)')
  })

  it('says when the global setting has no limit', () => {
    render(<ChannelDurationField value={null} globalMinutes={0} onChange={() => {}} />)
    expect(screen.getByLabelText(LABEL)).toHaveAttribute('placeholder', 'Global (no limit)')
  })

  it('shows the channel limit, including 0 for no limit', () => {
    render(<ChannelDurationField value={0} globalMinutes={60} onChange={() => {}} />)
    expect(screen.getByLabelText(LABEL)).toHaveValue(0)
  })

  it('saves the minutes typed', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await user.type(screen.getByLabelText(LABEL), '45')
    expect(onChange).toHaveBeenLastCalledWith(45)
  })

  it('goes back to the global limit when cleared', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Harness initial={30} onChange={onChange} />)
    await user.clear(screen.getByLabelText(LABEL))
    expect(onChange).toHaveBeenLastCalledWith(null)
  })
})

describe('max video duration on the Channels page', () => {
  const channel = {
    id: 'UCdemo', name: 'Demo Channel', url: 'https://www.youtube.com/@demo',
    download_mode: 'latest', enabled: true, max_video_duration: null,
  }

  function renderPage(ch, updCh = vi.fn()) {
    render(
      <ToastProvider>
        <PageChannels
          channels={[ch]} sortedChannels={[ch]} storage={{}}
          updCh={updCh} rmCh={() => {}} openBrowse={() => {}} setShowAdd={() => {}}
          editCh={ch.id} setEditCh={() => {}} settings={{ max_video_duration: 60 }}
        />
      </ToastProvider>,
    )
    return updCh
  }

  it('saves the limit typed in an open channel panel', async () => {
    const user = userEvent.setup()
    const updCh = renderPage(channel)
    const input = screen.getByLabelText(LABEL)
    expect(input).toHaveAttribute('placeholder', 'Global (60 min)')
    await user.type(input, '5')
    expect(updCh).toHaveBeenLastCalledWith('UCdemo', { max_video_duration: 5 })
  })

  it('lists a channel limit next to the channel name', () => {
    renderPage({ ...channel, max_video_duration: 30 })
    expect(screen.getByText(/max 30 min/)).toBeInTheDocument()
  })

  it('lists no limit as any length', () => {
    renderPage({ ...channel, max_video_duration: 0 })
    expect(screen.getByText(/any length/)).toBeInTheDocument()
  })
})
