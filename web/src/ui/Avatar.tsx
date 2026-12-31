import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { LINE, pictureUrl, sized } from '../lib/images'
import { shapeFor, tintFor, type ShapeName } from '../lib/shapes'

const firstLetter = (name: string) => {
  const text = name.trim()
  if (!text) return '?'
  const first = [...new Intl.Segmenter().segment(text.slice(0, 32))][0]
  return first ? first.segment.toUpperCase() : '?'
}

/** A picture cut to a shape, or the first letter of the name. */
export function Cut({ shape, tint, name, src, size, children }: { shape: ShapeName; tint: number; name: string; src?: string | undefined; size: number; /** Instead of that letter. */ children?: ComponentChildren }) {
  const [broken, setBroken] = useState<string>()
  return (
    <span class="av" aria-hidden="true" data-tint={tint} style={{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.42)}px`, clipPath: `var(--x-${shape})` }}>
      {src && broken !== src ? <img loading="lazy" src={sized(pictureUrl(src), LINE)} alt="" decoding="async" width={size} height={size} onError={() => setBroken(src)} /> : children ?? firstLetter(name)}
    </span>
  )
}
/** A channel, in a shape of its own. */
export const Avatar = ({ id, size = 40, ...rest }: { id: string; name: string; src?: string; size?: number }) => <Cut shape={shapeFor(id)} tint={tintFor(id)} size={size} {...rest} />
