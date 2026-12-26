import { useId } from 'preact/hooks'
import { AddButton, adding } from '../add/AddButton'
import { rejectedCount, shelves } from '../data/library'
import { ChannelLinks, Count, PlaylistLinks, videos } from '../shell/Entries'
import type { Page } from '../shell/pages'
import { PageHead } from '../shell/PageHead'
import { IconButton } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { phone } from '../lib/screen'
import { msg } from '../lib/words'

/** On a phone this holds what the side menu shows on a larger screen. */
export const Library: Page = () => {
  const id = useId()
  return (
    <div class="lib">
      <PageHead title={msg`Library`} />
      <ul>{shelves.value && <li><a class="nv" href="#cinema"><Icon name="movie" /><span class="t1">{msg`Cinema`}</span></a></li>}<li><a class="nv" href="#rejected"><Icon name="archive" /><span class="t1">{msg`Rejected`}</span><Count n={rejectedCount.value} {...videos} /></a></li></ul>
      <section aria-labelledby={`${id}p`}><div class="sec"><h2 id={`${id}p`}>{msg`Playlists`}</h2><IconButton icon="add" label={msg`New playlist`} onClick={() => { adding.value = 'playlist' }} /></div><PlaylistLinks /></section>
      <section aria-labelledby={`${id}c`}><h2 id={`${id}c`}>{msg`Channels`}</h2><ChannelLinks size={40} /></section>
      {phone.value && <AddButton />}
    </div>
  )
}
