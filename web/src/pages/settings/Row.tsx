import { signal } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { useId } from 'preact/hooks'
import { rights } from '../../data/me'
import { ITEMS, said, SECTIONS, type ItemName, type SectionName } from './catalog'
import './settings.css'

/** The row or section one was just brought to. */
export const found = signal('')
/** What `#settings/…?at=` looks for. */
const place = (at: string | undefined) => at === undefined ? {} : { 'data-at': at, tabIndex: -1 }
const mark = (at: string | undefined) => at !== undefined && found.value === at ? 'arrived' : ''

export function Section({ name, title = name && said(SECTIONS[name], rights().several).title, lead, note, acts, bare, children }: { /** The rows come with a frame of their own. */ bare?: boolean; /** A picture in front of the title. */ lead?: ComponentChildren; /** From the catalogue; other sections give a title. */ name?: SectionName; title?: string | undefined; note?: string; acts?: ComponentChildren; children: ComponentChildren }) {
  const id = useId()
  return (
    <section aria-labelledby={id} {...place(name)} class={mark(name)}>
      <header class="sect">{lead}<h2 id={id}>{title}</h2>{note && <span class="mut">{note}</span>}{acts && <div class="sect-acts">{acts}</div>}</header>
      {bare ? children : <div class="opts">{children}</div>}
    </section>
  )
}

/** A section without a heading of the catalogue: it says something of its own. */
export const Marked = ({ name, class: extra = '', children }: { name: SectionName; class?: string; children: ComponentChildren }) => <section aria-label={said(SECTIONS[name], rights().several).title} {...place(name)} class={`${extra} ${mark(name)}`}>{children}</section>

interface RowProps { at?: string; /** A picture in front. */ lead?: ComponentChildren; title: string; text?: ComponentChildren; /** A warning about what is chosen now. */ warn?: string; children?: ComponentChildren; /** The control gets a line of its own. */ wide?: boolean }
/** What it is, what it does, and the control. */
export const Row = ({ at, lead, title, text, warn, wide, children }: RowProps) => (
  <div {...place(at)} class={`opt ${wide ? 'full' : ''} ${lead ? 'led' : ''} ${mark(at)}`}>
    {lead}
    <div class="opt-text"><strong>{title}</strong>{text && <p class="mut">{text}</p>}{warn && <p class="bad">{warn}</p>}</div>
    {children}
  </div>
)
/** A row from the catalogue. */
export function Setting({ is, text, title, ...rest }: Omit<RowProps, 'at' | 'title'> & { is: ItemName; /** Called differently than in the catalogue. */ title?: string }) {
  const i = said(ITEMS[is], rights().several)
  return <Row at={is} title={title ?? i.title} text={text ?? i.text} {...rest} />
}
