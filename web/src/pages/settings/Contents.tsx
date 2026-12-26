import { rights } from '../../data/me'
import { href } from '../../shell/router'
import { placeOf, said, SECTIONS, type SectionName } from './catalog'
import { msg } from '../../lib/words'

/** The sections of a long page, beside it where there is room. */
export function Contents({ of }: { of: readonly SectionName[] }) {
  const { several, admin } = rights()
  return <nav class="contents" aria-label={msg`On this page`}><h2 aria-hidden="true">{msg`On this page`}</h2><ul>{of.map(at => <li key={at}><a href={href(placeOf(at, several, admin)!)}>{said(SECTIONS[at], several).title}</a></li>)}</ul></nav>
}
