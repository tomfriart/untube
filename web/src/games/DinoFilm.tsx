/** The short film after a level with the dinosaurs: it walks in, three things are told about it, each with its own picture, and it calls once more. */
import type { ComponentChildren } from 'preact'
import { Figure } from '../kids/Figure'
import type { Look } from '../kids/looks'
import { FACTS, SCENES, type Fact, type Piece, type Prop } from './dinofilm'
import { LIVING } from './dinopics'
import { DinoPic, FoodPic, Skeleton } from './Dinos'
import type { Boned, Dino } from './dinos'
import { boxed as box, Film, place } from './Film'
import type { Box } from './lay'
import ankyloBack from './pictures/film/ankylo-back.webp'
import ankyloClub from './pictures/film/ankylo-club.webp'
import brachioHead from './pictures/film/brachio-head.webp'
import brachioLegs from './pictures/film/brachio-legs.webp'
import carnoArm from './pictures/film/carno-arm.webp'
import carnoHead from './pictures/film/carno-head.webp'
import compsoHead from './pictures/film/compso-head.webp'
import diloHead from './pictures/film/dilo-head.webp'
import diploHead from './pictures/film/diplo-head.webp'
import diploLegs from './pictures/film/diplo-legs.webp'
import diploTail from './pictures/film/diplo-tail.webp'
import iguanoBeak from './pictures/film/iguano-beak.webp'
import iguanoHand from './pictures/film/iguano-hand.webp'
import pachyHead from './pictures/film/pachy-head.webp'
import raptorClaw from './pictures/film/raptor-claw.webp'
import raptorWing from './pictures/film/raptor-wing.webp'
import spinoHead from './pictures/film/spino-head.webp'
import spinoSail from './pictures/film/spino-sail.webp'
import stegoHead from './pictures/film/stego-head.webp'
import stegoTail from './pictures/film/stego-tail.webp'
import styracoHead from './pictures/film/styraco-head.webp'
import theriClaws from './pictures/film/theri-claws.webp'
import theriDown from './pictures/film/theri-down.webp'
import theriTop from './pictures/film/theri-top.webp'
import trexArm from './pictures/film/trex-arm.webp'
import trexHead from './pictures/film/trex-head.webp'
import triBeak from './pictures/film/tri-beak.webp'
import triHead from './pictures/film/tri-head.webp'
import { sound } from './sounds'
import { drawing } from './Thing'
import type { Words } from './words'
import './dinofilm.css'

/** So long it walks in, and so long it calls at the end. */
const WALK = 1700, CALL = 1500

/** From nearby. `at`: what it is about, in hundredths of the picture; there it comes closer. `swings`: from where it hangs. */
interface Near { src: string; wide: number; at: [number, number]; swings?: [number, number] }
const NEAR: Partial<Record<Fact | `${Dino}.${Fact}`, Near>> = {
  teeth: { src: trexHead, wide: 760 / 504, at: [80, 55] }, arms: { src: trexArm, wide: 640 / 440, at: [48, 82] }, beak: { src: triBeak, wide: 680 / 422, at: [64, 78] }, shield: { src: triHead, wide: 860 / 652, at: [24, 26] },
  spikes: { src: stegoTail, wide: 700 / 414, at: [28, 50], swings: [100, 40] }, head: { src: stegoHead, wide: 700 / 414, at: [82, 46] }, legs: { src: brachioLegs, wide: 820 / 608, at: [50, 100] }, leaves: { src: brachioHead, wide: 640 / 496, at: [84, 24] },
  armour: { src: ankyloBack, wide: 900 / 314, at: [56, 30] }, hits: { src: ankyloClub, wide: 700 / 370, at: [28, 60], swings: [100, 50] }, claw: { src: raptorClaw, wide: 640 / 332, at: [78, 55] }, wings: { src: raptorWing, wide: 760 / 548, at: [48, 60] },
  sail: { src: spinoSail, wide: 860 / 496, at: [50, 30] }, snout: { src: spinoHead, wide: 760 / 464, at: [80, 55] },
  thumb: { src: iguanoHand, wide: 700 / 392, at: [58, 58] }, 'iguano.beak': { src: iguanoBeak, wide: 700 / 466, at: [82, 56] }, whip: { src: diploTail, wide: 760 / 312, at: [30, 50], swings: [100, 40] }, pencils: { src: diploHead, wide: 700 / 428, at: [86, 42] }, trunks: { src: diploLegs, wide: 760 / 506, at: [30, 80] },
  tiny: { src: carnoArm, wide: 700 / 460, at: [52, 56] }, bull: { src: carnoHead, wide: 720 / 492, at: [70, 26] }, nose: { src: styracoHead, wide: 860 / 582, at: [82, 34] }, 'styraco.beak': { src: styracoHead, wide: 860 / 582, at: [66, 80] }, thick: { src: pachyHead, wide: 700 / 476, at: [50, 28] },
  claws: { src: theriClaws, wide: 720 / 574, at: [62, 74] }, branches: { src: theriTop, wide: 800 / 558, at: [86, 22] }, down: { src: theriDown, wide: 860 / 642, at: [30, 60] }, show: { src: diloHead, wide: 700 / 502, at: [66, 26] }, lizard: { src: compsoHead, wide: 700 / 450, at: [80, 48] },
}

const INK = '#141a33', GLASS = '#d9f3ff'
const Wheel = ({ x, y, r }: { x: number; y: number; r: number }) => <><circle cx={x} cy={y} r={r} fill={INK} /><circle cx={x} cy={y} r={r * .45} fill="#c3cad9" /></>
/** What stands beside it, each in a box of ten to the metre or a hundred, as wide and high as it is. */
const PROPS: Record<Prop, [string, ComponentChildren]> = {
  bus: ['0 0 120 31', <><rect x=".5" y="1" width="119" height="26" rx="4" fill="#ffcb2e" /><path d="M.5 18h119v3H.5z" fill="#d99a00" /><path d="M5 5h14v10H5zM22 5h14v10H22zM39 5h14v10H39zM68 5h14v10H68zM85 5h14v10H85z" fill={GLASS} /><path d="M106 5h9q4 0 4 4v8h-13z" fill={GLASS} /><path d="M56 5h9v21h-9z" fill={GLASS} stroke="#d99a00" stroke-width="1" /><path d="M116.500 21h3v3h-3z" fill="#fff" /><Wheel x={24} y={26} r={5} /><Wheel x={92} y={26} r={5} /></>],
  car: ['0 0 43 15', <><path d="M7 7 12 1.500Q12.800.6 14 .6H25q1.200 0 2 .9L33 7z" fill="#2f5fc4" /><path d="M10 6.600 13.500 2.500H19v4.100zM20.500 2.500h4L29 6.600h-8.500z" fill={GLASS} /><path d="M2 6.500H34q8 .5 8.500 4V12q0 1-1 1H1.500q-1 0-1-1V8q0-1.500 1.500-1.500z" fill="#5b9dff" /><path d="M39.500 8.500h2.500v1.700h-2.500z" fill="#fff2a8" /><Wheel x={9.500} y={12} r={3} /><Wheel x={33} y={12} r={3} /></>],
  house: ['0 0 84 74', <><path d="M60 8h9v20h-9z" fill="#8a5a34" /><path d="M9 32h66v42H9z" fill="#ffe08a" /><path d="M2 36 42 3l40 33z" fill="#ff8a6b" stroke="#ff8a6b" stroke-width="4" stroke-linejoin="round" /><path d="M36 74V52h14v22z" fill="#5b9dff" /><path d="M15 42h13v12H15zM57 42h13v12H57z" fill={GLASS} stroke="#c98a4b" stroke-width="2" /><circle cx="42" cy="22" r="5" fill={GLASS} stroke="#c98a4b" stroke-width="2" /></>],
  person: ['0 0 70 175', <><path d="M22 92h12l-2 74H20zM36 92h13l3 74H40z" fill="#2f5fc4" /><path d="M18 165h16v6q0 3-3 3H15q0-7 3-9zM40 165h14q6 3 6 9H43q-3 0-3-3z" fill={INK} /><path d="M18 50Q35 40 52 50L56 96H16z" fill="#ff8a6b" /><path d="M19 53 9 92M51 53l9-22" fill="none" stroke="#ff8a6b" stroke-width="10" stroke-linecap="round" /><circle cx="9" cy="97" r="6" fill="#f3c19b" /><circle cx="62" cy="25" r="6" fill="#f3c19b" /><path d="M30 36h11v13H30z" fill="#e6ad84" /><circle cx="35.500" cy="22" r="17" fill="#f3c19b" /><path d="M18 24Q15 2 36 2 57 2 53 24 48 12 36 13 24 12 18 24z" fill="#6b4a00" /><circle cx="30" cy="23" r="2.200" fill={INK} /><circle cx="42" cy="23" r="2.200" fill={INK} /><path d="M30 30q6 5 12 0" fill="none" stroke={INK} stroke-width="2" stroke-linecap="round" /></>],
  giraffe: ['0 0 36 50', <><path d="M7 26 4 34" stroke="#c98a4b" stroke-width="1" stroke-linecap="round" /><path d="M8 30h3v19.500H8zM12 31h2.600v18.500H12zM20 31h2.600v18.500H20zM23.500 29h3v20.500h-3z" fill="#e0a63e" /><path d="M7 26Q8 23 14 23 21 23 23 19L27 5h4.500L28 24Q27.500 32 21 32H11Q6 32 7 26z" fill="#f2bd55" /><path d="M27 6Q27 3 30 3H32L35.500 7Q36 9.500 33.500 9.500L29.500 9z" fill="#f2bd55" /><path d="M28.500 3.500 28 .8M31 3 31.200.6" stroke="#8a5a34" stroke-width="1" stroke-linecap="round" /><circle cx="31" cy="5.600" r=".7" fill={INK} /><g fill="#b36b26"><circle cx="11" cy="27" r="1.500" /><circle cx="15.500" cy="26" r="1.500" /><circle cx="14" cy="29.500" r="1.200" /><circle cx="19.500" cy="28" r="1.600" /><circle cx="24" cy="26" r="1.500" /><circle cx="25" cy="21" r="1.400" /><circle cx="26.700" cy="16" r="1.200" /><circle cx="28" cy="11.500" r="1.100" /></g><path d="M8 48h3v1.700H8zM12 48h2.600v1.700H12zM20 48h2.600v1.700H20zM23.500 48h3v1.700h-3z" fill="#6b4a00" /></>],
  home: ['0 0 70 76', <><path d="M50 4h8v18h-8z" fill="#8a5a34" /><path d="M4 26h62v50H4z" fill="#ffd9b8" /><path d="M0 28 35 3l35 25z" fill="#5f79d6" stroke="#5f79d6" stroke-width="3" stroke-linejoin="round" /><path d="M7 27h20v15H7z" fill={GLASS} stroke="#c98a4b" stroke-width="2" /><circle cx="17" cy="36" r="4.600" fill="#f3c19b" /><path d="M12.400 35Q12.500 30 17 30T21.600 35Q17 32.500 12.400 35z" fill="#6b4a00" /><circle cx="15.300" cy="36.400" r=".7" fill={INK} /><circle cx="18.700" cy="36.400" r=".7" fill={INK} /><circle cx="17" cy="38.600" r="1" fill="#c9553f" /><path d="M11 42q0-3 6-3t6 3z" fill="#ff8a6b" /><path d="M40 27h18v14H40z" fill={GLASS} stroke="#c98a4b" stroke-width="2" /><path d="M10 52h16v12H10z" fill={GLASS} stroke="#c98a4b" stroke-width="2" /><path d="M40 52h14v24H40z" fill="#2f9d50" /><circle cx="50.500" cy="65" r="1.300" fill="#ffd23f" /></>],
  chicken: ['0 0 42 42', <><path d="M16 33v7M22 33v7M12.500 40.500H18M19 40.500h5.500" fill="none" stroke="#f0a020" stroke-width="1.800" stroke-linecap="round" /><path d="M2 14Q10 15 13 20 20 22 25 17L28 9Q30 5 34 7 38 9 36 15 36 32 21 34.500 7 34 2 14z" fill="#fffaf0" stroke="#d9c7a0" stroke-width="1" stroke-linejoin="round" /><path d="M12 22Q18 20 25 24 22 31 15 29.500 11 27 12 22z" fill="#efe0c0" /><path d="M29 6.500Q28.500 2 31 3.500 32.500 0 34 3.500 37 2 36 7.500 33 5.500 29 6.500z" fill="#e0443a" /><path d="M36.500 9.500 41 11.500 36.500 13z" fill="#f0a020" /><path d="M35.500 13.500q2 3.500-.5 4.500-2-1.500-1.500-4.500z" fill="#e0443a" /><circle cx="33.500" cy="10" r="1.100" fill={INK} /></>],
}
const Tooth = () => <svg viewBox="24 0 56 100" aria-hidden="true"><path d="M30 8Q50 0 66 10 78 40 74 66 70 88 60 98 50 86 42 62 32 36 30 8z" fill="#fff6e0" stroke="#cdb98a" stroke-width="3" stroke-linejoin="round" /><path d="M42 12Q44 40 56 72" fill="none" stroke="#e8d6ae" stroke-width="5" stroke-linecap="round" /></svg>
const Rock = () => <svg viewBox="0 0 100 70" aria-hidden="true"><path d="M4 68Q6 34 28 18 46 2 66 14 92 26 96 68z" fill="#9aa3b5" /><path d="M28 18Q46 2 66 14L58 36 34 40z" fill="#c3cad9" /><path d="M58 36 66 68M34 40 24 58" stroke="#7c8598" stroke-width="3" stroke-linecap="round" /></svg>
const Leaves = () => <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M100 50Q70 46 44 56" fill="none" stroke="#8a5a34" stroke-width="7" stroke-linecap="round" /><g fill="#4cc06b"><ellipse cx="60" cy="30" rx="26" ry="19" /><ellipse cx="86" cy="22" rx="24" ry="20" /><ellipse cx="38" cy="52" rx="24" ry="17" /><ellipse cx="84" cy="56" rx="26" ry="22" /></g><g fill="#2f9d50"><ellipse cx="56" cy="66" rx="24" ry="16" /><ellipse cx="84" cy="80" rx="24" ry="17" /><ellipse cx="72" cy="42" rx="16" ry="11" /></g></svg>

const Pencil = ({ turn = 0 }: { turn?: number }) => <svg viewBox="0 0 34 100" aria-hidden="true"><g transform={`rotate(${turn} 17 50)`}><path d="M8 14h18v62H8z" fill="#ffcb2e" /><path d="M14 14h6v62h-6z" fill="#ffe08a" /><path d="M8 76 17 98 26 76z" fill="#f3d3a8" /><path d="M14 90.500 17 98 20 90.500z" fill="#141a33" /><path d="M8 8h18v7H8z" fill="#c3cad9" /><path d="M9 2h16v6H9z" fill="#ff8a8a" /></g></svg>
const Bull = () => <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M24 34Q6 32 5 10 14 22 34 24zM76 34Q94 32 95 10 86 22 66 24z" fill="#fff2d8" stroke="#c9b58a" stroke-width="2" stroke-linejoin="round" /><path d="M24 40 8 42q4 12 18 10zM76 40l16 2q-4 12-18 10z" fill="#6b4a34" /><path d="M24 30Q50 14 76 30 80 52 68 72 64 92 50 92T32 72Q20 52 24 30z" fill="#8a5a3c" /><path d="M32 72Q50 62 68 72 68 93 50 94 32 93 32 72z" fill="#e6b79a" /><path d="M40 22Q50 34 60 22 58 16 50 16T40 22z" fill="#6b4a34" /><circle cx="37" cy="48" r="4" fill={INK} /><circle cx="63" cy="48" r="4" fill={INK} /><ellipse cx="42" cy="79" rx="3.500" ry="4.500" fill="#a86a50" /><ellipse cx="58" cy="79" rx="3.500" ry="4.500" fill="#a86a50" /></svg>
const Brick = () => <svg viewBox="0 0 100 60" aria-hidden="true"><path d="M8 20 26 8h68L76 20z" fill="#e88672" /><path d="M8 20h68v32H8z" fill="#c9553f" /><path d="M76 20 94 8v30L76 52z" fill="#a5402d" /><path d="M20 30h14M44 40h18M22 45h8" stroke="#e88672" stroke-width="2.500" stroke-linecap="round" /></svg>
const Sword = () => <svg viewBox="0 0 40 100" aria-hidden="true"><path d="M20 98 13 86V32h14v54z" fill="#d6deea" /><path d="M20 98 13 86V32h7z" fill="#f4f8ff" /><path d="M4 25h32q2 0 2 4t-2 4H4q-2 0-2-4t2-4z" fill="#ffb800" /><path d="M16 8h8v18h-8z" fill="#8a5a34" /><circle cx="20" cy="6" r="5" fill="#ffb800" /></svg>
const Arm = () => <svg viewBox="0 0 40 100" aria-hidden="true"><path d="M12 40h16l-2 36H14z" fill="#f3c19b" /><path d="M9 2h22v42q-11 5-22 0z" fill="#ff8a6b" /><path d="M13 74h14q4 6 2 14l-2 8q-2 3-3.500 0l-.5-7-1 8q-2 3-4 0l-.5-8-1.500 6q-2 3-3.500-.5L12 88l-4-3q-2-3 .5-4l4 1z" fill="#f3c19b" /></svg>
const Trunk = () => <svg viewBox="0 0 60 100" aria-hidden="true"><path d="M12 12h36l2 74q6 6 10 12H0q6-6 10-12z" fill="#9a6a40" /><ellipse cx="30" cy="12" rx="18" ry="7" fill="#e8c795" /><ellipse cx="30" cy="12" rx="10" ry="3.700" fill="none" stroke="#b98f63" stroke-width="2" /><path d="M20 30v26M32 26v44M41 36v30M24 66v18" stroke="#7a5030" stroke-width="2.500" stroke-linecap="round" /></svg>
const Lizard = () => <svg viewBox="0 0 100 60" aria-hidden="true"><path d="M30 34 20 46M36 24 30 12M58 36l8 12M60 26l10-10" stroke="#2f9d50" stroke-width="4.500" stroke-linecap="round" /><path d="M99 44Q84 52 72 40 56 40 42 38 26 40 16 34 4 34 3 27 4 19 16 21 28 18 42 23 60 20 74 32 88 44 99 44z" fill="#4cc06b" /><path d="M28 26q16 0 34 6" fill="none" stroke="#2f9d50" stroke-width="2.500" stroke-linecap="round" stroke-dasharray="1 6" /><circle cx="11" cy="25" r="2.200" fill={INK} /></svg>
/** The three toes of one that walked here. */
const Print = () => <svg viewBox="0 0 60 60" aria-hidden="true"><path d="M30 3Q36 14 33 30 40 20 54 18 50 32 36 40 34 54 28 57 22 54 23 40 10 32 6 18 20 20 27 30 24 14 30 3z" fill="#9c7448" /><path d="M30 8Q33 18 31 34 40 26 50 21" fill="none" stroke="#7d5a34" stroke-width="2.500" stroke-linecap="round" /></svg>
const PRINTS = [[9, 66, 74], [27, 42, 62], [46, 58, 78], [64, 30, 64], [82, 46, 76]] as const

/** What else is seen with it, in the frame. */
const WITH: Partial<Record<Fact, ComponentChildren>> = {
  pencils: <span class="film-pair"><Pencil turn={-6} /><Pencil turn={5} /></span>, trunks: <span class="film-pair film-one"><Trunk /></span>, bull: <span class="film-pair film-one"><Bull /></span>, nose: <span class="film-pair film-one"><Arm /></span>, thick: <span class="film-pair film-one"><Brick /></span>, claws: <span class="film-pair film-one"><Sword /></span>, branches: <span class="film-tree"><Leaves /></span>, lizard: <span class="film-lizard"><Lizard /></span>,
  teeth: <span class="film-pair"><Tooth /><svg viewBox="22 0 56 100" aria-hidden="true"><g transform="rotate(38 50 50)">{drawing('banana')}</g></svg></span>,
  beak: <span class="film-plant"><FoodPic of="plants" /></span>, leaves: <span class="film-tree"><Leaves /></span>, hits: <span class="film-rock"><Rock /></span>, snout: <><i class="film-water" /><span class="film-fish"><FoodPic of="fish" /></span></>,
  legs: <><i class="film-high" style={{ left: '11%', top: '58%', bottom: '7%' }} /><i class="film-high" style={{ left: '92%', top: '42%', bottom: '10%' }} /></>, sail: <span class="film-person"><svg viewBox={PROPS.person[0]} aria-hidden="true">{PROPS.person[1]}</svg></span>,
}

/** All of it at its true size. */
function Beside({ of, fact, field, name }: { of: Dino; fact: Fact; field: Box; name: string }) {
  const { wide, high, pieces, lines = [] } = SCENES[fact]!(of), r = place(field, wide, high), of100 = (n: number, all: number) => `${n / all * 100}%`
  return <div class="film-scene" data-kind={fact} style={box(r)}>
    {pieces.map((p: Piece, i) => <span key={i} class="film-piece" data-what={p.what} data-its={p.of === of ? '' : undefined} style={{ left: of100(p.x, wide), bottom: of100(p.y, high), width: of100(p.w, wide), height: of100(p.h, high) }}>{p.what === 'dino' ? <DinoPic of={p.of!} name={i || p.of !== of ? '' : name} place={LIVING[p.of!].wide} /> : <svg viewBox={PROPS[p.what][0]} preserveAspectRatio="none" aria-hidden="true">{PROPS[p.what][1]}</svg>}</span>)}
    {lines.map(x => <i key={x} class="film-line" style={{ left: of100(x, wide) }} />)}
  </div>
}
const Nearby = ({ near: { src, wide, at: [x, y], swings }, fact, field, name }: { near: Near; fact: Fact; field: Box; name: string }) => <div class="film-near" data-kind={fact} style={box(place(field, wide, 1))}><img src={src} alt={name} draggable={false} data-swings={swings ? '' : undefined} style={{ transformOrigin: (swings ?? [x, y]).map(n => `${n}%`).join(' ') }} />{WITH[fact]}</div>
/** Its bones, in a hall, and who looks at them. */
const Museum = ({ of, field, look }: { of: Dino; field: Box; look: Look }) => <div class="film-near film-hall" data-kind="museum" style={box(place(field, 1.7, 1))}><i class="film-window" /><i class="film-window" /><i class="film-window" /><span class="film-bones"><Skeleton of={of as Boned} place={2.2} /></span><i class="film-stand" /><span class="film-looks"><Figure look={look} glad /></span></div>

/** Deep under the ground, with a lamp. */
const Mine = ({ of, field, look, name }: { of: Dino; field: Box; look: Look; name: string }) => <div class="film-near film-mine" data-kind="miners" style={box(place(field, 1.7, 1))}>{[0, 1, 2].map(i => <span key={i} class="film-found"><DinoPic of={of} name={i ? '' : name} place={LIVING[of].wide} shadow /></span>)}<i class="film-lamp" /><span class="film-looks"><Figure look={look} glad /></span></div>
/** From nearby: their tails do not fit. */
const Heads = ({ of, field, name }: { of: Dino; field: Box; name: string }) => <div class="film-near film-heads" data-kind="butts" style={box(place(field, 1.9, 1))}>{[name, ''].map((n, i) => <span key={i} style={{ '--wide': LIVING[of].wide }}><DinoPic of={of} name={n} place={LIVING[of].wide} /></span>)}</div>
const Prints = ({ field, name }: { field: Box; name: string }) => <div class="film-near film-rocks" data-kind="prints" role="img" aria-label={name} style={box(place(field, 1.7, 1))}>{PRINTS.map(([x, y, turn], i) => <span key={i} class="film-print" style={{ left: `${x}%`, top: `${y}%`, rotate: `${turn}deg`, animationDelay: `${.3 + i * .45}s` }}><Print /></span>)}</div>

/** One thing about it, or itself: when it comes, and when it calls at the end. */
export function Shot({ of, shot, field, look, name }: { of: Dino; shot: Fact | 'comes' | 'calls'; field: Box; look: Look; name: string }) {
  if (shot === 'museum') return <Museum of={of} field={field} look={look} />
  if (shot === 'comes' || shot === 'calls') return <div class="film-scene" data-kind={shot} style={box(place(field, LIVING[of].wide, 1.25))}><span class="film-piece" data-its="" style={{ left: 0, bottom: '4%', width: '100%', height: '80%' }}><DinoPic of={of} name={name} place={LIVING[of].wide} /></span></div>
  if (shot === 'miners') return <Mine of={of} field={field} look={look} name={name} />
  if (shot === 'butts') return <Heads of={of} field={field} name={name} />
  if (shot === 'prints') return <Prints field={field} name={name} />
  const near = NEAR[`${of}.${shot}`] ?? NEAR[shot]
  return near ? <Nearby near={near} fact={shot} field={field} name={name} /> : <Beside of={of} fact={shot} field={field} name={name} />
}

export function DinoFilm({ of, who, box: field, look, w, onSay, onDone }: { of: Dino; who: number; box: Box; look: Look; w: Words; onSay: (text: string) => void; onDone: () => void }) {
  const name = w.dinos.name[of]
  return <Film<Fact> of={of} who={who} what="dinos" facts={FACTS[of]} first={{ text: name, ms: WALK, mute: true }} line={f => w.dinos.film[f]} last={{ text: name, ms: CALL, mute: true, begins: () => sound(of) }} w={w} onSay={onSay} onDone={onDone} shot={shot => <Shot of={of} shot={shot} field={field} look={look} name={name} />} />
}
