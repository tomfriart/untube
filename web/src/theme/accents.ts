/** Names shared by the app and the colour maths. Keep this file free of imports. */
export const ACCENTS = ['blue', 'red', 'teal', 'amber', 'violet', 'green', 'pink', 'none'] as const
export type Accent = typeof ACCENTS[number]
export type AccentChoice = Accent | 'custom'

export const ROLES = {
  p: 'primary', op: 'onPrimary', pc: 'primaryContainer', opc: 'onPrimaryContainer',
  s: 'secondary', os: 'onSecondary', sc: 'secondaryContainer', osc: 'onSecondaryContainer',
  t: 'tertiary', ot: 'onTertiary', tc: 'tertiaryContainer', otc: 'onTertiaryContainer',
  e: 'error', ec: 'errorContainer', oec: 'onErrorContainer',
  sf: 'surface', on: 'onSurface', ov: 'onSurfaceVariant',
  c0: 'surfaceContainerLowest', c1: 'surfaceContainerLow', c2: 'surfaceContainer',
  c3: 'surfaceContainerHigh', c4: 'surfaceContainerHighest',
  ol: 'outline', ob: 'outlineVariant', inv: 'inverseSurface', oinv: 'inverseOnSurface',
} as const
export type Role = keyof typeof ROLES
export type Tokens = Record<Role, string>
