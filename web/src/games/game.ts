/** What every game is. */
import type { ComponentType } from 'preact'
import type { Look } from '../kids/looks'
import type { Chance } from './chance'
import type { Box } from './lay'
import type { GameId } from './list'
import type { Words } from './words'

export interface About { name: string; language: 'en' | 'nl'; /** Of its own videos. */ pictures: string[] }
export interface Playing<R> { round: R; box: Box; look: Look; w: Words; /** The hand shows what to do. */ hint: boolean; /** Something went well, or did not. */ onGood: () => void; onMiss: () => void; /** `but`: something that went wrong all the same. */ onDone: (but?: string) => void; /** The next question or number of this level, counted from 0. */ onTurn: (turn: number) => void }
export interface Game<R> { id: GameId; /** The same chance gives the same round. */ make: (level: number, c: Chance, about: About) => R; task: (round: R, w: Words) => string; /** Said at the end. */ end?: (w: Words) => string; /** What the voice says when this question begins. */ says?: (round: R, turn: number, w: Words) => string[]; /** Behind it, and what lies there. */ back: readonly [string, string]; Play: ComponentType<Playing<R>> }
