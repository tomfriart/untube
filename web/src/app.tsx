import { useEffect } from 'preact/hooks'
import { AddDialogs } from './add/AddButton'
import { PaletteKey } from './palette/PaletteKey'
import { ApiKeyDialog } from './shell/ApiKeyDialog'
import { startRouter } from './shell/router'
import { Shell } from './shell/Shell'
import { Confirms } from './ui/Confirm'
import { Toasts } from './ui/Toast'
import { PlaylistDialog } from './video/PlaylistDialog'

export function App() {
  useEffect(startRouter, [])
  return <><Shell /><AddDialogs /><PlaylistDialog /><PaletteKey /><Confirms /><ApiKeyDialog /><Toasts /></>
}
