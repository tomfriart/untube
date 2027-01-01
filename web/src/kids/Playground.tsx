import type { ComponentChildren } from 'preact'
import { COATS, dress } from '../door/coat'
import { Scatter } from '../door/Scatter'
import type { Thing } from '../door/scatter'
import type { Me } from '../data/me'
import { Roof } from '../shell/Roof'
import { Figure } from './Figure'
import { nth } from './looks'
import { hill } from './state'

/** From this size on some of the things have eyes. */
const GROWN = 52

/** A page away from the hill, with the background of the sign-in page: here some of what lies there is alive, and at night it sleeps. In the older look it is always dark, as the rest there. */
export function Playground({ who, page, kind = '', children }: { who: Me | null; page: string; kind?: string; children: ComponentChildren }) {
  const night = hill.value?.time.part === 'night', coat = COATS.violet[night || hill.value?.look === 'older' ? 'dark' : 'light']
  const alive = (t: Thing) => t.size >= GROWN && t.id % 3 !== 2 ? <Figure look={nth(t.id, who)} mood={night ? 'asleep' : 'awake'} glad={!night && t.id % 2 === 0} /> : undefined
  return <div class={`own-page coat ${kind}`} style={dress(coat)}><Roof sheet of={coat.sf} /><Scatter calm page={page} coat={coat} alive={alive} />{children}</div>
}
