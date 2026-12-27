/** A video in a window, for who looks after a child. Nothing about it is kept: not for the child, and not for who looks. */
import type { ComponentChildren, ComponentProps } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { msg } from '../../lib/words'
import type { LookFilm } from './LookFilm'
import './child.css'

export interface Look { title: string; /** Below the folder with videos. */ file?: string; /** One of Cinema. */ film?: string; /** One of YouTube, that is not here. */ tube?: string; picture: string }

export function LookFirst({ v, close = msg`Close`, children, onClose }: { v: Look; /** What the button says that only closes it. */ close?: string; /** The answers. */ children?: ComponentChildren; onClose: () => void }) {
  // Why it does not play, and where its file is after all.
  const [broken, setBroken] = useState<string>(), [here, setHere] = useState(''), file = v.file || here
  return (
    <Dialog open broad title={v.title} onClose={onClose}>
      {broken !== undefined ? <p class="look-film mut" role="alert">{broken || msg`This video can not be played here.`}</p>
        : v.film || (v.tube && !file) ? <InPlayer film={v.film} tube={v.tube} onBroken={setBroken} onFile={setHere} />
          : <video class="look-film" controls autoplay playsInline preload="auto" src={`/media/${file.split('/').map(encodeURIComponent).join('/')}`} poster={v.picture} onError={() => setBroken('')} />}
      <div class="dlg-acts"><Button kind="text" onClick={onClose}>{close}</Button>{children}</div>
    </Dialog>
  )
}
/** The player of UnTube is only fetched for who needs it. */
function InPlayer(props: Omit<ComponentProps<typeof LookFilm>, 'wait'>) {
  const [got, setGot] = useState<typeof import('./LookFilm')>(), wait = <p class="look-film mut wait" role="status">{props.tube ? msg`Asking YouTube for this video. This can take a few seconds.` : msg`Loading`}</p>
  useEffect(() => { void import('./LookFilm').then(setGot, () => props.onBroken('')) }, [])
  return got ? <got.LookFilm {...props} wait={wait} /> : wait
}

/** The window for a list: what opens it, and the window itself. `more`: what else one can do with the video. */
export function useLook<T>(of: (v: T) => Look, more?: (v: T, close: () => void) => ComponentChildren) {
  const [open, setOpen] = useState<{ v: T }>(), close = () => setOpen(undefined)
  return { look: (v: T) => setOpen({ v }), box: open && <LookFirst v={of(open.v)} onClose={close}>{more?.(open.v, close)}</LookFirst> }
}
