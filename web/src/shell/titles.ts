import { channels, playlists, shelfName } from '../data/library'
import { watching } from '../data/list'
import { me } from '../data/me'
import { direct } from '../direct/open'
import type { Route } from './router'
import { msg } from '../lib/words'

/** The heading of a page, also used for the browser tab. */
export function titleOf(r: Route): string {
  switch (r.page) {
    case 'dashboard': return msg`Dashboard`
    case 'rejected': return msg`Rejected`
    case 'cinema': return msg`Cinema`
    case 'films': return r.all === undefined ? msg`Films` : msg`All films`
    case 'series': return r.all === undefined ? msg`Series` : msg`All series`
    case 'folder': return shelfName(r.folder)
    case 'later': return msg`Watch Later`
    case 'library': return msg`Library`
    case 'settings': return msg`Settings`
    case 'admin': return msg`Admin`
    case 'child': return r.videos ? msg`Single videos` : me.value?.children?.find(c => String(c.id) === r.id)?.name ?? msg`Kids profile`
    case 'watch': return watching.value?.id === r.id ? watching.value.title : msg`Video`
    case 'youtube': return (direct.value?.id === r.id && direct.value.title) || msg`Video`
    case 'together': return msg`Watching together`
    case 'playlist': return playlists.value.find(p => p.id === r.id)?.name || msg`Playlist`
    case 'browse': case 'feed': return r.channel ? channels.value.find(c => c.id === r.channel)?.name || msg`Channel` : msg`Feed`
  }
}
