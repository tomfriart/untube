import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { VideoCard } from '../components/VideoCard'
import { markArrivals } from '../cardFx'

const v = { id: 'arr1', title: 'New one', channel_name: 'C', thumbnail: 'x.jpg', duration: 60, downloaded_at: new Date().toISOString() }
let animate

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({ matches: false }))
  animate = vi.fn(() => ({ finished: Promise.resolve(), cancel() {} }))
  Element.prototype.animate = animate
})
afterEach(() => { delete Element.prototype.animate })

describe('VideoCard arrival', () => {
  it('unblurs a video that just finished downloading, once', () => {
    markArrivals(['arr1'])
    const first = render(<VideoCard v={v} wp={{}} onWatch={() => {}} onDelete={() => {}} />)
    expect(animate).toHaveBeenCalledTimes(1)
    expect(animate.mock.calls[0][0][0].filter).toContain('blur(12px)')
    first.unmount()
    render(<VideoCard v={v} wp={{}} onWatch={() => {}} onDelete={() => {}} />)
    expect(animate).toHaveBeenCalledTimes(1)
  })

  it('does nothing for other videos', () => {
    render(<VideoCard v={{ ...v, id: 'other' }} wp={{}} onWatch={() => {}} onDelete={() => {}} />)
    expect(animate).not.toHaveBeenCalled()
  })
})
