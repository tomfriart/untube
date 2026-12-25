/** What every game is. */
import type { ComponentType } from 'preact'
import type { Look } from '../kids/looks'
import type { Chance } from './chance'
import type { Box } from './lay'
import type { GameId } from './list'
import type { Words } from './words'

export interface About { name: string; language: 'en' | 'nl'; /** Of its own videos. */ pictures: string[] }
export interface Playing<R> { round: R; box: Box; look: Look; w: Words; /** The hand shows what to do. */ hint: boolean; /** Something went well, or did not. */ onGood: () => void; onMiss: () => void; /** `but`: something that went wrong all the same. */ onDone: (but?: string) => void; /** The next question or number of this level, counted from 0. */ onTurn: (turn: number) => void; /** To the same game without a task. */ onFree?: (() => void) | undefined }
export interface Game<R> { id: GameId; /** The same chance gives the same round. */ make: (level: number, c: Chance, about: About) => R; /** What to do, which may change on the way. */ task: (round: R, w: Words, turn: number) => string; /** Said at the end. */ end?: (w: Words, round: R) => string; /** What the voice says when this question begins. */ says?: (round: R, turn: number, w: Words) => string[]; /** Behind it, and what lies there. */ back: readonly [string, string]; Play: ComponentType<Playing<R>> }
