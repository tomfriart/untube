import type { Card } from '../data/me'
import { Face } from '../ui/Face'
import { Figure } from './Figure'
import { ofChild } from './looks'

/** Someone's face; a child is a figure, as on its own hill. */
export const Portrait = ({ who, size }: { who: Card; size: number }) => who.role === 'child'
  ? <span class="as-face" style={{ width: `${size}px`, '--figure': `${Math.round(size * .9)}px` }}><Figure look={ofChild(who)} glad /></span>
  : <Face who={who} size={size} />
