/** How far the child is and how long it may play. The server keeps both; a level that could not be told is told later. */
import { batch, signal } from '@preact/signals'
import { limit } from '../data/sync'
import { api } from '../lib/api'
import { heard, hill, lost, touch as stirred, type GamesNow, type Now } from '../kids/state'
import { LEVELS } from './chance'
import type { GameId } from './list'

const REPORT = 15, MOST = 60, STILL = 60_000

const levels: [GameId, number][] = []
/** Which opened here and were not told yet. */
const opened = signal<Partial<Record<GameId, number>>>({})
/** The highest level that may be played, 61 when all are done; 0 without this game. */
export const openOf = (game: GameId) => { const open = hill.value?.games?.open[game]; return open === undefined ? 0 : Math.max(open, opened.value[game] ?? 0) }
let telling = false
/** Tells what was finished, in that order. */
async function tell() {
  if (telling) return
  telling = true
  try {
    while (levels.length) { const [game, level] = levels[0]!, { games } = await api<{ games: GamesNow }>(`/api/kids/games/${game}`, { method: 'POST', json: { level }, signal: limit() }); levels.shift(); if (!levels.length && hill.peek()) batch(() => { hill.value = { ...hill.peek()!, games }; opened.value = {} }) }
  } catch { lost.value = true } finally { telling = false }
}
/** The next level is there at once, unless a grown-up chooses which one is. */
export function finished(game: GameId, level: number) {
  const open = openOf(game)
  if (!open) return
  if (open === level && level <= LEVELS && hill.peek()?.games?.grow) opened.value = { ...opened.peek(), [game]: level + 1 }
  levels.push([game, level]); void tell()
}

/** Seconds that were played and not told yet. */
const untold = signal(0)
/** What is left of the time, in seconds; null without an end. */
export const left = () => { const n = hill.value?.games?.left; return n === null || n === undefined ? null : Math.max(0, n - untold.value) }
let saying = false
async function say() {
  const seconds = Math.min(MOST, untold.peek())
  if (!seconds || saying) return
  saying = true
  try { const how = await api<Now>('/api/kids/games/playing', { method: 'POST', json: { seconds }, keepalive: true }); untold.value -= seconds; heard(how); if (levels.length) void tell() } catch { lost.value = true } finally { saying = false }
}
let touched = 0
const touch = () => { touched = Date.now(); stirred() }
/** Counts while a game is open, somebody looks and something happens. */
export function clock(): () => void {
  touch()
  const tick = setInterval(() => { if (document.visibilityState !== 'hidden' && Date.now() - touched < STILL) { untold.value++; if (untold.peek() % REPORT === 0) void say() } }, 1000), hides = () => { if (document.visibilityState === 'hidden') void say() }
  document.addEventListener('visibilitychange', hides); addEventListener('pointerdown', touch, true); addEventListener('keydown', touch, true)
  return () => { clearInterval(tick); document.removeEventListener('visibilitychange', hides); removeEventListener('pointerdown', touch, true); removeEventListener('keydown', touch, true); void say() }
}
