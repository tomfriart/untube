import type { ComponentChildren } from 'preact'
import { useId, useLayoutEffect, useRef } from 'preact/hooks'
import { Icon, type IconSource } from './Icon'

interface Props {
  open: boolean; title: string; onClose: () => void; children: ComponentChildren
  /** Room for a list. */
  broad?: boolean
  /** No heading of its own: `title` is only its name. */
  bare?: boolean
  /** For a question or a message: a mark on top and everything centred. */
  icon?: IconSource; danger?: boolean
}

export function Dialog(props: Props) { return props.open ? <OpenDialog {...props} /> : null }

function OpenDialog({ title, onClose, children, broad, bare, icon, danger }: Props) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useLayoutEffect(() => {
    const before = document.activeElement as HTMLElement | null, d = ref.current!
    if (d.showModal) d.showModal(); else d.setAttribute('open', '')
    d.querySelector<HTMLElement>('[data-first]')?.focus()
    return () => { if (d.open && d.close) d.close(); if (before?.isConnected) before.focus() }
  }, [])
  return (
    <dialog ref={ref} class={`dlg ${broad ? 'broad' : ''}`} {...(bare ? { 'aria-label': title } : { 'aria-labelledby': id })} onCancel={e => { e.preventDefault(); onClose() }}
      onClick={e => { if (e.target === ref.current) onClose() }}>
      <div class={`dlg-in ${icon ? 'asks-you' : ''}`}>{icon && <span class={`dlg-mark ${danger ? 'bad' : ''}`}><Icon name={icon} size={32} /></span>}{!bare && <h2 id={id}>{title}</h2>}{children}</div>
    </dialog>
  )
}
