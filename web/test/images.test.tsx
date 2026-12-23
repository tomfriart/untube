import { render } from '@testing-library/preact'
import { expect, it } from 'vitest'
import { pictureUrl } from '../src/lib/images'
import { Avatar } from '../src/ui/Avatar'

it('pictures never come from another server directly', () => {
  expect(pictureUrl('https://yt3.ggpht.com/a=s88')).toBe('/api/thumb?url=https%3A%2F%2Fyt3.ggpht.com%2Fa%3Ds88')
  for (const url of ['//yt3.ggpht.com/a', 'http://example.com/x.png', 'data:image/png;base64,AA', 'javascript:alert(1)']) expect(pictureUrl(url), url).toMatch(/^\/api\/thumb\?url=/)
  expect([pictureUrl('/api/videos/a/thumb'), pictureUrl(''), pictureUrl(null)]).toEqual(['/api/videos/a/thumb', '', ''])
})
it('that includes channel pictures', () => {
  const { container } = render(<Avatar id="1" name="S" src="https://yt3.ggpht.com/a" />)
  expect(container.querySelector('img')).toHaveAttribute('src', '/api/thumb?url=https%3A%2F%2Fyt3.ggpht.com%2Fa')
})
