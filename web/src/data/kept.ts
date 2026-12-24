/** Asks before something leaves one's list, and says what happens to its file. Loaded only once people sign in: alone a file is simply deleted. */
import { api } from '../lib/api'
import { count } from '../lib/format'
import { confirm } from '../ui/Confirm'
import type { Channel, Video } from './types'

/** `others`: somebody else has it too, for a channel how many videos. `days`: how long the bin keeps a file; 0 is not at all. */
interface Kept<T> { others: T; days: number }
const after = (days: number) => `after ${count(days, 'day', 'days')}`

/** False: no, not after all. `there`: afterwards it can be taken back without a download. */
export async function askForVideo(v: Pick<Video, 'id' | 'title'>): Promise<false | { there: boolean }> {
  const { others, days } = await api<Kept<boolean>>(`/api/videos/${encodeURIComponent(v.id)}/kept`)
  const text = others ? 'Someone else still has this video, so the file stays. You can take it back at any time, without a download.'
    : days ? `Nobody else has this video. Its file goes to the bin and is deleted ${after(days)}. Until then you can take it back without a download.`
    : 'The video file is deleted from disk.'
  return await confirm({ title: 'Remove from your videos?', text: `${v.title}\n${text}`, action: 'Remove', danger: true }) && { there: others || days > 0 }
}

function fate(videos: number, { others, days }: Kept<number>): string {
  if (!videos) return 'You have no videos of it. UnTube stops looking for new ones for you.'
  const one = videos === 1, its = `its ${count(videos, 'video', 'videos')}`, back = `adding the channel again brings ${one ? 'it' : 'them'} back without a download.`
  if (others && others < videos) return `Someone else still has ${others.toLocaleString('en')} of ${its}, so those files stay. The others ${days ? `go to the bin and are deleted ${after(days)}` : 'are deleted from disk'}.`
  if (others) return `Someone else still has ${its}, so the ${one ? 'file stays' : 'files stay'}. A${back.slice(1)}`
  if (!days) return `I${its.slice(1)} ${one ? 'is' : 'are'} deleted from disk.`
  return `Nobody else has ${its}. ${one ? 'Its file goes' : 'Their files go'} to the bin and ${one ? 'is' : 'are'} deleted ${after(days)}. Until then, ${back}`
}
export async function askForChannel(c: Channel) {
  const { videos, ...kept } = await api<Kept<number> & { videos: number }>(`/api/channels/${encodeURIComponent(c.id)}/kept`)
  return confirm({ title: 'Remove channel?', text: `${c.name || c.id}\n${fate(videos, kept)}`, ...(videos > 0 && { option: 'Keep its videos, under Uncategorized' }), action: 'Remove channel', danger: true })
}
