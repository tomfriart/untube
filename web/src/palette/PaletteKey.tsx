import { useSignal } from '@preact/signals'
import type { ComponentType } from 'preact'
import { useEffect, useState } from 'preact/hooks'

/** Ctrl K or Cmd K opens the palette, which is fetched the first time. */
export function PaletteKey() {
  // A signal, so the key always knows the latest state, also right after a change.
  const open = useSignal(false), [Palette, setPalette] = useState<ComponentType<{ onClose: () => void }>>()
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
      e.preventDefault()
      if (open.peek()) { open.value = false; return }
      // Not on top of another dialog: that one would have to be answered first.
      if (document.querySelector('dialog[open]')) return
      open.value = true
      import('./Palette').then(m => setPalette(() => m.Palette), () => { open.value = false })
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  return open.value && Palette ? <Palette onClose={() => { open.value = false }} /> : null
}
