import type { ComponentChildren } from 'preact'
import { channelById } from '../../data/library'
import type { VideoDetails } from '../../data/types'
import { count, day, views } from '../../lib/format'
import { Avatar } from '../../ui/Avatar'
import { msg } from '../../lib/words'

/** A line ends between two of these, never within one. */
const whole = (text: string) => text.replaceAll(' ', '\u00a0')

/** Of which channel a video is, how often it was seen, and beside it what one can do with it. */
export function By({ v, to, children }: { v: Pick<VideoDetails, 'channel_id' | 'channel_name' | 'view_count' | 'upload_date'> & { like_count?: number | undefined }; /** The page of its channel. */ to?: string | undefined; children?: ComponentChildren }) {
  const c = channelById.value.get(v.channel_id), who = <>
    <Avatar id={v.channel_id} name={v.channel_name} size={44} {...(c && { src: c.thumbnail })} />
    <span><b class="t1">{v.channel_name || msg`Uncategorized`}</b><span class="mut">{[views(v.view_count), day(v.upload_date), !!v.like_count && count(v.like_count, msg`like`, msg`likes`)].map(t => t && whole(t)).filter(Boolean).join(', ')}</span></span>
  </>
  return <div class="w-by">{to ? <a class="w-ch" href={to}>{who}</a> : <div class="w-ch">{who}</div>}{children}</div>
}
