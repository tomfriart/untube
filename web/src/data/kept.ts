/** Asks before something leaves one's list, and says what happens to its file. Loaded only once people sign in: alone a file is simply deleted. */
import { api } from '../lib/api'
import { count, num } from '../lib/format'
import { confirm } from '../ui/Confirm'
import type { Channel, Video } from './types'
import { msg } from '../lib/words'

/** `others`: somebody else has it too, for a channel how many videos. `days`: how long the bin keeps a file; 0 is not at all. */
interface Kept<T> { others: T; days: number }
const after = (days: number) => msg`after ${count(days, msg`day`, msg`days`)}`

/** False: no, not after all. `there`: afterwards it can be taken back without a download. */
export async function askForVideo(v: Pick<Video, 'id' | 'title'>): Promise<false | { there: boolean }> {
  const { others, days } = await api<Kept<boolean>>(`/api/videos/${encodeURIComponent(v.id)}/kept`)
  const text = others ? msg`Someone else still has this video, so the file stays. You can take it back at any time, without a download.`
    : days ? msg`Nobody else has this video. Its file goes to the bin and is deleted ${after(days)}. Until then you can take it back without a download.`
    : msg`The video file is deleted from disk.`
  return await confirm({ title: msg`Remove from your videos?`, text: `${v.title}\n${text}`, action: msg`Remove`, danger: true }) && { there: others || days > 0 }
}

function fate(videos: number, { others, days }: Kept<number>): string {
  if (!videos) return msg`You have no videos of it. UnTube stops looking for new ones for you.`
  const one = videos === 1, its = count(videos, msg`video`, msg`videos`)
  if (others && others < videos) return days ? msg`Someone else still has ${num(others)} of its ${its}, so those files stay. The others go to the bin and are deleted ${after(days)}.` : msg`Someone else still has ${num(others)} of its ${its}, so those files stay. The others are deleted from disk.`
  if (others) return one ? msg`Someone else still has its ${its}, so the file stays. Adding the channel again brings it back without a download.` : msg`Someone else still has its ${its}, so the files stay. Adding the channel again brings them back without a download.`
  if (!days) return one ? msg`Its ${its} is deleted from disk.` : msg`Its ${its} are deleted from disk.`
  return one ? msg`Nobody else has its ${its}. Its file goes to the bin and is deleted ${after(days)}. Until then, adding the channel again brings it back without a download.`
    : msg`Nobody else has its ${its}. Their files go to the bin and are deleted ${after(days)}. Until then, adding the channel again brings them back without a download.`
}
export async function askForChannel(c: Channel) {
  const { videos, ...kept } = await api<Kept<number> & { videos: number }>(`/api/channels/${encodeURIComponent(c.id)}/kept`)
  return confirm({ title: msg`Remove channel?`, text: `${c.name || c.id}\n${fate(videos, kept)}`, ...(videos > 0 && { option: msg`Keep its videos, under Uncategorized` }), action: msg`Remove channel`, danger: true })
}
