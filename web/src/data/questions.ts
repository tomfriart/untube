/** Questions to the admins, by who has to ask first. */
import { bytes, count, duration, onDay } from '../lib/format'
import { me, type Card } from './me'
import { msg, NUMBERS } from '../lib/words'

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
export const SAID: Record<Answer, string> = { no: msg`no`, all: msg`all`, new: msg`only new ones`, yes: msg`yes` }

/** Who said what, and when. */
export const outcome = (q: Question) => !q.answer || q.answer === 'late' ? msg`Nobody answered` : msg`${!q.by ? msg`Somebody` : q.by.id === me.value?.id ? msg`You` : q.by.name} said ${SAID[q.answer]}, ${onDay(q.answered)}`

const RARE = 10 * 1024 ** 2
/** What it takes when the answer is yes. What nobody knows is left out. */
export function takes(q: Question): string {
  if (q.kind === 'video') return [q.duration > 0 && duration(q.duration), q.space && msg`about ${bytes(q.space)}`].filter(Boolean).join(', ')
  if (q.videos === null) return ''
  if (!q.videos) return msg`It has no videos that fit the limits here.`
  const all = q.newest ? msg`The newest ${q.videos.toLocaleString(NUMBERS)} videos take` : q.videos === 1 ? msg`Its only video takes` : msg`All ${q.videos.toLocaleString(NUMBERS)} videos take`
  return [q.space ? msg`${all} about ${bytes(q.space)}.` : msg`It has ${q.newest ? msg`more than ` : ''}${count(q.videos, msg`video`, msg`videos`)}.`,
    q.monthly !== null && !q.older && (q.monthly < RARE ? msg`New ones are rare.` : msg`New ones take about ${bytes(q.monthly)} a month.`)].filter(Boolean).join(' ')
}
