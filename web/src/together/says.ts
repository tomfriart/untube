/** What a party says about itself, for whoever reads it. */
import { msg } from '../lib/words'
import { clock } from '../player/logic'
import type { One, State } from './talk'

export const named = (names: string[]) => names.length < 2 ? names[0] ?? '' : msg`${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
export const host = (s: State): One | undefined => s.people.find(p => p.id === s.host)

/** What happened last, or what one can do as long as that says nothing. */
export function happened(s: State): string {
  const by = s.said, own = s.you === s.host, mine = by?.who === s.you, robin = host(s)?.name ?? ''
  const can = own ? msg`Press play when everybody is here` : s.may ? msg`You can pause and jump too` : msg`Only ${robin} can pause and jump`
  if (!by) return can
  switch (by.what) {
    case 'play': return mine ? msg`You pressed play` : msg`${by.name} pressed play`
    case 'pause': return mine ? msg`You pressed pause` : msg`${by.name} pressed pause`
    case 'jump': return mine ? msg`You jumped to ${clock(by.at ?? 0)}` : msg`${by.name} jumped to ${clock(by.at ?? 0)}`
    case 'in': return mine ? can : msg`${by.name} is here`
    case 'out': return msg`${by.name} is gone`
    case 'lost': return msg`${by.name} lost the connection`
    case 'taken': return msg`${by.name} was taken out`
    case 'video': return !own ? msg`${by.name} opened another video` : s.people.length > 1 ? msg`Everybody came along` : can
    case 'looking': return !own && s.looking ? msg`${by.name} is looking for another video` : can
    case 'may': return own ? s.may ? msg`Everybody may pause and jump` : msg`Only you can pause and jump now` : s.may ? can : msg`Only ${robin} can pause and jump now`
  }
}

/** Why there is no more to see. `robin`: the name of the host, where it is known. */
export const ended = (why: 'over' | 'out' | 'full', robin?: string) => why === 'over' ? { title: msg`It is over`, text: robin ? msg`${robin} stopped, or closed the page.` : msg`Whoever shared it stopped, or closed the page.` }
  : why === 'out' ? { title: msg`You were taken out`, text: msg`${robin} did that. The others go on.` } : { title: msg`There is no room any more`, text: msg`You were away for a while, and others took the place.` }
