import { count, type Chance } from './chance'
import type { About } from './game'
import { grid, type Area, type Box, type Point } from './lay'

export type Kind = 'block' | 'window' | 'door' | 'roof' | 'arch' | 'dome' | 'flag'
/** `hue`: one of six, in the order of the paints: red, yellow, blue, green, orange, purple. */
export interface Block { id: string; kind: Kind; w: number; h: number; hue: number }
/** Where it belongs: from the left, and from the ground. */
export interface Stone extends Block { x: number; y: number }
export interface Building { /** In the order in which they come. */ stones: Stone[]; extra: Block[]; wide: number; high: number; /** One sees where each goes. */ help: boolean; /** So many lie there at once. */ choice: number; /** Which are there at first, and where. */ tray: string[] }
export const HUES = [0, 1, 2, 3, 4, 5] as const

/** kind, how wide, how high, which of its three colours, from the left, from the ground. */
type Piece = [Kind, number, number, 0 | 1 | 2, number, number]
/** Parts of a building, each `w` wide, that stand beside each other. */
const PARTS: { w: number; of: Piece[] }[] = [
  { w: 2, of: [['door', 2, 2, 0, 0, 0], ['roof', 2, 1, 2, 0, 2]] },
  { w: 2, of: [['window', 2, 2, 0, 0, 0], ['dome', 2, 1, 2, 0, 2]] },
  { w: 2, of: [['block', 2, 1, 1, 0, 0], ['window', 2, 2, 0, 0, 1], ['roof', 2, 2, 2, 0, 3]] },
  { w: 2, of: [['block', 2, 2, 0, 0, 0], ['window', 2, 2, 1, 0, 2], ['dome', 2, 1, 2, 0, 4], ['flag', 1, 1, 0, .5, 5]] },
  { w: 2, of: [['block', 2, 1, 1, 0, 0], ['window', 2, 2, 0, 0, 1], ['block', 2, 1, 1, 0, 3], ['dome', 2, 1, 2, 0, 4], ['flag', 1, 1, 0, .5, 5]] },
  { w: 2, of: [['block', 2, 1, 1, 0, 0], ['block', 2, 1, 0, 0, 1], ['window', 2, 2, 1, 0, 2], ['block', 2, 1, 0, 0, 4], ['dome', 2, 1, 2, 0, 5], ['flag', 1, 1, 0, .5, 6]] },
  { w: 4, of: [['door', 2, 2, 0, 0, 0], ['window', 2, 2, 1, 2, 0], ['roof', 4, 2, 2, 0, 2]] },
  { w: 4, of: [['window', 2, 2, 1, 0, 0], ['door', 2, 2, 0, 2, 0], ['block', 4, 1, 1, 0, 2], ['roof', 4, 2, 2, 0, 3]] },
  { w: 4, of: [['door', 2, 2, 0, 0, 0], ['window', 2, 2, 1, 2, 0], ['window', 2, 2, 1, 0, 2], ['block', 2, 2, 0, 2, 2], ['roof', 4, 2, 2, 0, 4]] },
  { w: 4, of: [['arch', 4, 2, 0, 0, 0], ['block', 4, 1, 1, 0, 2]] },
  { w: 4, of: [['arch', 4, 2, 0, 0, 0], ['block', 4, 1, 1, 0, 2], ['dome', 2, 1, 2, 1, 3], ['flag', 1, 1, 0, 1.5, 4]] },
  { w: 4, of: [['arch', 4, 2, 0, 0, 0], ['window', 2, 2, 1, 0, 2], ['window', 2, 2, 1, 2, 2], ['roof', 4, 2, 2, 0, 4]] },
  { w: 3, of: [['block', 3, 1, 0, 0, 0], ['block', 2, 1, 1, 0, 1], ['block', 1, 1, 2, 0, 2]] },
  { w: 3, of: [['block', 3, 2, 0, 0, 0], ['block', 3, 1, 1, 0, 2], ['block', 1, 1, 0, 0, 3], ['block', 1, 1, 0, 2, 3]] },
  { w: 1, of: [['block', 1, 2, 0, 0, 0], ['block', 1, 1, 1, 0, 2], ['flag', 1, 1, 2, 0, 3]] },
]
const WIDE = 8
/** All ways to come to exactly so many blocks with parts that fit beside each other. */
const ways = new Map<number, number[][]>()
function waysTo(n: number) {
  let all = ways.get(n)
  if (!all) {
    all = []; const into = all
    const add = (from: number, has: number[], w: number, k: number) => { if (k === n && w >= 4) into.push(has); if (k >= n || has.length > 3) return; for (let i = from; i < PARTS.length; i++) { const p = PARTS[i]!; if (w + p.w <= WIDE && k + p.of.length <= n && has.filter(x => x === i).length < 2) add(i, [...has, i], w + p.w, k + p.of.length) } }
    add(0, [], 0, 0); ways.set(n, all)
  }
  return all
}
const twin = (all: number[]) => all.find((p, i) => all.indexOf(p) !== i)
/** What it looks like: two with the same can be swapped. */
export const sort = ({ kind, w, h, hue }: Omit<Block, 'id'>) => `${kind} ${w} ${h} ${kind === 'flag' ? '' : hue}`
const under = (all: Stone[], s: Stone) => all.filter(o => o.y + o.h === s.y && o.x < s.x + s.w && o.x + o.w > s.x)
/** Whether what it rests on is there. */
export const stands = ({ stones }: Pick<Building, 'stones'>, id: string, there: readonly string[]) => under(stones, stones.find(s => s.id === id)!).every(o => there.includes(o.id))

export function make(level: number, c: Chance, { at: far = level }: Partial<About> = {}): Building {
  const part = Math.floor((level - 1) / 20), at = (level - 1) % 20 / 19, n = Math.round([4 + 6 * at, 6 + 7 * at, 8 + 8 * at][part]!), choice = count(far, 4, 8), all = waysTo(n), even = all.filter(w => twin(w) !== undefined)
  // Two of the same stand on both sides: that looks like a castle.
  const parts = c.pick(even.length && c() < .6 ? even : all), t = twin(parts), row = t === undefined ? c.mix(parts) : [t, ...c.mix(parts.filter(p => p !== t)), t], hues = new Map<number, number[]>()
  const plan: Stone[] = []; let x = 0
  for (const p of row) { if (!hues.has(p)) hues.set(p, c.some(HUES, 3)); for (const [kind, w, h, hue, px, py] of PARTS[p]!.of) plan.push({ id: '', kind, w, h, hue: hues.get(p)![hue]!, x: x + px, y: py }); x += PARTS[p]!.w }
  // They come so that the first of those that lie there can always be used.
  const stones: Stone[] = [], left = [...plan]
  while (left.length) { const s = c.pick(left.filter(s => under(plan, s).every(o => !left.includes(o)))); left.splice(left.indexOf(s), 1); stones.push(s) }
  stones.forEach((s, i) => { s.id = `s${i}` })
  const known = new Set(stones.map(sort)), extra: Block[] = [], some = part < 2 ? 0 : Math.round(1 + 2 * at)
  while (extra.length < some) { const { kind, w, h } = c.pick(stones.filter(s => s.kind !== 'flag')), e: Block = { id: `e${extra.length}`, kind, w, h, hue: c.pick(HUES) }; if (!known.has(sort(e))) { known.add(sort(e)); extra.push(e) } }
  return { stones, extra, wide: x, high: Math.max(...stones.map(s => s.y + s.h)), help: part === 0, choice, tray: c.mix([...stones.slice(0, choice - some), ...extra].map(s => s.id)) }
}

const GAP = 12
export interface Site { /** How it should look. */ card: Area; /** Its lower edge is the ground. */ board: Area; tray: Area; /** To where one builds what one likes. */ free: Point & { size: number }; guest: Point & { size: number } | null; unit: number; lies: ReturnType<typeof grid>; /** The middle of a stone in its place. */ at: (s: Stone) => Point }
export function site({ w, h }: Box, b: Building): Site {
  let card: Area, board: Area, tray: Area, free: Site['free'], guest: Site['guest'] = null
  if (h > w) {
    // The card takes from the site until one can see well on it how it should look.
    const f = Math.min(h * .136, 96), room = Math.round(h * .724), across = w - 3 * GAP - f
    let c = Math.round(h * .17); while (c < room / 2 && Math.min((across - 28) / b.wide, (c - 28) / b.high) < .331 * Math.min((w - 2 * GAP) / b.wide, (room - c) / b.high, 92)) c++
    const m = room - c; card = { x: GAP, y: GAP, w: across, h: c }; free = { x: w - GAP - f / 2, y: GAP + c / 2, size: f }
    board = { x: GAP, y: c + 2 * GAP, w: w - 2 * GAP, h: m }; tray = { x: GAP, y: c + m + 3 * GAP, w: w - 2 * GAP, h: h - c - m - 4 * GAP }
  } else if (h >= 480) {
    const a = Math.round(w * .24), t = Math.round(h * .23), f = Math.min(a * .34, 96); card = { x: GAP, y: GAP, w: a, h: Math.round(h * .4) }; board = { x: a + 2 * GAP, y: GAP, w: w - a - 3 * GAP, h: h - t - 3 * GAP }; tray = { x: GAP, y: h - t - GAP, w: w - 2 * GAP, h: t }
    const size = Math.min(a * .52, board.y + board.h - card.y - card.h - GAP); guest = { x: card.x + size / 2 + 6, y: board.y + board.h - size / 2, size }; free = { x: card.x + a - f / 2, y: board.y + board.h - f / 2 - GAP, size: f }
  } else {
    const a = Math.round(w * .2), t = Math.round(w * .27), f = Math.min(Math.round(h * .24), 76); card = { x: GAP, y: GAP, w: a, h: h - f - 3 * GAP }; free = { x: GAP + a / 2, y: h - GAP - f / 2, size: f }
    board = { x: a + 2 * GAP, y: GAP, w: w - a - t - 4 * GAP, h: h - 2 * GAP }; tray = { x: w - t - GAP, y: GAP, w: t, h: h - 2 * GAP }
  }
  const unit = Math.min(board.w / b.wide, board.h / b.high, 92), left = board.x + (board.w - unit * b.wide) / 2, ground = board.y + board.h
  return { card, board, tray, free, guest, unit, lies: grid(b.choice, tray), at: s => ({ x: left + (s.x + s.w / 2) * unit, y: ground - (s.y + s.h / 2) * unit }) }
}
/** So near is on its place. */
export const reach = ({ w, h }: Block, unit: number) => unit * Math.max(.95, Math.min(w, h) * .72)

/** Where somebody lives once it is ready: behind every window and door, and where there is none of those behind a few blocks. */
export const homesOf = <B extends Block>(stones: B[]): B[] => { const open = stones.filter(b => b.kind === 'window' || b.kind === 'door'); return open.length ? open : stones.filter(b => b.kind !== 'flag').slice(0, 3) }
