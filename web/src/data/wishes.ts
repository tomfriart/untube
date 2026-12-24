/** What children ask who looks after them: more time, or something to see. */
import type { Subject } from '../kids/subjects'
import { WORDS } from '../kids/words'
import { onDay } from '../lib/format'
import { me, type Card } from './me'

interface About { id: number; who: Card; made: string }
/** `words`: what an older child typed itself. */
export type Thing = About & ({ kind: 'subject'; subject: Subject } | { kind: 'words'; subject: string })
/** `subject` is the day it is about; the rest is in seconds. */
export interface Time extends About { kind: 'time'; subject: string; watched: number; most: number; closes: string }
/** A new video that somebody looks at before the child gets it. Its number is that of the video. */
export interface New { id: string; kind: 'new'; who: Card; made: string; title: string; channel: string; duration: number; file: string; /** For 18 and over. */ adult: boolean }
export type Wish = Thing | Time | New
export type Granted = (Thing | Omit<Time, 'watched' | 'most' | 'closes'> | (About & { kind: 'new'; title: string; channel: string })) & { answer: 'more' | 'no' | 'sent' | 'show' | 'skip' | 'late'; answered: string; by: Card | null }

/** Tells them from what members ask, where both stand in one list. */
export const isWish = <T extends { kind: string }>(q: T | Granted): q is Granted => ['time', 'subject', 'words', 'new'].includes(q.kind)
export const thing = (w: Wish | Granted) => w.kind === 'subject' ? WORDS.en.subjects[w.subject] : w.kind === 'words' ? `“${w.subject}”` : w.kind === 'new' ? w.title : 'More time'
/** Who said what, and when. */
export function answerOf(w: Granted): string {
  if (w.answer === 'late') return w.kind === 'new' ? 'Nobody looked at it in time' : 'Nobody answered'
  const said = w.answer === 'show' ? 'showed it' : w.answer === 'skip' ? 'skipped it' : w.answer === 'sent' ? 'sent something' : w.answer === 'more' ? 'gave 15 minutes' : w.kind === 'time' ? 'said no' : 'said not now'
  return `${!w.by ? 'Somebody' : w.by.id === me.value?.id ? 'You' : w.by.name} ${said}, ${onDay(w.answered)}`
}
