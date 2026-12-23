import { ICONS, type IconName } from './icons'

export type { IconName }
/** The name of an icon, or the outline of one that only its own page needs. */
export type IconSource = IconName | `M${string}` | `m${string}`

/** Decoration only: the element around it carries the name. */
export function Icon({ name, size = 24 }: { name: IconSource; size?: number }) {
  return <svg width={size} height={size} viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d={ICONS[name as IconName] ?? name} /></svg>
}
