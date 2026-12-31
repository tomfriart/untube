import { useEffect } from 'preact/hooks'
import { AddDialogs } from './add/AddButton'
import { choosing, sending } from './data/actions'
import { wishCounts } from './data/library'
import { door, me, startMe } from './data/me'
import { backFromProof } from './data/there'
import { needsProof, proved } from './lib/api'
import { PaletteKey } from './palette/PaletteKey'
import { ApiKeyDialog } from './shell/ApiKeyDialog'
import { Later } from './shell/Later'
import { loadAsking, loadBar, loadDoor, loadKids, loadPlaylists, loadProve, loadSend, loadShare } from './shell/rest'
import { startRouter } from './shell/router'
import { NotOpened, Shell } from './shell/Shell'
import { party, planning } from './together/now'
import { Confirms } from './ui/Confirm'
import { toast, Toasts } from './ui/Toast'
import { msg } from './lib/words'

const NotAsked = () => { useEffect(() => proved(false), []); return null }
const NotThere = () => { useEffect(() => { choosing.value = sending.value = planning.value = null; toast(msg`Could not open this. Check the connection to UnTube.`, { kind: 'error' }) }, []); return null }

const Nothing = () => null

export function App() {
  useEffect(startRouter, [])
  useEffect(startMe, [])
  useEffect(() => { if (!door.peek()) backFromProof() }, [])
  // Nobody is here any more who could share something.
  useEffect(() => { if (door.value) party.peek()?.leave() }, [door.value])
  if (door.value) return <><Later key="door" from={loadDoor} or={NotOpened} /><Toasts /></>
  if (me.value?.role === 'child') return <Later key="kids" from={loadKids} or={NotOpened} />
  const waits = Object.keys(wishCounts.value).length
  return <><Shell /><AddDialogs />{choosing.value && <Later key="choose" from={loadPlaylists} or={NotThere} />}<PaletteKey /><Confirms /><ApiKeyDialog />{needsProof.value && <Later from={loadProve} or={NotAsked} />}{sending.value && <Later key="send" from={loadSend} or={NotThere} />}{planning.value && <Later key="share" from={loadShare} or={NotThere} />}<Toasts>{party.value && <Later key="party" from={loadBar} or={Nothing} />}{!!waits && <Later key="asking" from={loadAsking} or={Nothing} />}</Toasts></>
}
