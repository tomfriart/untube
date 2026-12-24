/** Questions to the admins, by who has to ask first. */
import { bytes, count, duration, onDay } from '../lib/format'
import { me, type Card } from './me'

export interface Question {
  id: number; who: Card; kind: 'channel' | 'video'; subject: string; name: string; url: string; picture: string; made: string
  /** They follow the channel and want its older videos too. */
  older: boolean
  /** Of one video, in seconds. */
  duration: number
  /** How many videos a check would take, whether there are more, and the bytes; null when not known. */
  videos: number | null; newest: boolean; space: number | null; monthly: number | null
  answer: '' | Answer | 'late'; answered: string; by: Card | null
}
export type Answer = 'no' | 'all' | 'new' | 'yes'
export const SAID: Record<Answer, string> = { no: 'no', all: 'all', new: 'only new ones', yes: 'yes' }

/** Who said what, and when. */
export const outcome = (q: Question) => !q.answer || q.answer === 'late' ? 'Nobody answered' : `${!q.by ? 'Somebody' : q.by.id === me.value?.id ? 'You' : q.by.name} said ${SAID[q.answer]}, ${onDay(q.answered)}`

const RARE = 10 * 1024 ** 2
/** What it takes when the answer is yes. What nobody knows is left out. */
export function takes(q: Question): string {
  if (q.kind === 'video') return [q.duration > 0 && duration(q.duration), q.space && `about ${bytes(q.space)}`].filter(Boolean).join(', ')
  if (q.videos === null) return ''
  if (!q.videos) return 'It has no videos that fit the limits here.'
  const all = q.newest ? `The newest ${q.videos.toLocaleString('en')} videos take` : q.videos === 1 ? 'Its only video takes' : `All ${q.videos.toLocaleString('en')} videos take`
  return [q.space ? `${all} about ${bytes(q.space)}.` : `It has ${q.newest ? 'more than ' : ''}${count(q.videos, 'video', 'videos')}.`,
    q.monthly !== null && !q.older && (q.monthly < RARE ? 'New ones are rare.' : `New ones take about ${bytes(q.monthly)} a month.`)].filter(Boolean).join(' ')
}
