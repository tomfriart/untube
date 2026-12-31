/** The pictures in the game with the dinosaurs: themselves, whole or in part, their bones, their eggs, and what they eat. */
import type { CSSProperties } from 'preact'
import { boneOf, boxOf, halfOf, LIVING, PART_AT, SKELETON, within, without, type Photo } from './dinopics'
import type { Bone, Boned, Dino, Food, PART } from './dinos'

type Style = CSSProperties
/** As large as fits in a place of these proportions. */
const fit = (wide: number, place: number): Style => wide > place ? { width: '100%', height: `${place / wide * 100}%` } : { height: '100%', width: `${wide / place * 100}%` }
/** The same picture several times over itself: `clip` is what is seen of it, `dark` its shadow. */
interface Layer { clip?: string; dark?: boolean; faint?: boolean }
const Layers = ({ of: { src, wide }, place, name, all, voice }: { of: Photo; place: number; /** Stands there when the picture does not come. */ name: string; all: readonly Layer[]; voice?: Dino | undefined }) => (
  <span class="dino-photo" data-voice={voice} style={fit(wide, place)}>{all.map((l, i) => <img key={i} src={src} alt={i ? '' : name} draggable={false} data-dark={l.dark ? '' : undefined} data-faint={l.faint ? '' : undefined} style={l.clip && { clipPath: l.clip }} />)}</span>
)
/** A part of a picture, as large as fits in its tile. */
function Cut({ of: { src, wide }, clip, box: { x, y, w, h }, place, name }: { of: Photo; clip: string; box: { x: number; y: number; w: number; h: number }; place: number; name: string }) {
  return <span class="dino-photo dino-cut" style={fit(w * wide / h, place)}><img src={src} alt={name} draggable={false} style={{ width: `${10_000 / w}%`, height: `${10_000 / h}%`, left: `${-x / w * 100}%`, top: `${-y / h * 100}%`, clipPath: clip }} /></span>
}

interface Seen { of: Dino; name: string; /** So wide for its height is where it stands. */ place: number }
const outlines = (d: Dino) => PART_AT[d as keyof typeof PART]
/** Itself; only its shadow; or without what only it has, or without one half, of which one sees the shadow. */
export const DinoPic = ({ of: d, name, place, shadow, lacks, helps = true }: Seen & { shadow?: boolean; lacks?: 'part' | 'head' | 'tail' | undefined; helps?: boolean }) => {
  const gone = lacks && (lacks === 'part' ? outlines(d) : halfOf(d, lacks))
  return <Layers of={LIVING[d]} place={place} name={name} voice={shadow ? undefined : d} all={shadow ? [{ dark: true }] : gone ? [{ clip: without(gone) }, ...(helps ? [{ clip: within(gone), dark: true }] : [])] : [{}]} />
}
export const PartPic = ({ of: d, name, place }: Seen) => <Cut of={LIVING[d]} clip={within(outlines(d))} box={boxOf(outlines(d))} place={place} name={name} />
export const HalfPic = ({ of: d, half, name, place }: Seen & { half: 'head' | 'tail' }) => { const o = halfOf(d, half); return <Cut of={LIVING[d]} clip={within(o)} box={boxOf(o)} place={place} name={name} /> }
/** One group of the bones of a skeleton that comes apart in these. */
export const BonePic = ({ of: d, bone, all, name, place }: Omit<Seen, 'of'> & { of: Boned; bone: Bone; all: readonly Bone[] }) => { const { clip, box } = boneOf(d, bone, all); return <Cut of={SKELETON[d]} clip={clip} box={box} place={place} name={name} /> }
/** All its bones; when it comes apart in these, those that are there, and of the others where they go. */
export const Skeleton = ({ of: d, all, has = [], place }: { of: Boned; all?: readonly Bone[]; has?: readonly string[]; place: number }) => (
  <Layers of={SKELETON[d]} place={place} name="" all={!all || all.every(b => has.includes(b)) ? [{}] : all.map(b => ({ clip: boneOf(d, b, all).clip, faint: !has.includes(b) }))} />
)

/** `cracks`: 0 is whole, 3 is open, with the little one looking out. */
export function EggPic({ of: d, cracks }: { of: Dino; cracks: number }) {
  const { src, wide, skin, head: { box: [x, y, w, h], turn, long, at: [ax, ay], neck } } = LIVING[d], high = h * long / (w * wide), shell = '#fff7e6', spots = [[42, 48, 8], [74, 40, 6], [80, 72, 9], [48, 84, 7], [62, 62, 5]]
  if (cracks < 3) return <svg class="dino-pic" viewBox="0 0 120 120" aria-hidden="true"><path d="M60 10Q92 24 96 68 94 108 60 110 26 108 24 68 28 24 60 10z" fill={shell} />{spots.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={skin} />)}<path d="M60 10Q92 24 96 68 94 108 60 110 100 80 60 10z" fill="#c9a86a" opacity=".22" />{cracks > 0 && <path d="M25 62l12-8 10 10 12-12 11 12" fill="none" stroke="#6b5330" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round" />}{cracks > 1 && <path d="M70 64l11-9 14 10M59 52l4-14-8-10" fill="none" stroke="#6b5330" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round" />}</svg>
  return <svg class="dino-pic" viewBox="17 29 84 84" aria-hidden="true"><path d="M24 70l12-9 12 10 12-10 12 10 12-10 12 9z" fill="#e8d6ae" /><g transform={`rotate(${turn} ${ax} ${ay})`}><svg x={ax} y={ay - high * neck} width={long} height={high} viewBox={`${x * wide} ${y} ${w * wide} ${h}`}><image href={src} width={100 * wide} height="100" preserveAspectRatio="none" /></svg></g><path d="M24 70l12 9 12-10 12 10 12-10 12 10 12-9Q95 108 60 110 25 108 24 70z" fill={shell} /><circle cx="48" cy="92" r="7" fill={skin} /><circle cx="78" cy="88" r="6" fill={skin} /></svg>
}
export const FoodPic = ({ of: f }: { of: Food }) => <svg class="dino-pic" viewBox="0 0 100 100" aria-hidden="true">{f === 'plants' ? <><path d="M50 94Q46 60 52 30" fill="none" stroke="#2f8f4a" stroke-width="6" stroke-linecap="round" /><path d="M52 34Q36 26 36 6 58 8 60 28zM50 56Q22 58 10 38 34 28 52 48zM52 52Q60 30 88 30 82 54 56 60zM49 80Q26 84 14 68 36 58 51 72zM51 76Q64 58 86 64 78 82 53 84z" fill="#4cc06b" /><path d="M46 52Q30 48 20 42M58 54Q70 44 80 36M46 76Q34 74 24 70M58 80Q68 72 78 68" fill="none" stroke="#2f8f4a" stroke-width="3" stroke-linecap="round" /></>
  : f === 'meat' ? <><path d="M66 60 84 78Q92 74 94 82 95 88 89 89 88 95 82 94 74 92 78 84L60 66z" fill="#fff6e0" stroke="#d9c79c" stroke-width="2.500" /><path d="M14 40Q14 14 42 12 70 14 74 40 74 64 62 70 40 76 24 66 14 56 14 40z" fill="#c9553f" /><path d="M24 38Q26 22 42 21 58 23 62 38 62 52 50 58 34 60 27 52z" fill="#e88672" /></>
    : <><path d="M70 50 94 30Q90 50 94 70z" fill="#3f7fc9" /><path d="M6 50Q28 22 58 30 74 38 78 50 74 62 58 70 28 78 6 50z" fill="#5fa8ee" /><path d="M12 54Q34 72 58 66 70 62 76 52 50 60 12 54z" fill="#d6eaff" /><path d="M40 30Q50 14 62 22 60 28 58 32z" fill="#3f7fc9" /><circle cx="24" cy="45" r="5" fill="#fff" /><circle cx="23" cy="45" r="2.800" fill="#1b2350" /><path d="M36 38Q42 50 36 62" fill="none" stroke="#3f7fc9" stroke-width="3" stroke-linecap="round" /></>}</svg>
export const Brush = () => <svg class="dino-pic" viewBox="0 0 100 100" aria-hidden="true"><path d="M52 44 82 8q6-5 11 0t-1 11L62 54z" fill="#c98a4b" /><path d="M42 42 62 62 54 70 32 50z" fill="#8d97ad" /><path d="M32 50 54 70Q46 92 14 94 6 94 8 88 22 78 24 62z" fill="#f3dfae" /><path d="M20 86Q32 78 36 62M34 86Q42 78 46 68" fill="none" stroke="#cdb070" stroke-width="3" stroke-linecap="round" /></svg>
