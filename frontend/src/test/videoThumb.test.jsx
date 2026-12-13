import { describe, expect, it } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import { VideoCard } from '../components/VideoCard'
import { videoThumb } from '../utils'

const v = { id: 'a b', title: 'T', channel_name: 'C', duration: 60,
  thumbnail: 'https://i.ytimg.com/vi/x/maxresdefault.jpg' }

describe('library thumbnails come from UnTube', () => {
  it('builds the local thumbnail URL', () => {
    expect(videoThumb(v)).toBe('/api/videos/a%20b/thumb')
    expect(videoThumb({})).toBe('')
  })
  it('cards use it, also when the video has no YouTube thumbnail', () => {
    const { container } = render(<VideoCard v={{ ...v, thumbnail: '' }} wp={{}} onWatch={() => {}} onDelete={() => {}} />)
    expect(container.querySelector('.video-card-thumb img').getAttribute('src')).toBe('/api/videos/a%20b/thumb')
  })
  it('deleted cards use it too', () => {
    const { container } = render(<VideoCard v={{ ...v, ghost: true }} wp={{}} onWatch={() => {}} onDelete={() => {}} onRedownload={() => {}} />)
    expect(container.querySelector('.video-card-thumb img').getAttribute('src')).toBe('/api/videos/a%20b/thumb')
  })
  it('a DeArrow thumbnail still wins', () => {
    const { container } = render(<VideoCard v={v} wp={{}} dearrow={{ thumbnail: 'https://i.ytimg.com/vi/x/da.jpg' }} onWatch={() => {}} onDelete={() => {}} />)
    expect(container.querySelector('.video-card-thumb img').getAttribute('src')).toContain('/api/thumb?url=')
  })
  it('a missing image is hidden instead of shown broken', () => {
    const { container } = render(<VideoCard v={v} wp={{}} onWatch={() => {}} onDelete={() => {}} />)
    const img = container.querySelector('.video-card-thumb img')
    fireEvent.error(img)
    expect(img.style.visibility).toBe('hidden')
  })
})
