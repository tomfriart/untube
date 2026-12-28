/** The dinosaurs, looking to the right in a drawing of 200 by 150. Each is told by where its body, tail, neck, head and legs are; its skin and its bones follow from that, so that they always fit. */
import type { ComponentChildren } from 'preact'
import type { Bone, Dino, Food } from './dinos'

type P = readonly [number, number]
type HeadKind = 'meat' | 'long' | 'beak' | 'duck' | 'small'
interface Build { skin: string; dark: string; light: string; /** Middle, half its width and height, and how it is tilted. */ body: readonly [number, number, number, number, number]; tail: readonly [P, P, P]; /** How thick it begins and ends. */ thick: P; neck: readonly [P, P, P]; wide: P; head: P; size: number; kind: HeadKind; leg: readonly P[]; legs: number; arm: readonly P[]; arms: number }
const BUILD: Record<Dino, Build> = {
  trex: { skin: '#7fb84a', dark: '#568f2c', light: '#dcefb4', body: [86, 78, 37, 25, -20], tail: [[64, 84], [32, 94], [6, 70]], thick: [32, 3], neck: [[108, 66], [122, 54], [132, 44]], wide: [32, 26], head: [146, 38], size: 1.2, kind: 'meat', leg: [[78, 92], [94, 110], [80, 126], [98, 138]], legs: 22, arm: [[116, 76], [128, 86], [137, 82]], arms: 8 },
  tri: { skin: '#f4a052', dark: '#c97328', light: '#ffe2ba', body: [88, 86, 46, 28, 0], tail: [[48, 86], [24, 90], [8, 110]], thick: [32, 3], neck: [[124, 82], [138, 82], [150, 86]], wide: [36, 28], head: [158, 88], size: 1.15, kind: 'beak', leg: [[62, 98], [60, 138]], legs: 21, arm: [[114, 100], [116, 138]], arms: 19 },
  stego: { skin: '#52b8a9', dark: '#2f8578', light: '#cbeee8', body: [88, 84, 46, 30, 0], tail: [[48, 86], [24, 86], [6, 64]], thick: [32, 3], neck: [[124, 92], [144, 104], [158, 106]], wide: [28, 16], head: [168, 107], size: .85, kind: 'small', leg: [[64, 98], [62, 138]], legs: 21, arm: [[114, 102], [116, 138]], arms: 17 },
  brachio: { skin: '#6f9ef2', dark: '#4571c9', light: '#d8e5ff', body: [82, 92, 42, 26, -6], tail: [[46, 94], [22, 94], [6, 122]], thick: [30, 3], neck: [[112, 86], [142, 64], [148, 24]], wide: [34, 14], head: [158, 20], size: .85, kind: 'small', leg: [[60, 104], [58, 138]], legs: 20, arm: [[106, 100], [108, 138]], arms: 18 },
  ankylo: { skin: '#c0936a', dark: '#8a5f38', light: '#f1dfc8', body: [90, 98, 50, 25, 0], tail: [[46, 100], [28, 102], [14, 88]], thick: [24, 9], neck: [[132, 102], [142, 102], [152, 103]], wide: [30, 24], head: [160, 104], size: 1, kind: 'beak', leg: [[64, 112], [62, 138]], legs: 19, arm: [[116, 112], [118, 138]], arms: 17 },
  para: { skin: '#ea86ae', dark: '#bb4f7d', light: '#ffdfeb', body: [84, 82, 40, 26, -14], tail: [[52, 90], [28, 96], [6, 84]], thick: [30, 3], neck: [[112, 72], [130, 66], [138, 50]], wide: [28, 17], head: [150, 48], size: 1, kind: 'duck', leg: [[74, 96], [88, 112], [76, 126], [92, 138]], legs: 21, arm: [[110, 90], [120, 106], [116, 126]], arms: 11 },
  raptor: { skin: '#f4c63e', dark: '#c2930f', light: '#fff2c4', body: [86, 84, 32, 19, -16], tail: [[62, 90], [38, 96], [12, 80]], thick: [22, 4], neck: [[108, 78], [122, 70], [128, 54]], wide: [20, 15], head: [140, 48], size: .95, kind: 'meat', leg: [[80, 94], [96, 110], [82, 126], [98, 138]], legs: 15, arm: [[106, 88], [118, 100], [130, 94]], arms: 8 },
  spino: { skin: '#9684e6', dark: '#6650b8', light: '#e2dbff', body: [84, 88, 43, 23, -8], tail: [[48, 94], [26, 98], [4, 88]], thick: [28, 3], neck: [[116, 80], [134, 74], [142, 60]], wide: [26, 18], head: [152, 56], size: 1, kind: 'long', leg: [[72, 100], [86, 114], [74, 127], [90, 138]], legs: 18, arm: [[110, 98], [122, 110], [132, 106]], arms: 9 },
}
const HEAD: Record<HeadKind, { skull: string; jaw?: string; mouth: string; teeth?: string; eye: P; nose: P }> = {
  meat: { skull: 'M-18-4Q-16-17 0-18 8-18 14-12L24-9Q32-6 31 2 30 7 24 7H-8Q-18 6-18-4z', jaw: 'M-12 4H24Q22 14 10 14H-2Q-12 14-14 5z', mouth: 'M-2 6H28', teeth: 'M4 6l3 5 3-5zM12 6l3 5 3-5zM20 6l3 5 3-5z', eye: [1, -7], nose: [25, -3] },
  long: { skull: 'M-18-4Q-16-16-2-16 6-15 12-8L36-5Q44-3 43 3 42 7 36 7H-8Q-18 6-18-4z', jaw: 'M-12 4H36Q34 12 22 12H-2Q-12 12-14 5z', mouth: 'M0 6H40', teeth: 'M8 6l2.500 4 2.500-4zM16 6l2.500 4 2.500-4zM24 6l2.500 4 2.500-4zM32 6l2.500 4 2.500-4z', eye: [-2, -6], nose: [36, -1] },
  beak: { skull: 'M-20-2Q-18-16-2-15 8-14 14-7 24-3 26 5 26 12 20 13 17 9 12 11H-6Q-20 12-20-2z', mouth: 'M4 5Q10 9 17 8', eye: [-1, -4], nose: [18, 0] },
  duck: { skull: 'M-16-2Q-14-13 0-12 8-11 12-5 22-4 29-2 33 4 27 8 14 11-4 10-16 9-16-2z', mouth: 'M5 4Q15 8 27 4', eye: [0, -3], nose: [21, -1] },
  small: { skull: 'M-14-1Q-13-12-1-12 8-11 12-5 20-2 20 4 18 10 8 10H-4Q-14 9-14-1z', mouth: 'M5 4Q11 8 17 4', eye: [1, -3], nose: [15, 0] },
}
const n = (v: number) => Math.round(v * 10) / 10, mid = ([a, c, b]: readonly [P, P, P], t: number): P => [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1]]
/** Along a bend, thinner and thinner, with a round end. */
function taper(bend: readonly [P, P, P], [from, to]: P) {
  const left: string[] = [], right: string[] = [], N = 16
  for (let i = 0; i <= N; i++) { const t = i / N, [x, y] = mid(bend, t), [ax, ay] = mid(bend, Math.max(0, t - .02)), [bx, by] = mid(bend, Math.min(1, t + .02)), l = Math.hypot(bx - ax, by - ay) || 1, w = (from + (to - from) * t) / 2, nx = -(by - ay) / l * w, ny = (bx - ax) / l * w; left.push(`${n(x + nx)} ${n(y + ny)}`); right.unshift(`${n(x - nx)} ${n(y - ny)}`) }
  return `M${left.join('L')}A${n(to / 2)} ${n(to / 2)} 0 0 0 ${right.join('L')}z`
}
const road = (all: readonly P[]) => `M${all.map(p => p.join(' ')).join('L')}`
/** A point on the edge of the body, at so many degrees from its right; and one within it. */
const edge = ([cx, cy, rx, ry, tilt]: Build['body'], degrees: number, part = 1): P => { const a = degrees * Math.PI / 180, r = tilt * Math.PI / 180, x = Math.cos(a) * rx * part, y = Math.sin(a) * ry * part; return [cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)] }

/** What only that one has: what lies behind it, and what before it. */
type Drawn = readonly [string, string]
const plate = (x: number, y: number, s: number, turn: number) => { const a = turn * Math.PI / 180, at = (u: number, v: number) => `${n(x + (u * Math.cos(a) - v * Math.sin(a)) * s)} ${n(y + (u * Math.sin(a) + v * Math.cos(a)) * s)}`; return `M${at(-9, 6)}L${at(-11, -8)}L${at(0, -24)}L${at(11, -8)}L${at(9, 6)}z` }
const SPECIAL: Partial<Record<Dino, { behind: Drawn[]; front: Drawn[] }>> = {
  tri: { behind: [['M146 108Q122 104 122 74 124 48 142 44 160 46 164 72 166 96 146 108z', '#c96f3a'], ['M145 98Q131 94 131 74 133 58 143 55 153 58 156 74 157 92 145 98z', '#ffc98a']], front: [['M156 76Q166 66 170 48 176 64 166 80z', '#fff6e0'], ['M164 78Q176 70 184 56 186 72 173 84z', '#fff6e0'], ['M176 87Q182 82 185 74 189 84 184 91z', '#fff6e0']] },
  stego: { behind: [[plate(52, 66, .75, -34), '#f2743d'], [plate(68, 56, .95, -16), '#f2743d'], [plate(88, 52, 1.1, 0), '#f2743d'], [plate(108, 57, .95, 18), '#f2743d'], [plate(125, 70, .75, 38), '#f2743d'], [plate(32, 78, .55, -30), '#f2743d'], ['M12 72L-2 62 14 64zM10 66L6 48 18 62z', '#fff6e0']], front: [] },
  ankylo: { behind: [], front: [['M14 72Q26 70 27 84 28 100 14 102 2 100 2 86 2 73 14 72z', '#7a5030'], ['M9 80Q13 76 18 78', '#b98a5c']] },
  para: { behind: [['M150 36Q132 30 112 10 104 8 106 18 122 40 144 52z', '#8a5bd6'], ['M144 40Q130 34 113 17', '#c9a8ff']], front: [] },
  raptor: { behind: [['M14 78Q-4 70 0 54 14 58 22 76zM12 82Q-10 82-8 66 8 68 20 80zM14 86Q-4 96-8 84 4 78 18 82z', '#3f8cff'], ['M130 38Q118 32 116 18 130 20 138 32zM134 34Q128 22 134 12 142 20 142 32z', '#f2543d']], front: [['M112 92Q104 108 112 120 120 112 122 100zM120 98Q116 114 126 122 132 110 128 98z', '#3f8cff']] },
  spino: { behind: [['M48 82Q56 24 88 18 118 22 122 72z', '#ff9a6b'], ['M62 74Q66 44 74 28M80 68Q84 40 87 22M98 68Q100 42 101 24M112 70Q112 52 110 36', '#e0683a']], front: [] },
}
/** What is a line and not a plane. */
const isLine = (d: string) => !d.endsWith('z')
const special = (list: readonly Drawn[] | undefined, how?: { fill: string; stroke: string; dash?: string }): ComponentChildren => list?.map(([d, c]) => isLine(d) ? how ? null : <path key={d} d={d} fill="none" stroke={c} stroke-width="4" stroke-linecap="round" /> : <path key={d} d={d} fill={how?.fill ?? c} {...(how && { stroke: how.stroke, 'stroke-width': 2.500, 'stroke-dasharray': how.dash, 'stroke-linejoin': 'round' as const })} />)

const limb = (all: readonly P[], w: number, colour: string, by = 0) => <g transform={by ? `translate(${by} -2)` : undefined} fill="none" stroke={colour} stroke-linecap="round" stroke-linejoin="round">{all.length === 2 ? <><path d={road(all)} stroke-width={w} stroke-linecap="butt" /><path d={`M${all[1]![0] - w * .3} ${all[1]![1]}h${w * .9}`} stroke-width={w * .5} /></>
  : <><path d={road(all.slice(0, 2))} stroke-width={w} /><path d={road(all.slice(1, 3))} stroke-width={w * .62} />{all[3] && <path d={road([all[2]!, [all[2]![0] + 2, all[3][1]], all[3]])} stroke-width={w * .5} />}</>}</g>

export type Face = 'awake' | 'glad' | 'asleep'
/** `without`: what only it has is missing, and one sees where it goes. `young`: with a large head. */
export function DinoShape({ of: d, face = 'awake', without, young }: { of: Dino; face?: Face; without?: boolean; young?: boolean }) {
  const b = BUILD[d], h = HEAD[b.kind], own = SPECIAL[d], ghost = without ? { fill: 'rgb(255 255 255 / .5)', stroke: '#8a6a3a', dash: '5 5' } : undefined, s = b.size * (young ? 1.32 : 1), [cx, cy, rx, ry, tilt] = b.body, [ex, ey] = h.eye, r = 6.500 / b.size ** .5
  return (
    <g data-voice={face === 'asleep' ? undefined : young ? 'little' : d}>
      {limb(b.leg, b.legs, b.dark, b.leg.length === 2 ? 16 : 12)}{limb(b.arm, b.arms, b.dark, b.arm.length === 2 ? 14 : 8)}
      {special(own?.behind, ghost)}
      <path d={taper(b.tail, b.thick)} fill={b.skin} /><path d={taper(b.neck, b.wide)} fill={b.skin} /><ellipse cx={cx} cy={cy} rx={rx} ry={ry} transform={`rotate(${tilt} ${cx} ${cy})`} fill={b.skin} />
      <ellipse cx={cx + 3} cy={cy + ry * .38} rx={rx * .74} ry={ry * .52} transform={`rotate(${tilt} ${cx} ${cy})`} fill={b.light} />
      {d === 'ankylo' ? [200, 224, 248, 272, 296, 320, 342].map(a => { const [x, y] = edge(b.body, a, .96); return <path key={a} d={`M${n(x - 9)} ${n(y + 4)}Q${n(x)} ${n(y - 17)} ${n(x + 9)} ${n(y + 4)}z`} fill={b.dark} /> }) : [214, 248, 282, 316].map((a, i) => { const [x, y] = edge(b.body, a, .68); return <ellipse key={a} cx={n(x)} cy={n(y)} rx={i % 2 ? 4 : 6} ry={i % 2 ? 3 : 4.500} fill={b.dark} opacity=".55" /> })}
      {limb(b.leg, b.legs, b.skin)}{limb(b.arm, b.arms, b.skin)}
      <g transform={`translate(${b.head.join(' ')}) scale(${s})`}>
        {h.jaw && <path d={h.jaw} fill={b.light} />}<path d={h.skull} fill={b.skin} />{h.teeth && <path d={h.teeth} fill="#fff" />}
        {b.kind === 'beak' && <path d="M14-7Q24-3 26 5 26 12 20 13 17 9 14 10z" fill={b.dark} />}
        <circle cx={h.nose[0]} cy={h.nose[1]} r="1.600" fill="#2b2350" opacity=".7" />
        <path d={h.mouth} fill="none" stroke="#2b2350" stroke-width="2" stroke-linecap="round" />
        {face === 'awake' ? <><circle cx={ex} cy={ey} r={r} fill="#fff" /><circle cx={ex + 1.500} cy={ey + .5} r={r * .56} fill="#2b2350" /><circle cx={ex + 2.600} cy={ey - 1} r={r * .2} fill="#fff" /></> : <path d={face === 'glad' ? `M${ex - r} ${ey + 1.500}q${r}-${r * 1.6} ${r * 2} 0` : `M${ex - r} ${ey}q${r} ${r} ${r * 2} 0`} fill="none" stroke="#2b2350" stroke-width="2.600" stroke-linecap="round" />}
        <circle cx={ex + 3} cy={ey + r + 3} r="2.600" fill="#ff8f8f" opacity=".6" />
      </g>
      {special(own?.front, ghost)}
    </g>
  )
}
const IVORY = '#fbf1d9', EDGE = '#b99a62'
const knob = ([x, y]: P, r: number) => <circle cx={n(x)} cy={n(y)} r={n(r)} fill={IVORY} stroke={EDGE} stroke-width="1.500" />
const stick = (all: readonly P[], w: number) => <>{all.slice(1).map((p, i) => <g key={i}><path d={road([all[i]!, p])} stroke={EDGE} stroke-width={w + 3} stroke-linecap="round" /><path d={road([all[i]!, p])} stroke={IVORY} stroke-width={w} stroke-linecap="round" /></g>)}{all.map((p, i) => <g key={`k${i}`}>{knob(p, w * .72)}</g>)}</>
/** One group of its bones. */
export function BoneShape({ of: d, bone }: { of: Dino; bone: Bone }): ComponentChildren {
  const b = BUILD[d], h = HEAD[b.kind], own = SPECIAL[d], how = { fill: IVORY, stroke: EDGE }, spine = (bend: readonly [P, P, P], from: number, to: number, r0: number, r1: number, many: number) => Array.from({ length: many }, (_, i) => { const t = from + (to - from) * i / (many - 1); return <g key={i}>{knob(mid(bend, t), r0 + (r1 - r0) * i / (many - 1))}</g> })
  if (bone === 'skull') return <>{(d === 'tri' || d === 'para') && special(own!.behind, how)}<g transform={`translate(${b.head.join(' ')}) scale(${b.size})`} stroke={EDGE} stroke-width="1.500" stroke-linejoin="round">{h.jaw && <path d={h.jaw} fill={IVORY} />}<path d={h.skull} fill={IVORY} />{h.teeth && <path d={h.teeth} fill="#fff" />}<path d={h.mouth} fill="none" /><circle cx={h.eye[0]} cy={h.eye[1]} r="5" fill="#6b5330" stroke="none" /><circle cx={h.nose[0]} cy={h.nose[1]} r="2" fill="#6b5330" stroke="none" /></g>{d === 'tri' && special(own!.front, how)}</>
  if (bone === 'tail') return <>{spine(b.tail, .02, .98, 5.500, 2, 9)}{d === 'ankylo' && special(own!.front, how)}</>
  if (bone === 'ribs') {
    const top = [200, 218, 236, 254, 272, 290, 308, 326, 342].map(a => edge(b.body, a, .86))
    return <>{[222, 240, 258, 276, 294, 312].map((a, i) => { const [x, y] = edge(b.body, a, .84), [u, v] = edge(b.body, 180 - (a - 180), .8 - i % 2 * .04), bend = `M${n(x)} ${n(y)}Q${n((x + u) / 2 + 9)} ${n((y + v) / 2)} ${n(u)} ${n(v)}`; return <g key={a} fill="none" stroke-linecap="round"><path d={bend} stroke={EDGE} stroke-width="6.500" /><path d={bend} stroke={IVORY} stroke-width="3.500" /></g> })}{top.map((p, i) => <g key={i}>{knob(p, 5)}</g>)}{spine(b.neck, .1, .92, 4.800, 3.600, d === 'brachio' ? 8 : 4)}</>
  }
  if (bone === 'back') return <>{special(d === 'stego' ? own!.behind : [], how)}{d === 'spino' && [56, 68, 80, 92, 104, 116].map((x, i) => <g key={x}>{stick([[x, 74 - i * 1.500], [x + (i - 2.500) * 2, [40, 26, 18, 18, 26, 42][i]!]], 3.500)}</g>)}</>
  const [all, w, by] = bone === 'legs' ? [b.leg, b.legs, 13] as const : [b.arm, b.arms, 11] as const, quad = all.length === 2, joints: readonly P[] = quad ? [all[0]!, [all[0]![0] + 3, (all[0]![1] + all[1]![1]) / 2], all[1]!] : all
  return <>{[by, 0].map(x => <g key={x} fill="none" transform={`translate(${x} ${x ? -2 : 0})`} opacity={x ? .75 : 1}>{stick(joints, Math.max(3, w * .26))}{quad && stick([all[1]!, [all[1]![0] + 8, all[1]![1]]], 3.500)}</g>)}</>
}

/** Where such a group lies in the drawing, with some room around it. */
export function boneBox(d: Dino, bone: Bone) {
  const b = BUILD[d], [cx, cy, rx, ry] = b.body, along = (bend: readonly [P, P, P], w: number): P[] => [0, .25, .5, .75, 1].flatMap(t => { const [x, y] = mid(bend, t); return [[x - w, y - w], [x + w, y + w]] as P[] }), [hx, hy] = b.head, s = b.size
  const all: P[] = bone === 'skull' ? [[hx - 21 * s, hy - 19 * s], [hx + (b.kind === 'long' ? 44 : 33) * s, hy + 15 * s], ...(d === 'tri' ? [[121, 43], [190, 109]] as P[] : d === 'para' ? [[104, 8]] as P[] : [])]
    : bone === 'tail' ? [...along(b.tail, 7), ...(d === 'ankylo' ? [[1, 70], [28, 103]] as P[] : [])] : bone === 'ribs' ? [[cx - rx, cy - ry - 4], [cx + rx, cy + ry], ...along(b.neck, 6)]
      : bone === 'back' ? d === 'stego' ? [[-4, 24], [142, 88]] : [[46, 12], [130, 82]] : (bone === 'legs' ? b.leg : b.arm).flatMap(([x, y]) => [[x - 8, y - 9], [x + 22, y + 6]] as P[])
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}
const PART_BOX: Partial<Record<Dino, string>> = { tri: '118 40 72 72', stego: '20 8 124 84', ankylo: '-3 70 34 34', para: '100 2 56 56', spino: '44 10 82 82' }
const Drawing = ({ box = '0 0 200 150', children }: { box?: string; children: ComponentChildren }) => <svg class="dino-pic" viewBox={box} aria-hidden="true">{children}</svg>
export const DinoPic = (p: Parameters<typeof DinoShape>[0]) => <Drawing><DinoShape {...p} /></Drawing>
/** Its feathers sit far apart: here they lie together. */
const Feathers = () => { const { behind: [tail, crest], front: [arm] } = SPECIAL.raptor!; return <Drawing box="0 0 100 100"><path d={tail![0]} fill={tail![1]} transform="translate(20 -52) scale(1.350)" /><path d={crest![0]} fill={crest![1]} transform="translate(-112 2) scale(1.350)" /><path d={arm![0]} fill={arm![1]} transform="translate(-112 -70) scale(1.350)" /></Drawing> }
export const PartPic = ({ of: d }: { of: Dino }) => d === 'raptor' ? <Feathers /> : <Drawing box={PART_BOX[d]!}>{special(d === 'stego' ? SPECIAL.stego!.behind.slice(0, 6) : SPECIAL[d]!.behind)}{special(SPECIAL[d]!.front)}</Drawing>
export const BonePic = ({ of: d, bone }: { of: Dino; bone: Bone }) => { const b = boneBox(d, bone); return <Drawing box={`${n(b.x - 3)} ${n(b.y - 3)} ${n(b.w + 6)} ${n(b.h + 6)}`}><BoneShape of={d} bone={bone} /></Drawing> }
/** All its bones, those that are there; of the others one sees where they go. */
export const Skeleton = ({ of: d, all, has }: { of: Dino; all: readonly Bone[]; has?: readonly string[] }) => <Drawing>{(['arms', 'legs', 'back', 'tail', 'ribs', 'skull'] as const).filter(b => all.includes(b)).map(b => <g key={b} opacity={!has || has.includes(b) ? 1 : .22}><BoneShape of={d} bone={b} /></g>)}</Drawing>

/** `cracks`: 0 is whole, 3 is open, with the little one looking out. */
export function EggPic({ of: d, cracks }: { of: Dino; cracks: number }) {
  const b = BUILD[d], shell = '#fff7e6', spots = [[42, 48, 8], [74, 40, 6], [80, 72, 9], [48, 84, 7], [62, 62, 5]]
  if (cracks < 3) return <svg class="dino-pic" viewBox="0 0 120 120" aria-hidden="true"><path d="M60 10Q92 24 96 68 94 108 60 110 26 108 24 68 28 24 60 10z" fill={shell} />{spots.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={b.skin} />)}<path d="M60 10Q92 24 96 68 94 108 60 110 100 80 60 10z" fill="#c9a86a" opacity=".22" />{cracks > 0 && <path d="M25 62l12-8 10 10 12-12 11 12" fill="none" stroke="#6b5330" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round" />}{cracks > 1 && <path d="M70 64l11-9 14 10M59 52l4-14-8-10" fill="none" stroke="#6b5330" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round" />}</svg>
  return <svg class="dino-pic" viewBox="0 0 120 120" aria-hidden="true"><path d="M24 70l12-9 12 10 12-10 12 10 12-10 12 9z" fill="#e8d6ae" /><g transform="translate(4 0) scale(.56 .56)"><DinoShape of={d} young /></g><path d="M24 70l12 9 12-10 12 10 12-10 12 10 12-9Q95 108 60 110 25 108 24 70z" fill={shell} /><circle cx="48" cy="92" r="7" fill={b.skin} /><circle cx="78" cy="88" r="6" fill={b.skin} /></svg>
}
export const FoodPic = ({ of: f }: { of: Food }) => <svg class="dino-pic" viewBox="0 0 100 100" aria-hidden="true">{f === 'plants' ? <><path d="M50 94Q46 60 52 30" fill="none" stroke="#2f8f4a" stroke-width="6" stroke-linecap="round" /><path d="M52 34Q36 26 36 6 58 8 60 28zM50 56Q22 58 10 38 34 28 52 48zM52 52Q60 30 88 30 82 54 56 60zM49 80Q26 84 14 68 36 58 51 72zM51 76Q64 58 86 64 78 82 53 84z" fill="#4cc06b" /><path d="M46 52Q30 48 20 42M58 54Q70 44 80 36M46 76Q34 74 24 70M58 80Q68 72 78 68" fill="none" stroke="#2f8f4a" stroke-width="3" stroke-linecap="round" /></>
  : f === 'meat' ? <><path d="M66 60 84 78Q92 74 94 82 95 88 89 89 88 95 82 94 74 92 78 84L60 66z" fill="#fff6e0" stroke="#d9c79c" stroke-width="2.500" /><path d="M14 40Q14 14 42 12 70 14 74 40 74 64 62 70 40 76 24 66 14 56 14 40z" fill="#c9553f" /><path d="M24 38Q26 22 42 21 58 23 62 38 62 52 50 58 34 60 27 52z" fill="#e88672" /></>
    : <><path d="M70 50 94 30Q90 50 94 70z" fill="#3f7fc9" /><path d="M6 50Q28 22 58 30 74 38 78 50 74 62 58 70 28 78 6 50z" fill="#5fa8ee" /><path d="M12 54Q34 72 58 66 70 62 76 52 50 60 12 54z" fill="#d6eaff" /><path d="M40 30Q50 14 62 22 60 28 58 32z" fill="#3f7fc9" /><circle cx="24" cy="45" r="5" fill="#fff" /><circle cx="23" cy="45" r="2.800" fill="#1b2350" /><path d="M36 38Q42 50 36 62" fill="none" stroke="#3f7fc9" stroke-width="3" stroke-linecap="round" /></>}</svg>
export const Brush = () => <svg class="dino-pic" viewBox="0 0 100 100" aria-hidden="true"><path d="M52 44 82 8q6-5 11 0t-1 11L62 54z" fill="#c98a4b" /><path d="M42 42 62 62 54 70 32 50z" fill="#8d97ad" /><path d="M32 50 54 70Q46 92 14 94 6 94 8 88 22 78 24 62z" fill="#f3dfae" /><path d="M20 86Q32 78 36 62M34 86Q42 78 46 68" fill="none" stroke="#cdb070" stroke-width="3" stroke-linecap="round" /></svg>
