import { useId } from 'preact/hooks'
import { AddButton, adding } from '../add/AddButton'
import { rejectedCount } from '../data/library'
import { ChannelLinks, Count, PlaylistLinks, videos } from '../shell/Entries'
import type { Page } from '../shell/pages'
import { PageHead } from '../shell/PageHead'
import { IconButton } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { phone } from '../lib/screen'

/** On a phone this holds what the side menu shows on a larger screen. */
export const Library: Page = () => {
  const id = useId()
  return (
    <div class="lib">
      <PageHead title="Library" />
      <ul><li><a class="nv" href="#rejected"><Icon name="archive" /><span class="t1">Rejected</span><Count n={rejectedCount.value} {...videos} /></a></li></ul>
      <section aria-labelledby={`${id}p`}><div class="sec"><h2 id={`${id}p`}>Playlists</h2><IconButton icon="add" label="New playlist" onClick={() => { adding.value = 'playlist' }} /></div><PlaylistLinks /></section>
      <section aria-labelledby={`${id}c`}><h2 id={`${id}c`}>Channels</h2><ChannelLinks size={40} /></section>
      {phone.value && <AddButton />}
    </div>
  )
}
