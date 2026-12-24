/** A new video in a window, for who looks at it before the child gets it. Nothing about it is kept: it is not one's own. */
import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import type { New } from '../../data/wishes'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'

export function LookFirst({ w, picture, children, onClose }: { w: New; picture: string; /** The answers. */ children: ComponentChildren; onClose: () => void }) {
  const [broken, setBroken] = useState(false)
  return (
    <Dialog open broad title={w.title} onClose={onClose}>
      {broken ? <p class="look-film mut" role="alert">This video can not be played here.</p>
        : <video class="look-film" controls autoplay playsInline preload="auto" src={`/media/${w.file.split('/').map(encodeURIComponent).join('/')}`} poster={picture} onError={() => setBroken(true)} />}
      <div class="dlg-acts"><Button kind="text" onClick={onClose}>Not yet</Button>{children}</div>
    </Dialog>
  )
}
