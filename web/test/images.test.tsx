import { render } from '@testing-library/preact'
import { expect, it } from 'vitest'
import { thumbFor } from '../src/data/dearrow'
import { CARD, LARGE, LINE, pictureUrl, sized } from '../src/lib/images'
import { Avatar } from '../src/ui/Avatar'

it('pictures never come from another server directly', () => {
  expect(pictureUrl('https://yt3.ggpht.com/a=s88')).toBe('/api/thumb?url=https%3A%2F%2Fyt3.ggpht.com%2Fa%3Ds88')
  for (const url of ['//yt3.ggpht.com/a', 'http://example.com/x.png', 'data:image/png;base64,AA', 'javascript:alert(1)']) expect(pictureUrl(url), url).toMatch(/^\/api\/thumb\?url=/)
  expect([pictureUrl('/api/videos/a/thumb'), pictureUrl(''), pictureUrl(null)]).toEqual(['/api/videos/a/thumb', '', ''])
})
it('that includes channel pictures', () => {
  const { container } = render(<Avatar id="1" name="S" src="https://yt3.ggpht.com/a" />)
  expect(container.querySelector('img')).toHaveAttribute('src', '/api/thumb?url=https%3A%2F%2Fyt3.ggpht.com%2Fa&w=360')
})
it('UnTube is asked for a picture as wide as it is shown', () => {
  expect(sized('/api/videos/a/thumb', CARD)).toBe('/api/videos/a/thumb?w=720'); expect(sized(pictureUrl('https://i.ytimg.com/vi/a/hq.jpg'), LINE)).toBe('/api/thumb?url=https%3A%2F%2Fi.ytimg.com%2Fvi%2Fa%2Fhq.jpg&w=360')
  expect(sized('/api/children/4/videos/a/thumb', LINE)).toBe('/api/children/4/videos/a/thumb?w=360'); expect(sized('/api/kids/videos/a/picture', LARGE)).toBe('/api/kids/videos/a/picture?w=1080')
  // What has a size of its own already, or is no picture of a video.
  for (const as of ['', 'blob:x', '/api/films/pictures/small/x.jpg', '/api/films/stills/x.1.webp', '/assets/boat.svg', '/api/videos/a/thumb?w=360']) expect(sized(as, CARD)).toBe(as)
})
it('on a card, in a line, and as it is for the player', () => {
  const v = { id: 'a b' }; expect([thumbFor(v), thumbFor(v, CARD), thumbFor(v, LINE)]).toEqual(['/api/videos/a%20b/thumb', '/api/videos/a%20b/thumb?w=720', '/api/videos/a%20b/thumb?w=360'])
})
