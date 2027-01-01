import type { ComponentChildren, RefObject } from 'preact'
import { useId, useLayoutEffect, useRef } from 'preact/hooks'
import { over } from '../lib/roof'
import { Icon, type IconSource } from './Icon'

interface Props {
  open: boolean; title: string; onClose: () => void; children: ComponentChildren
  /** Room for a list. */
  broad?: boolean
  /** Comes from below, as wide as the screen: for a phone. */
  sheet?: boolean
  /** No heading of its own: `title` is only its name. */
  bare?: boolean
  /** For a question or a message: a mark on top and everything centred. */
  icon?: IconSource; danger?: boolean
  /** A tap beside it does not close it: what it shows does not come back. */
  firm?: boolean
}

/** Opens a dialog over everything while its component is shown, and gives the focus back afterwards. */
export function useModal(ref: RefObject<HTMLDialogElement | null>) {
  useLayoutEffect(() => {
    const before = document.activeElement as HTMLElement | null, d = ref.current!
    if (d.showModal) over(() => d.showModal()); else d.setAttribute('open', '')
    d.querySelector<HTMLElement>('[data-first]')?.focus()
    return () => { if (d.open && d.close) d.close(); if (before?.isConnected) before.focus() }
  }, [])
}

export function Dialog(props: Props) { return props.open ? <OpenDialog {...props} /> : null }

function OpenDialog({ title, onClose, children, broad, sheet, bare, icon, danger, firm }: Props) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useModal(ref)
  return (
    <dialog ref={ref} class={`dlg ${broad ? 'broad' : ''} ${sheet ? 'sheet' : ''}`} {...(bare ? { 'aria-label': title } : { 'aria-labelledby': id })} onCancel={e => { e.preventDefault(); onClose() }}
      onClick={e => { if (!firm && e.target === ref.current) onClose() }}>
      <div class={`dlg-in ${icon ? 'asks-you' : ''}`}>{icon && <span class={`dlg-mark ${danger ? 'bad' : ''}`}><Icon name={icon} size={32} /></span>}{!bare && <h2 id={id}>{title}</h2>}{children}</div>
    </dialog>
  )
}
