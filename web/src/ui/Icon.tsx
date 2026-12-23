import { outlines } from '../theme/skin'
import { ICONS, type IconName } from './icons'

export type { IconName }
/** The name of an icon, or the outline of one that only its own page needs. */
export type IconSource = IconName | `M${string}` | `m${string}`

/** Decoration only: the element around it carries the name. */
export function Icon({ name, size = 24 }: { name: IconSource; size?: number }) {
  const lines = outlines.value?.get(name)
  if (lines) return <svg class="lines" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: lines }} />
  return <svg width={size} height={size} viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d={ICONS[name as IconName] ?? name} /></svg>
}
