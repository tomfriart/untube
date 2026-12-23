import type { ComponentChildren } from 'preact'

/** Every page starts with this: page changes move the focus to its heading. */
export function PageHead({ title, note, children, class: extra = "" }: { class?: string; title: string; note?: string; children?: ComponentChildren }) {
  return <header class={`head ${extra}`}><h1 tabIndex={-1}>{title}</h1>{note && <span class="mut">{note}</span>}{children && <div class="head-acts">{children}</div>}</header>
}
