/** What children ask who looks after them: more time, or something to see. */
import type { Subject } from '../kids/subjects'
import { WORDS } from '../kids/words'
import { onDay } from '../lib/format'
import { me, type Card } from './me'
import { language, msg } from '../lib/words'

interface About { id: number; who: Card; made: string }
/** `words`: what an older child typed itself. */
export type Thing = About & ({ kind: 'subject'; subject: Subject } | { kind: 'words'; subject: string })
/** `subject` is the day it is about; the rest is in seconds. */
export interface Time extends About { kind: 'time'; subject: string; watched: number; most: number; closes: string; /** The time ended in the middle of it, and so many minutes it still takes. */ film?: string; left?: number; /** It has games that end, and can get minutes for those alone. */ games?: boolean }
/** A new video that somebody looks at before the child gets it. Its number is that of the video. */
export interface New { id: string; kind: 'new'; who: Card; made: string; title: string; channel: string; duration: number; file: string; /** For 18 and over. */ adult: boolean }
export type Wish = Thing | Time | New
export type Granted = (Thing | Omit<Time, 'watched' | 'most' | 'closes'> | (About & { kind: 'new'; title: string; channel: string })) & { answer: 'more' | 'games' | 'end' | 'no' | 'sent' | 'show' | 'skip' | 'late'; answered: string; by: Card | null; /** How many were given; older answers do not say. */ minutes?: number }

/** Tells them from what members ask, where both stand in one list. */
export const isWish = <T extends { kind: string }>(q: T | Granted): q is Granted => ['time', 'subject', 'words', 'new'].includes(q.kind)
export const thing = (w: Wish | Granted) => w.kind === 'subject' ? WORDS[language].subjects[w.subject] : w.kind === 'words' ? `“${w.subject}”` : w.kind === 'new' ? w.title : msg`More time`
/** Who said what, and when. */
export function answerOf(w: Granted): string {
  if (w.answer === 'late') return w.kind === 'new' ? msg`Nobody looked at it in time` : msg`Nobody answered`
  const said = w.answer === 'show' ? msg`showed it` : w.answer === 'skip' ? msg`skipped it` : w.answer === 'sent' ? msg`sent something` : w.answer === 'more' ? w.minutes ? msg`gave ${w.minutes} minutes` : msg`gave more time` : w.answer === 'games' ? msg`gave ${w.minutes ?? 15} minutes for games` : w.answer === 'end' ? msg`let the film finish` : w.kind === 'time' ? msg`said no` : msg`said not now`
  return `${!w.by ? msg`Somebody` : w.by.id === me.value?.id ? msg`You` : w.by.name} ${said}, ${onDay(w.answered)}`
}
