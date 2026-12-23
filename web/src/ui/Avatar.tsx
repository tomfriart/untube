import { useState } from 'preact/hooks'
import { pictureUrl } from '../lib/images'
import { shapeFor, tintFor } from '../lib/shapes'

const firstLetter = (name: string) => {
  const text = name.trim()
  if (!text) return '?'
  const first = [...new Intl.Segmenter().segment(text.slice(0, 32))][0]
  return first ? first.segment.toUpperCase() : '?'
}

/** A channel's picture cut to the channel's own shape, or its first letter. */
export function Avatar({ id, name, src, size = 40 }: { id: string; name: string; src?: string; size?: number }) {
  const [broken, setBroken] = useState<string>()
  const shape = shapeFor(id)
  return (
    <span class="av" aria-hidden="true" data-tint={tintFor(id)} style={{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.42)}px`, clipPath: `var(--x-${shape})` }}>
      {src && broken !== src ? <img src={pictureUrl(src)} alt="" loading="lazy" decoding="async" width={size} height={size} onError={() => setBroken(src)} /> : firstLetter(name)}
    </span>
  )
}
