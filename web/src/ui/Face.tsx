import type { Card } from '../data/me'
import { shapeOf } from '../lib/shapes'
import { Cut } from './Avatar'

type Who = Pick<Card, 'id' | 'name' | 'shape' | 'tint' | 'photo'> & { role?: Card['role'] }
/** What comes closest to the colour of a child's figure (kids/looks.ts). */
const KIDS = [3, 0, 6, 4, 2, 1, 7, 5]
/** Until somebody chooses, their number gives a shape and a colour; the first eight people all differ. */
export const tintOf = (p: Who) => p.role === 'child' ? KIDS[p.tint % 8]! : (p.shape ? p.tint : p.id * 3) % 8

/** The address of someone's photo. Every photo has another number, so the browser can keep it. */
export const photoOf = (p: Who) => p.photo ? `/api/people/${p.id}/face?${p.photo}` : undefined

/** A person. Decoration only: the name stands next to it. */
export const Face = ({ who, size }: { who: Who; size: number }) => <Cut shape={shapeOf(who.shape, who.id * 3)} tint={tintOf(who)} name={who.name} src={photoOf(who)} size={size} />
