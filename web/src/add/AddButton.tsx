import { signal } from '@preact/signals'
import type { ComponentChildren, ComponentType } from 'preact'
import { useEffect, useId, useRef, useState } from 'preact/hooks'
import { route } from '../shell/router'
import { Icon } from '../ui/Icon'
import { toast } from '../ui/Toast'
import { msg } from '../lib/words'

/** What is being added. */
export const adding = signal<'' | 'channel' | 'video' | 'playlist'>('')

/** Opens to its two choices. In the menu it stands beside the heading it is given,
    on a phone in the header of the feed, where its choices open over the page. */
export function AddButton({ heading }: { heading?: ComponentChildren }) {
  const top = !heading
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), id = useId(), here = route.value
  useEffect(() => setOpen(false), [here])
  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  const choose = (what: 'channel' | 'video') => { setOpen(false); box.current?.querySelector<HTMLElement>('.add')?.focus(); adding.value = what }
  const keys = (e: KeyboardEvent) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); box.current?.querySelector<HTMLElement>('.add')?.focus() } }
  const button = <button type="button" class="add" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={top ? msg`Add` : undefined} onClick={() => setOpen(!open)}><Icon name="add" />{!top && <span class="t1">{msg`Add`}</span>}</button>
  return (
    <div class={top ? 'add-top' : ''} ref={box} onKeyDown={keys}>
      {/* Keeps a tap beside the choices from opening what lies under it. */}
      {top && open && <div class="shade" onClick={() => setOpen(false)} />}
      {top ? button : <div class="sec">{heading}{button}</div>}
      {open && <div class="add-to" id={id} role="group" aria-label={msg`What to add`}>
        <button type="button" onClick={() => choose('channel')}><Icon name="subscriptions" />{msg`Channel`}</button>
        <button type="button" onClick={() => choose('video')}><Icon name="link" />{msg`Video by URL`}</button>
      </div>}
    </div>
  )
}

/** The dialogs are fetched when one is first opened. */
export function AddDialogs() {
  const [Dialogs, setDialogs] = useState<{ C: ComponentType } | null>(null), open = !!adding.value
  useEffect(() => {
    if (open && !Dialogs) import('./AddDialog').then(m => setDialogs({ C: m.AddDialog }), () => { adding.value = ''; toast(msg`Could not open this. Check the connection to UnTube.`, { kind: 'error' }) })
  }, [open])
  return open && Dialogs ? <Dialogs.C /> : null
}
