import { online } from '../data/library'
import { refreshNow } from '../data/sync'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { msg } from '../lib/words'

/** Always on the page, so screen readers announce the text when it appears. */
export function OfflineBar() {
  return (
    <div role="status">
      {!online.value && (
        <div class="offline"><Icon name="cloud_off" size={20} /><span>{msg`No connection to UnTube. You see what was loaded before.`}</span><Button kind="tonal" onClick={refreshNow}>{msg`Try again`}</Button></div>
      )}
    </div>
  )
}
