import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import type { Card } from '../data/me'
import { Face } from '../ui/Face'
import './door.css'

/** The heading of a page of the door. It gets the focus, so that a screen reader starts there. */
export function Title({ children }: { children: ComponentChildren }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => ref.current!.focus(), [])
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>
}
/** Whom the page is about, with what belongs right below. */
export const Person = ({ who, title = who.name, children }: { who: Card; title?: string; children?: ComponentChildren }) => <div class="pin-who"><span class="halo" data-who={who.id}><Face who={who} size={88} /></span><Title key={title}>{title}</Title>{children}</div>
