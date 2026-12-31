/** The pictures of the dinosaurs, and the outlines by which something of them comes off. Who made them stands in pictures/README.md. */
import ankylo from './pictures/ankylo.webp'
import brachio from './pictures/brachio.webp'
import carnoBones from './pictures/carno-bones.webp'
import carno from './pictures/carno.webp'
import compsoBones from './pictures/compso-bones.webp'
import compso from './pictures/compso.webp'
import dilo from './pictures/dilo.webp'
import diplo from './pictures/diplo.webp'
import iguano from './pictures/iguano.webp'
import pachy from './pictures/pachy.webp'
import raptorBones from './pictures/raptor-bones.webp'
import raptor from './pictures/raptor.webp'
import spinoBones from './pictures/spino-bones.webp'
import spino from './pictures/spino.webp'
import stegoBones from './pictures/stego-bones.webp'
import stego from './pictures/stego.webp'
import styraco from './pictures/styraco.webp'
import theri from './pictures/theri.webp'
import trexBones from './pictures/trex-bones.webp'
import trex from './pictures/trex.webp'
import triBones from './pictures/tri-bones.webp'
import tri from './pictures/tri.webp'
import type { Bone, Boned, Dino, PART } from './dinos'

/** `wide`: how wide it is for its height. All look to the right, and end where the picture ends. */
export interface Photo { src: string; wide: number }
/** Points in hundredths of the width and the height of a picture: "x y, x y". */
export type Outline = string
/** `cut`: here it is halved, between its legs, and so far from the top its tail half begins. `skin`: the spots on its egg.
 * `head`: what looks out of that egg. x, y, width and height of it in the picture; how far it is turned up; how long it is in the egg of 120 by 120, where its neck goes in, and how far down its neck is. */
interface Living extends Photo { cut: [number, number]; skin: string; head: { box: [number, number, number, number]; turn: number; long: number; at: [number, number]; neck: number } }
export const LIVING: Record<Dino, Living> = {
  trex: { src: trex, wide: 900 / 310, cut: [57.5, 8], skin: '#a08a4a', head: { box: [75, -2, 26, 52], turn: -40, long: 74, at: [44, 92], neck: .55 } },
  tri: { src: tri, wide: 900 / 367, cut: [49, 5], skin: '#6fa468', head: { box: [65, -2, 36, 74], turn: -26, long: 72, at: [40, 79], neck: .55 } },
  stego: { src: stego, wide: 900 / 414, cut: [54, 0], skin: '#e0654a', head: { box: [82, 38, 19, 34], turn: -46, long: 64, at: [46, 88], neck: .45 } },
  brachio: { src: brachio, wide: 900 / 575, cut: [58, 51], skin: '#b9824a', head: { box: [74, -2, 27, 34], turn: -12, long: 66, at: [38, 88], neck: .85 } },
  ankylo: { src: ankylo, wide: 900 / 261, cut: [50, 4], skin: '#cf8a4c', head: { box: [82, 14, 19, 50], turn: -40, long: 66, at: [46, 90], neck: .5 } },
  raptor: { src: raptor, wide: 900 / 295, cut: [62, 17], skin: '#c79a55', head: { box: [78, -2, 23, 46], turn: -26, long: 68, at: [40, 87], neck: .75 } },
  spino: { src: spino, wide: 900 / 306, cut: [57, 2], skin: '#4f9a78', head: { box: [80, 8, 21, 46], turn: -24, long: 66, at: [42, 82], neck: .7 } },
  iguano: { src: iguano, wide: 900 / 312, cut: [64, 6], skin: '#a07a94', head: { box: [82, -2, 19, 44], turn: -26, long: 66, at: [42, 88], neck: .7 } },
  diplo: { src: diplo, wide: 900 / 224, cut: [64.5, 22], skin: '#8a9a4a', head: { box: [82, -2, 19, 44], turn: -14, long: 72, at: [36, 88], neck: .8 } },
  carno: { src: carno, wide: 900 / 337, cut: [61, 13], skin: '#a8482a', head: { box: [82, -2, 19, 46], turn: -26, long: 68, at: [40, 87], neck: .7 } },
  styraco: { src: styraco, wide: 900 / 471, cut: [50, 29], skin: '#8a7078', head: { box: [71, 20, 30, 60], turn: -20, long: 52, at: [36, 75], neck: .86 } },
  pachy: { src: pachy, wide: 900 / 336, cut: [66, 8], skin: '#8a9a58', head: { box: [82, -2, 19, 44], turn: -24, long: 68, at: [40, 84], neck: .7 } },
  theri: { src: theri, wide: 900 / 605, cut: [59.5, 36], skin: '#8a7460', head: { box: [80, -2, 21, 34], turn: -14, long: 58, at: [40, 90], neck: .85 } },
  dilo: { src: dilo, wide: 900 / 307, cut: [62, 21], skin: '#8f9a2e', head: { box: [84, -2, 17, 44], turn: -26, long: 66, at: [40, 88], neck: .75 } },
  compso: { src: compso, wide: 900 / 266, cut: [66, 16], skin: '#d8952a', head: { box: [83, -2, 18, 44], turn: -24, long: 68, at: [38, 87], neck: .75 } },
}
export const SKELETON: Record<Boned, Photo> = {
  trex: { src: trexBones, wide: 900 / 388 }, tri: { src: triBones, wide: 900 / 461 }, stego: { src: stegoBones, wide: 900 / 383 }, raptor: { src: raptorBones, wide: 900 / 277 }, spino: { src: spinoBones, wide: 900 / 334 }, carno: { src: carnoBones, wide: 900 / 678 }, compso: { src: compsoBones, wide: 900 / 338 },
}
/** What only that one has. */
export const PART_AT: Record<keyof typeof PART, Outline[]> = {
  tri: ['79.5 23.7, 90 20.3, 101 25.9, 101 36.1, 90 36.1, 82 31.6, 80 29.3', '86 47.4, 89.5 44, 90 54.1, 87.5 52.4'],
  stego: ['11 44, 14 45, 17 41, 19 42, 22 38, 25 37, 28 37.5, 31 33, 35 30.5, 40 32.5, 43 30, 46 28, 50 30.5, 54.5 29, 58 28, 62 31.5, 66 30, 69.5 32, 72 39.5, 76 39.5, 77.5 46, 80 49.5, 83 47, 85.5 53, 88 49.5, 92 50, 93 40, 82 26, 76 12, 62 0, 50 -1, 42 1, 25 14, 11 36'],
  ankylo: ['-1 33.9, 11 35, 11 53.1, -1 56.5'],
  raptor: ['71.5 38, 78.5 35.5, 79.5 47, 78.5 62, 76.5 72, 74 80, 70 82, 66.5 80.5, 65 74, 66.5 61, 69 50, 69.5 43'],
  spino: ['49 36, 50 28, 53 10, 58 -1, 68 -1, 75 10, 79.5 28, 78.5 38, 72 37, 65 34, 57 35, 52 38'],
  styraco: ['74 -1, 75.5 -1, 78 8, 79.3 20, 79.6 32.5, 80.6 34, 80.3 36, 78.2 33.5, 76.8 35.5, 75.5 38.5, 74 36, 72 29.5, 73 27, 72.6 20'],
  pachy: ['88 6, 88.3 2.5, 89.5 -0.3, 91 -1, 93 0.5, 94.5 5, 96.2 11.5, 95 11, 93 10, 90.5 10, 88.5 9.5'],
  theri: ['77 64, 78 62.8, 80 64.5, 82 66, 83.6 72, 83.4 80, 82.5 85, 81 88, 80 90, 78.2 93, 76.8 90, 75 92, 73 94, 73.5 90, 74.3 82, 76 79.5, 79 79, 79.3 75, 78 70'],
  dilo: ['92 4.5, 91.7 2, 93 0, 95 -1, 97.5 2, 99.1 8, 99 11.2, 97.5 10, 95 6, 93 5.6'],
}
/** Groups of bones. The ribs, with the spine and the hips, are what the others leave. */
export const BONE_AT: Record<Boned, Partial<Record<Bone, Outline[]>>> = {
  trex: {
    skull: ['83 33.3, 90 32.1, 101 46.4, 101 71.3, 95 78.5, 88 78.5, 80 58.3, 81 47.6, 84 41.6'],
    tail: ['-1 -1.2, 10 3.6, 38 16.6, 39 35.7, 34 39.2, 20 35.7, -1 9.5'],
    legs: ['39 53.5, 46 51.1, 51.5 47.6, 56.5 51.1, 58 71.3, 63 88, 72 93.9, 72 103.4, 58 101.1, 50 76.1, 45 73.7, 42 95.1, 30 95.1, 32 69, 40 65.4'],
    arms: ['68 49.9, 73.5 53.5, 74.5 67.8, 74 82, 67 76.1, 68 59.5'],
  },
  tri: {
    skull: ['58 -1, 62 -1, 65 10, 72 24, 101 12, 101 34, 92 36, 97 50, 95 61, 72 61, 70.5 53, 66 47, 59 44, 55 42, 55 25'],
    tail: ['6 35, 12.5 34, 13 50, 10 62, 2 80, -1 80, -1 74, 7 58, 8 45'],
    legs: ['13 36, 18 38, 26 54, 29 54, 28 42, 25 30, 24 25, 28 24.5, 30.5 45, 36 52, 36 65, 33 66, 37.5 79, 37.5 93, 30 93, 24 68, 13 44'],
    arms: ['46 47, 55 44, 59 44.5, 66 47.5, 70 53.5, 71 58, 71 66, 64 66, 57 56, 53 60, 51 72, 54.5 90, 52 101, 44 101, 41 73, 46 64'],
  },
  stego: {
    skull: ['88 51.5, 101 55, 101 64, 88 60'],
    tail: ['-1 85, 4 78, 12 83, 17 79.5, 20.5 75, 24.5 70, 27.5 63, 30.5 57, 33.5 51, 35 46, 38.5 41, 42 50, 37 64, 26 80, 14 95, -1 97'],
    legs: ['46.5 38, 51 38, 60 64, 62.5 101, 57 101, 57 74, 51 57, 50 76, 45 96, 40 96, 41 84, 46 72, 45 58'],
    arms: ['73 74, 74.5 63, 81 55, 84 60, 83.5 70, 80 80, 81.5 101, 75 101, 73 85'],
    back: ['17 79, 15 77, 26 45, 29 22, 42 -1, 70 -1, 82 20, 95 47, 95 53, 90 54, 85 49, 81 42.5, 78 36, 74 29, 70 22, 63 18.5, 55 18.5, 46 21, 41 30, 37 36, 34 41, 34.5 45.5, 33 50.5, 30 56.5, 27 62.5, 24 69.5, 20 74.5'],
  },
  raptor: {
    skull: ['86 34.3, 94 38.7, 101 55.2, 101 61.9, 92.5 63, 94.5 76.2, 89 76.2, 84 51.9, 85.5 43.1'],
    tail: ['-1 -1.1, 10 3.3, 40 27.6, 50 30.9, 50 46.4, 40 40.9, 10 16.6, -1 4.4'],
    legs: ['55 40.3, 58 38.7, 61 60.8, 60 68.5, 52.5 84, 62 93.9, 62 102.8, 48 102.8, 47 79.6, 55.5 67.4, 57 59.7'],
    arms: ['62.5 70.7, 66 55.2, 73 54.1, 74 68.5, 81.5 77.3, 81.5 96.1, 73 100.6, 66 96.1, 61.5 79.6'],
  },
  spino: {
    skull: ['83 37.8, 90 37.8, 101 60.8, 101 76.8, 92 81.4, 91.5 92.9, 86 92.9, 78 55, 78 47, 82 47'],
    tail: ['-1 67.7, 5 70, 20 73.4, 26 58.5, 30.5 63.1, 24 83.7, 3 87.7, -1 76.8'],
    legs: ['24.5 84.9, 32 72.2, 45 68.2, 46.5 75.7, 36 90.6, 27 102.1, 18 96.3, 22 86'],
    arms: ['53 60.8, 58 58.5, 62 72.2, 71 83.7, 71 95.2, 60 88.3, 56 72.2'],
    back: ['27.5 52.8, 34 41.9, 42 35, 52 35, 57.5 33.3, 57 18.3, 49 -1.1, 40 3.4, 30 20.6'],
  },
  carno: {
    skull: ['76 5, 90 -1, 95 3, 94 18, 101 18, 101 26, 92 31, 84 29, 80 26.5, 77 21, 78 14'],
    tail: ['22 35, 23 46, 15 53, 6 60, 4 68, 10 70, 8 76, 2 76, -1 70, -1 56, 8 44, 15 37'],
    legs: ['25 40, 31 39.5, 33 45, 32.5 55, 32 68, 30 74, 23 82, 27 96, 27 101, 17 101, 17 75, 25 67, 26 64, 23 63, 24 58, 25.5 50', '36 41.5, 49 52, 51.5 62, 46 68, 42 80, 43 90, 52.5 96, 52 101, 40 101, 36 92, 36 78, 43 64, 44 57, 37.5 48'],
  },
  compso: {
    skull: ['91 0, 97 -1, 101 4, 101 15, 93 17, 90.5 10'],
    tail: ['-1 57, -1 52, 12 43, 30 22, 38 12, 47 9, 53.5 9, 53 22, 49 26, 40 24, 28 32, 14 47, 3 54'],
    legs: ['55.5 17, 60 15, 62 17, 66 24, 67.5 32, 64 50, 64 60, 71.5 90, 71.5 101, 68 101, 64 82, 60.5 66, 62.5 45, 59.5 39, 59 36, 57.5 44, 50 64, 49.5 85, 51 101, 45 101, 45 80, 47.5 63, 56 42, 56 34, 55 30'],
    arms: ['77.5 43, 83 42, 85.5 47, 84 60, 87 68, 86 76, 83 68, 82 80, 76.5 63, 78.5 52'],
  },
}
/** Around the ribs: they have no outline of their own. */
const RIBS: Record<Boned, Outline[]> = { trex: ['34 12, 84 12, 84 72, 34 72'], tri: ['5 2, 58 2, 58 63, 5 63'], stego: ['32 14, 88 14, 88 66, 32 66'], raptor: ['49 16, 87 16, 87 68, 49 68'], spino: ['24 30, 84 30, 84 80, 24 80'], carno: ['22 18, 80 18, 80 66, 22 66'], compso: ['54 8, 92 8, 92 46, 54 46'] }

const pointsOf = (o: Outline) => o.split(', ').map(p => p.split(' ').map(Number) as [number, number])
const path = (o: Outline) => { const p = pointsOf(o); return [...p, p[0]!].map(([x, y]) => `${x}% ${y}%`).join(', ') }
/** Only what lies within these. */
export const within = (all: readonly Outline[]) => `polygon(evenodd, ${all.map((o, i) => i ? `${path(o)}, ${path(all[0]!).split(', ')[0]}` : path(o)).join(', ')})`
/** All but what lies within these. */
export const without = (all: readonly Outline[]) => `polygon(evenodd, -2% -2%, 102% -2%, 102% 102%, -2% 102%, -2% -2%${all.map(o => `, ${path(o)}, -2% -2%`).join('')})`
/** The smallest box around them, in hundredths of the picture. */
export function boxOf(all: readonly Outline[]) {
  const p = all.flatMap(pointsOf), of = (i: 0 | 1) => p.map(q => Math.max(0, Math.min(100, q[i]))), [x, y] = [Math.min(...of(0)), Math.min(...of(1))]
  return { x, y, w: Math.max(...of(0)) - x, h: Math.max(...of(1)) - y }
}
/** One group of bones of a skeleton that comes apart in these: what is seen of the picture, and the box around that. */
export function boneOf(d: Boned, bone: Bone, all: readonly Bone[]) {
  const own = BONE_AT[d][bone]
  return own ? { clip: within(own), box: boxOf(own) } : { clip: without(all.flatMap(b => BONE_AT[d][b] ?? [])), box: boxOf(RIBS[d]) }
}
/** One half of it, by where it is cut. */
export const halfOf = (d: Dino, half: 'head' | 'tail'): Outline[] => { const [x, top] = LIVING[d].cut; return [half === 'tail' ? `-1 ${top - 1}, ${x} ${top - 1}, ${x} 101, -1 101` : `${x} -1, 101 -1, 101 101, ${x} 101`] }
