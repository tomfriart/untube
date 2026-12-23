import { signal } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { useId } from 'preact/hooks'
import { ITEMS, SECTIONS, type Item, type ItemName, type SectionName } from './catalog'

/** The row or section one was just brought to. */
export const found = signal('')
/** What `#settings/…?at=` looks for. */
const place = (at: string | undefined) => at === undefined ? {} : { 'data-at': at, tabIndex: -1 }
const mark = (at: string | undefined) => at !== undefined && found.value === at ? 'arrived' : ''

export function Section({ name, note, acts, children }: { name: SectionName; note?: string; acts?: ComponentChildren; children: ComponentChildren }) {
  const id = useId()
  return (
    <section aria-labelledby={id} {...place(name)} class={mark(name)}>
      <header class="sect"><h2 id={id}>{SECTIONS[name].title}</h2>{note && <span class="mut">{note}</span>}{acts && <div class="sect-acts">{acts}</div>}</header>
      <div class="opts">{children}</div>
    </section>
  )
}

interface RowProps { at?: string; title: string; text?: ComponentChildren; /** A warning about what is chosen now. */ warn?: string; children?: ComponentChildren; /** The control gets a line of its own. */ wide?: boolean }
/** What it is, what it does, and the control. */
export const Row = ({ at, title, text, warn, wide, children }: RowProps) => (
  <div {...place(at)} class={`opt ${wide ? 'full' : ''} ${mark(at)}`}>
    <div class="opt-text"><strong>{title}</strong>{text && <p class="mut">{text}</p>}{warn && <p class="bad">{warn}</p>}</div>
    {children}
  </div>
)
/** A row from the catalogue. */
export const Setting = ({ is, text, ...rest }: Omit<RowProps, 'at' | 'title'> & { is: ItemName }) => <Row at={is} title={ITEMS[is].title} text={text ?? (ITEMS[is] as Item).text} {...rest} />
