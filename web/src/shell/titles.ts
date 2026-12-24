import { channels, playlists } from '../data/library'
import { watching } from '../data/list'
import { me } from '../data/me'
import type { Route } from './router'

/** The heading of a page, also used for the browser tab. */
export function titleOf(r: Route): string {
  switch (r.page) {
    case 'dashboard': return 'Dashboard'
    case 'rejected': return 'Rejected'
    case 'later': return 'Watch Later'
    case 'library': return 'Library'
    case 'settings': return 'Settings'
    case 'admin': return 'Admin'
    case 'child': return r.videos ? 'Single videos' : me.value?.children?.find(c => String(c.id) === r.id)?.name ?? 'Kids profile'
    case 'watch': return watching.value?.id === r.id ? watching.value.title : 'Video'
    case 'playlist': return playlists.value.find(p => p.id === r.id)?.name || 'Playlist'
    case 'browse': case 'feed': return r.channel ? channels.value.find(c => c.id === r.channel)?.name || 'Channel' : 'Feed'
  }
}
