/** Sorting waste. Only things for which Belgium and the Netherlands have the same bin; in Dutch the bins have the colours of Belgium, in English those of most countries. */
import { count, type Chance } from './chance'
import type { About } from './game'
import { grid, type Area, type Box, type Point } from './lay'

export type Bin = 'paper' | 'packaging' | 'glass' | 'food' | 'rest'
const EATS = {
  paper: ['news', 'box', 'letter', 'eggbox', 'roll', 'sleeve'], packaging: ['shampoo', 'milk', 'tin', 'pot', 'lid', 'bag'], glass: ['jar', 'bottle', 'flask', 'honey'], food: ['core', 'peel', 'leaf', 'tops', 'flower'], rest: ['toothbrush', 'plaster', 'cup', 'sponge'],
} as const satisfies Record<Bin, readonly string[]>
export type Waste = typeof EATS[Bin][number]
export const BINS = Object.keys(EATS) as Bin[]
export const BIN_OF = Object.fromEntries(BINS.flatMap(b => EATS[b].map(w => [w, b]))) as Record<Waste, Bin>
/** Of each bin, and darker for its lid. */
export const COLOURS: Record<'world' | 'belgium', Record<Bin, [string, string]>> = {
  world: { paper: ['#3f8cff', '#2563c9'], packaging: ['#ffcb2e', '#c99a1c'], glass: ['#4cc06b', '#2f8f4a'], food: ['#bd8450', '#8a5a2e'], rest: ['#7f8aa3', '#545e75'] },
  belgium: { paper: ['#ffcb2e', '#c99a1c'], packaging: ['#3f8cff', '#2563c9'], glass: ['#2bc4b4', '#178a7e'], food: ['#4cc06b', '#2f8f4a'], rest: ['#8d97ad', '#626c83'] },
}
/** What hangs together, and goes in two bins. */
export const WHOLES = { fulljar: ['jar', 'lid'], parcel: ['box', 'bag'], yoghurt: ['pot', 'sleeve'], bouquet: ['flower', 'bag'] } as const satisfies Record<string, readonly [Waste, Waste]>
export type Whole = keyof typeof WHOLES
export interface Trash { look: keyof typeof COLOURS; bins: Bin[]; pieces: { what: Waste }[]; /** Which pieces it is made of; the first says where it lies. */ wholes: { what: Whole; pieces: [number, number] }[]; belt: boolean; /** Of its own size in a second. */ speed: number }

/** At first now and then, for a change. */
const EACH = 4, PARTS = 7
const belted = (level: number) => level < 21 ? level % EACH === 0 : level < 31 || level > 40
const wholesAt = (level: number) => level < 21 ? level >= PARTS && level % EACH === 3 ? 1 : 0 : level < 31 ? 0 : level < 36 ? 1 : level < 46 ? 2 : 3
export function make(level: number, c: Chance, { language }: About): Trash {
  const many = level < 6 ? 2 : level < 11 ? 3 : level < 21 ? 4 : level < 26 ? 3 : level < 31 ? 4 : 5, n = count(level, 4, 15, .9), wholes = c.some(Object.keys(WHOLES) as Whole[], wholesAt(level))
  // What comes apart needs both its bins.
  const need = [...new Set(wholes.flatMap(h => WHOLES[h].map(w => BIN_OF[w])))], other = (level < 11 ? BINS.filter(b => b !== 'rest') : BINS).filter(b => !need.includes(b)), bins = [...need, ...c.some(other, many - need.length)].sort((a, b) => BINS.indexOf(a) - BINS.indexOf(b)), left = Object.fromEntries(bins.map(b => [b, c.mix(EATS[b].filter(w => !wholes.some(h => (WHOLES[h] as readonly Waste[]).includes(w)) && w !== 'sleeve' && w !== 'lid'))])) as Record<Bin, Waste[]>
  // One for every bin, and then as it comes; what hangs together lies beside each other.
  const loose: Waste[] = bins.map(b => left[b].pop()!)
  for (let i = c.int(bins.length); loose.length < n - wholes.length * 2; i++) { const w = left[bins[i % bins.length]!].pop(); if (w) loose.push(w); else if (bins.every(b => !left[b].length)) break }
  const groups = c.mix<Waste | Whole>([...loose, ...wholes]), pieces: Trash['pieces'] = [], whole: Trash['wholes'] = []
  for (const g of groups) if (g in WHOLES) { whole.push({ what: g as Whole, pieces: [pieces.length, pieces.length + 1] }); pieces.push(...WHOLES[g as Whole].map(what => ({ what }))) } else pieces.push({ what: g as Waste })
  return { look: language === 'nl' ? 'belgium' : 'world', bins, pieces, wholes: whole, belt: belted(level), speed: .3 + level * .006 }
}

/** How far from each other they lie on the belt. */
const APART = 1.32
/** Where the middle of this one is after the belt went so far. It goes round, and out of sight when it turns. */
export const onBelt = (i: number, n: number, run: number, size: number, w: number) => (i * size * APART + run) % Math.max(n * size * APART, w + size * 2.6) - size * 1.7
/** How much faster it goes with only so many in sight. */
export const hurry = (seen: number) => seen ? seen < 2 ? 2 : 1 : 7
/** So far the belt went already when one comes in. */
export const BEGINS = 2.6
export function layTrash({ w, h }: Box, { bins, pieces, belt }: Pick<Trash, 'bins' | 'pieces' | 'belt'>) {
  const wide = w > h, gap = wide ? 14 : 6, most = (w - gap * (bins.length + 1)) / bins.length, high = Math.min(most * 1.24, h * (wide ? .42 : .3), 270), bw = Math.min(most, high / 1.24), step = Math.min((w - gap) / bins.length, bw * 1.35), from = (w - step * bins.length) / 2, top = h - high - 8
  const yard: Area = { x: 10, y: 10, w: w - 20, h: top - 26 }, lies = grid(pieces.length, yard), size = belt ? Math.min(yard.h * .52, Math.max(64, w * .2), 136) : Math.min(lies.size * .86, 132), y = belt ? yard.y + Math.max(size * .62, yard.h * .56 - size * .2) : 0
  return {
    size, belt: { y: y + size * .4, h: Math.min(size * .34, 40) },
    bins: bins.map((_, i): Area => ({ x: from + i * step + (step - bw) / 2, y: top, w: bw, h: high })),
    at: (i: number, run = size * BEGINS): Point => belt ? { x: onBelt(i, pieces.length, run, size, w), y } : lies.at(i),
  }
}
