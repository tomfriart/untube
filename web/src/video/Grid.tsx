import type { ComponentChildren } from 'preact'
import { settings } from '../data/library'
import { msg } from '../lib/words'

/** A list of cards in the size, spacing and style chosen in the settings. */
export function Grid({ label, children }: { label: string; children: ComponentChildren }) {
  const s = settings.value
  return <ul class={`cards ${s.view_mode === 'list' ? 'rows' : ''} size-${s.thumbnail_size ?? 'medium'} gap-${s.card_density ?? 'comfortable'} seen-${s.watched_style ?? 'dim'}`} aria-label={label}>{children}</ul>
}
/** Stands in for cards that are on their way. */
export const Waiting = ({ n = 8 }: { n?: number }) => <Grid label={msg`Loading`}>{Array.from({ length: n }, (_, i) => <li key={i} class="card wait" aria-hidden="true"><div class="th" /><i class="av" /><div class="info"><i /><i /></div></li>)}</Grid>
