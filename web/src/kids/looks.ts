/** The eight looks a figure can have: a shape, a colour, and what is drawn on it. */
import type { Me } from '../data/me'
import { shapeOf, type ShapeName } from '../lib/shapes'

/** What a child can give its figure, as in backend/people.py; '' is nothing, or the ordinary mouth. */
export const HATS = ['', 'cap', 'crown', 'party', 'wizard', 'bow', 'chef', 'pirate'] as const, MOUTHS = ['', 'grin', 'tongue', 'ooh', 'teeth', 'cat', 'smirk', 'moustache'] as const, TOYS = ['', 'ball', 'balloon', 'teddy', 'wand', 'car', 'flower', 'rocket'] as const
export type Hat = typeof HATS[number]
export type Mouth = typeof MOUTHS[number]
export type Toy = typeof TOYS[number]
export interface Wears { hat: Hat; mouth: Mouth; toy: Toy }
export interface Look extends Partial<Wears> { shape: ShapeName; colour: string; ink: string }
export const wearsOf = (wears = ''): Wears => { const [hat, mouth, toy] = wears.split('/'), one = <T extends string>(all: readonly T[], x?: string) => all.find(a => a === x) ?? all[0]!; return { hat: one(HATS, hat), mouth: one(MOUTHS, mouth), toy: one(TOYS, toy) } }
export const written = ({ hat, mouth, toy }: Wears) => hat || mouth || toy ? `${hat}/${mouth}/${toy}` : ''
export const COLOURS = [['#b394ff', '#2a0f5e'], ['#ff9d42', '#3f1f07'], ['#35d6c7', '#00302c'], ['#c4e84f', '#263500'], ['#ff8a6b', '#4a1204'], ['#5b9dff', '#06235a'], ['#ff8ccb', '#5a0b3b'], ['#ffcb2e', '#453200']] as const
export const SHAPES: ShapeName[] = ['c9', 'c6', 'c12', 'clover', 'circle', 'sq', 'sun', 'c4']
const lookOf = (n: number, shape = SHAPES[n % 8]!): Look => ({ shape, colour: COLOURS[n % 8]![0], ink: COLOURS[n % 8]![1] })

/** Of a channel that a grown-up made: the colour they chose, and the shape that goes with it. */
export const ofTint = (tint: number) => lookOf(tint)

/** What a child starts with, until it makes its own figure: the first one is pink, and children after each other differ. The server gives it the colour. */
const first = (who: Pick<Me, 'id'>) => (who.id * 3 + 2) % 8
export const shapeOfChild = (who: Pick<Me, 'id' | 'shape'>): ShapeName => who.shape ? shapeOf(who.shape, 0) : SHAPES[first(who)]!
export const ofChild = (who: Pick<Me, 'id' | 'shape' | 'tint' | 'wears'>): Look => ({ ...lookOf(who.tint, shapeOfChild(who)), ...(who.wears && wearsOf(who.wears)) })
/** Channels differ from their neighbours and from the child, and keep their look when one is added. The one in the colour that the child picks takes over the one it had. */
export const nth = (n: number, who?: Pick<Me, 'id' | 'tint'> | null) => {
  if (!who) return lookOf(n)
  const had = first(who), i = SHAPES.map((_, i) => i).filter(i => i !== had)[n % 7]!
  return lookOf(i === who.tint % 8 ? had : i)
}

/** So far a shape is turned, so that the eyes lie between two bumps, and there they are. */
export const SHAPE_OF: Record<ShapeName, { turn: number; eyes: number }> = { circle: { turn: 0, eyes: 26 }, sq: { turn: 0, eyes: 26 }, c9: { turn: 20, eyes: 29 }, c12: { turn: 15, eyes: 29 }, c6: { turn: 30, eyes: 30 }, c4: { turn: 45, eyes: 32 }, sun: { turn: 22.5, eyes: 32 }, clover: { turn: 45, eyes: 36 } }
