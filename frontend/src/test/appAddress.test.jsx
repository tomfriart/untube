import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppAddressField } from '../components/settings/pages'

describe('UnTube address setting', () => {
  it('fills in the address this page was opened at', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<AppAddressField value="" onChange={onChange} />)
    await user.click(screen.getByRole('button', { name: 'Use this address' }))
    expect(onChange).toHaveBeenLastCalledWith('http://localhost:3000')
  })

  it('saves what is typed', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<AppAddressField value="" onChange={onChange} />)
    await user.type(screen.getByLabelText('UnTube address'), 'h')
    expect(onChange).toHaveBeenLastCalledWith('h')
  })
})
