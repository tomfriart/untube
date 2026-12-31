import { useComputed } from '@preact/signals'
import { cancelDownload } from '../data/actions'
import type { Download } from '../data/types'
import { useGlide } from '../lib/glide'
import { CARD, pictureUrl, sized } from '../lib/images'
import { Avatar } from '../ui/Avatar'
import { IconButton } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Ring } from '../ui/Progress'
import { Length } from './Card'
import { msg } from '../lib/words'

const STAGE: Record<Download['status'], string> = { queued: msg`Waiting`, starting: msg`Starting`, checking: msg`Checking`, downloading: msg`Downloading`, processing: msg`Finishing up`, cancelling: msg`Stopping` }
const left = (s: number) => s >= 3600 ? msg`${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min left` : s >= 60 ? msg`${Math.round(s / 60)} min left` : msg`${Math.round(s)} s left`

/** A video that is being downloaded, in the place where its card will be. */
export function DownloadCard({ d }: { d: Download }) {
  const done = d.status === 'processing' ? 100 : d.progress || 0, at = useGlide(done), text = useComputed(() => `${Math.round(at.value)}%`), full = useComputed(() => at.value > 99.5)
  // Asking YouTube and putting the file together take longer than most downloads, and cannot be counted.
  const starts = d.status === 'starting' || d.status === 'checking', ends = d.status === 'processing' && full.value
  const stage = d.status === 'processing' && !ends ? STAGE.downloading : STAGE[d.status] ?? STAGE.downloading
  return (
    <li class="card loading">
      <div class="th">
        {d.thumbnail && <img loading="lazy" src={sized(pictureUrl(d.thumbnail), CARD)} alt="" onError={e => { e.currentTarget.style.visibility = 'hidden' }} />}
        <div class="going"><span class="pct"><Ring value={done} at={at} busy={starts ? 'asks' : ends && 'ends'} size={64} label={msg`Download of ${d.title}`} />{d.status === 'queued' ? <Icon name="schedule" size={22} /> : !starts && <b>{text}</b>}</span>
          {d.speed > 0 && <span>{(d.speed / 1048576).toFixed(1)}{' '}{msg`MB/s`}</span>}</div>
        <Length s={d.duration} />
      </div>
      <Avatar id={d.channel_id} name={d.channel_name || d.title} size={36} />
      <div class="info"><span class="ti">{d.title}</span><span class="by t1">{d.channel_name}</span><span class="facts t1">{stage}{d.status === 'downloading' && d.eta > 0 && `, ${left(d.eta)}`}</span></div>
      {d.status !== 'cancelling' && <IconButton icon="close" label={msg`Stop the download of ${d.title}`} onClick={() => { void cancelDownload(d.id) }} />}
    </li>
  )
}
