import { signal } from '@preact/signals'
import type { ComponentChildren, ComponentType } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { IconButton } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { toast } from '../ui/Toast'
import { msg } from '../lib/words'

/** What is being added; 'choose' asks which of the first two. */
export const adding = signal<'' | 'choose' | 'channel' | 'video' | 'playlist'>('')

/** Asks what is to be added: beside the heading it is given, as for a new playlist, or alone in the header of the feed on a phone. */
export function AddButton({ heading }: { heading?: ComponentChildren }) {
  const label = msg`Add a channel or a video`, ask = () => { adding.value = 'choose' }
  return heading ? <div class="sec">{heading}<IconButton icon="add" label={label} onClick={ask} /></div> : <button type="button" class="add" aria-label={label} onClick={ask}><Icon name="add" /></button>
}

/** The dialogs are fetched when one is first opened. */
export function AddDialogs() {
  const [Dialogs, setDialogs] = useState<{ C: ComponentType } | null>(null), open = !!adding.value
  useEffect(() => {
    if (open && !Dialogs) import('./AddDialog').then(m => setDialogs({ C: m.AddDialog }), () => { adding.value = ''; toast(msg`Could not open this. Check the connection to UnTube.`, { kind: 'error' }) })
  }, [open])
  return open && Dialogs ? <Dialogs.C /> : null
}
