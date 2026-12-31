import type { ComponentChildren } from 'preact'

/** Every page starts with this: page changes move the focus to its heading. */
export function PageHead({ title, lead, note, children, class: extra = "" }: { class?: string; title: string; /** An arrow back, a picture. */ lead?: ComponentChildren; note?: string; children?: ComponentChildren }) {
  return <header class={`head ${lead && !note ? "with-back " : ""}${extra}`}>{lead}<h1 tabIndex={-1}>{title}</h1>{note && <span class="mut">{note}</span>}{children && <div class="head-acts">{children}</div>}</header>
}
