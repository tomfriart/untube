/** The short film after a level with the dinosaurs: what is told about each of them, and what stands beside it to show how large it was. */
import { LIVING } from './dinopics'
import type { Dino } from './dinos'

/** Four things of each; three of them are told at a time. */
export const FACTS = {
  trex: ['bus', 'teeth', 'arms', 'museum'], tri: ['cars', 'beak', 'shield', 'museum'], stego: ['spikes', 'head', 'car', 'museum'], brachio: ['house', 'legs', 'leaves', 'neck'],
  ankylo: ['armour', 'hits', 'car', 'slow'], raptor: ['person', 'claw', 'runs', 'wings'], spino: ['longest', 'sail', 'snout', 'museum'],
  iguano: ['thumb', 'twofour', 'beak', 'miners'], diplo: ['buses', 'whip', 'pencils', 'trunks'], carno: ['tiny', 'bull', 'runs', 'museum'], styraco: ['nose', 'herd', 'car', 'beak'],
  pachy: ['thick', 'butts', 'acar', 'upright'], theri: ['claws', 'branches', 'upstairs', 'down'], dilo: ['tall', 'show', 'prints', 'runs'], compso: ['chicken', 'lizard', 'runs', 'museum'],
} as const satisfies Record<Dino, readonly string[]>
export type Fact = typeof FACTS[Dino][number]

/** From its nose to the end of its tail, in metres; of the one that stands upright, from the front to the back. */
export const LONG: Record<Dino, number> = { trex: 12, tri: 8.6, stego: 7.5, brachio: 22, ankylo: 7, raptor: 2, spino: 14, iguano: 10, diplo: 26, carno: 8, styraco: 5.5, pachy: 4.5, theri: 7.5, dilo: 7, compso: 1 }
/** As it is drawn, so wide and so high in metres. */
const SIZE = { bus: [12, 3.1], car: [4.3, 1.5], house: [8.4, 7.4], person: [.7, 1.75], giraffe: [3.6, 5], home: [7, 7.6], chicken: [.42, .42] } as const
export type Prop = keyof typeof SIZE
export interface Piece { what: Prop | 'dino'; of?: Dino; /** Its left side, and what it stands on. */ x: number; y: number; w: number; h: number }
/** In metres. `lines`: where a line stands from top to bottom, for the eye. */
export interface Scene { wide: number; high: number; pieces: Piece[]; lines?: number[] }
const dino = (of: Dino, x = 0, y = 0): Piece => ({ what: 'dino', of, x, y, w: LONG[of], h: LONG[of] / LIVING[of].wide }), prop = (what: Prop, x = 0, y = 0): Piece => ({ what, x, y, w: SIZE[what][0], h: SIZE[what][1] })
/** All that is in it, and the room that takes. */
function scene(pieces: Piece[], lines?: number[]): Scene { return { wide: Math.max(...pieces.map(p => p.x + p.w)), high: Math.max(...pieces.map(p => p.y + p.h)), pieces, ...(lines && { lines }) } }
/** Between two that stand one above the other. */
const GAP = .9
export const SCENES: Partial<Record<Fact, (of: Dino) => Scene>> = {
  bus: of => scene([dino(of, 0, SIZE.bus[1] + GAP), prop('bus')], [0, 12]),
  cars: of => scene([dino(of, 0, SIZE.car[1] + GAP * .7), prop('car'), prop('car', SIZE.car[0])], [0, LONG[of]]),
  car: of => scene([dino(of, 0, SIZE.car[1] + GAP * .7), prop('car')], [0]),
  house: of => scene([prop('house', .6), dino(of)]),
  neck: of => scene([prop('giraffe', 17.6), dino(of)]),
  person: of => scene([dino(of), prop('person', LONG[of] + .2)]),
  longest: of => scene([dino(of, 0, LONG.trex / LIVING.trex.wide + GAP), dino('trex')], [0]),
  slow: of => scene([dino(of)]), runs: of => scene([dino(of)]), upright: of => scene([dino(of)]),
  buses: of => scene([dino(of, 0, SIZE.bus[1] + GAP), prop('bus'), prop('bus', SIZE.bus[0])], [0, 2 * SIZE.bus[0]]),
  acar: of => scene([dino(of, 0, SIZE.car[1] + GAP * .5), prop('car')], [0, LONG[of]]),
  tall: of => scene([dino(of), prop('person', LONG[of] + .2)]),
  chicken: of => scene([dino(of), prop('chicken', LONG[of] + .08)]),
  upstairs: of => scene([prop('home', LONG[of] + .1), dino(of)]),
  // Room above it, for when it stands up.
  twofour: of => { const s = scene([dino(of)]); return { ...s, high: s.high * 1.5 } },
  herd: of => scene([dino(of, LONG[of] * .58, .9), dino(of, LONG[of] * 1.1, .35), dino(of)]),
}
