import type { ComponentChildren } from 'preact'
import { phone } from '../lib/screen'
import { msg } from '../lib/words'
import { IconButton } from '../ui/Button'
import { from, up, type Route } from './router'

/** To where one came from, or else to the page above this one. For a phone: beside the side menu no page needs it. */
export const back = (above: Route) => phone.value && <IconButton class="to-list" icon="arrow_back" label={msg`Back`} onClick={() => up(from() ?? above)} />

/** Every page starts with this: page changes move the focus to its heading. */
export function PageHead({ title, lead, note, children, class: extra = "" }: { class?: string; title: string; /** An arrow back, a picture. */ lead?: ComponentChildren; note?: string; children?: ComponentChildren }) {
  const name = <h1 tabIndex={-1}>{title}</h1>, more = note && <span class="mut">{note}</span>, arrow = lead && (!note || phone.value)
  return <header class={`head ${arrow ? "with-back " : ""}${extra}`}>{lead}{arrow && more ? <div class="named">{name}{more}</div> : <>{name}{more}</>}{children && <div class="head-acts">{children}</div>}</header>
}
