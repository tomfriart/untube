/** The lists of playlists and channels, used by the side menu and the Library page. */
import { loaded, newCounts, playlists, sortedChannels } from '../data/library'
import { Avatar } from '../ui/Avatar'
import { Icon } from '../ui/Icon'
import { href, route } from './router'

/** A number with the word a screen reader needs. */
export function Count({ n, word, few }: { n: number; word: string; few?: string }) {
  return n > 0 ? <> <span class="ct">{n.toLocaleString('en')} <span class="sr">{n === 1 && few ? few : word}</span></span></> : null
}
export const videos = { word: 'videos', few: 'video' }
const here = (on: boolean) => on ? 'page' as const : undefined

export function PlaylistLinks() {
  const r = route.value
  if (!playlists.value.length) return <p class="none">{loaded.value ? 'No playlists yet' : 'Loading'}</p>
  return <ul>{playlists.value.map(p => (
    <li key={p.id}><a class="nv" href={href({ page: 'playlist', id: p.id })} title={p.name || p.id} aria-current={here(r.page === 'playlist' && r.id === p.id)}>
      <Icon name="queue_music" /><span class="t1">{p.name || p.id}</span><Count n={p.video_count} {...videos} />
    </a></li>
  ))}</ul>
}

export function ChannelLinks({ size = 32 }: { size?: number }) {
  const r = route.value
  if (!sortedChannels.value.length) return <p class="none">{loaded.value ? 'No channels yet' : 'Loading'}</p>
  return <ul>{sortedChannels.value.map(c => {
    const name = c.name || c.id
    return (
      <li key={c.id}><a class={`nv ch ${c.enabled ? '' : 'off'}`} href={href({ page: 'feed', channel: c.id })} title={name} aria-current={here(r.page === 'feed' && r.channel === c.id)}>
        <Avatar id={c.id} name={name} src={c.thumbnail} size={size} /><span class="t1">{name}</span>
        <Count n={newCounts.value[c.id] ?? 0} word="new" />{!c.enabled && <> <span class="paused">paused</span></>}
      </a></li>
    )
  })}</ul>
}
