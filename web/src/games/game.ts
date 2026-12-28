/** What every game is. */
import type { ComponentType } from 'preact'
import type { Look } from '../kids/looks'
import type { Chance } from './chance'
import type { Box } from './lay'
import type { GameId } from './list'
import type { Skill } from './play'
import type { Words } from './words'

export interface About { name: string; language: 'en' | 'nl'; /** Of its own videos. */ pictures: string[]; /** Those a grown-up chose for the puzzle. */ chosen?: string[] }
export interface Playing<R> { round: R; box: Box; look: Look; /** The id of the child. */ who: number; w: Words; /** The hand gives the answer away: only after a long time, or when it goes wrong. */ hint: boolean; /** Nothing happened for a while: show what to do with one's hands. */ idle: boolean; /** Something went well, or did not. */ onGood: () => void; onMiss: () => void; /** How it went with a letter or number: once for each question, and not when the hand showed it. */ onSign: (sign: string, skill: Skill, good: boolean) => void; /** `but`: something that went wrong all the same. */ onDone: (but?: string) => void; /** The next question or number of this level, counted from 0. */ onTurn: (turn: number) => void; /** What to do now, in place of the task. */ onSay: (text: string) => void; /** What is behind it now, also behind the bar above. */ onPaint: (colour: string) => void; /** The riddle is solved: the level counts, whatever still comes after it. */ onEarn: () => void; /** To the same game without a task. */ onFree?: (() => void) | undefined }
export interface Game<R> { id: GameId; /** The same chance gives the same round. */ make: (level: number, c: Chance, about: About) => R; /** What to do, which may change on the way. */ task: (round: R, w: Words, turn: number) => string; /** Said at the end. */ end?: (w: Words, round: R) => string; /** What the voice says when this question begins. */ says?: (round: R, turn: number, w: Words) => string[]; /** The voice says who it is once a child got it right. */ names?: true; /** Behind it, and what lies there. */ back: readonly [string, string]; Play: ComponentType<Playing<R>> }
