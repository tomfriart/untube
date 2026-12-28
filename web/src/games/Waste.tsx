/** What goes in the bins, each drawn in a box of 100, and the bins themselves. */
import type { ComponentChildren } from 'preact'
import { COLOURS, type Bin, type Waste, type Whole } from './trash'

const L = (d: string, stroke: string, w = 5) => <path d={d} fill="none" stroke={stroke} stroke-width={w} stroke-linecap="round" stroke-linejoin="round" />
const CARD = '#d9a66b', DARK = '#b07f45', INK = '#141a33', GLASS = '#bfeaf5', EDGE = '#6fb9cc', LEAF = '#3fae5c'
const JAR = <><path d="M24 26h52v8c8 5 11 12 11 22v26a11 11 0 0 1-11 11H24a11 11 0 0 1-11-11V56c0-10 3-17 11-22z" fill={GLASS} stroke={EDGE} stroke-width="4" />{L('M25 54v24', '#fff', 7)}</>
const LID = <><ellipse cx="50" cy="56" rx="40" ry="20" fill="#c99a1c" /><ellipse cx="50" cy="48" rx="40" ry="20" fill="#ffcb2e" /><ellipse cx="50" cy="48" rx="27" ry="12" fill="none" stroke="#c99a1c" stroke-width="4" /></>
const BOX = <><path d="M12 36 50 48v48L12 82z" fill={DARK} /><path d="M88 36 50 48v48l38-14z" fill={CARD} /><path d="M12 36 50 26l38 10-38 12z" fill="#8a5f2e" /><path d="M12 36 2 50l38 12 10-14zM88 36l10 14-38 12-10-14z" fill="#e6bb85" /></>
const BAG = <path d="M22 34c0-14 2-24 8-24s6 12 8 20h24c2-8 2-20 8-20s8 10 8 24l8 50a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10z" fill="#eaf4ff" stroke="#9dbbe6" stroke-width="4" stroke-linejoin="round" />
const POT = <><path d="M20 24h60l-8 62a8 8 0 0 1-8 7H36a8 8 0 0 1-8-7z" fill="#fff" stroke="#c9d3f2" stroke-width="4" /><rect x="14" y="16" width="72" height="12" rx="6" fill="#c9d3f2" /></>
const FLOWER = <g transform="rotate(24 50 96)">{L('M50 96C50 70 46 46 60 34', LEAF, 6)}<path d="M50 74c-14 2-20-6-22-14 12-2 20 4 22 14z" fill={LEAF} /><g fill="#c98aa8" transform="translate(16 6) rotate(70 50 30)">{[0, 72, 144, 216, 288].map(a => <ellipse key={a} cx="50" cy="16" rx="9" ry="14" transform={`rotate(${a} 50 30)`} />)}<circle cx="50" cy="30" r="8" fill="#a8873a" /></g></g>
const DRAWN: Record<Waste | Whole, ComponentChildren> = {
  news: <><path d="M12 16h64v64a8 8 0 0 1-8 8H20a8 8 0 0 1-8-8z" fill="#fff" stroke="#aab4cc" stroke-width="4" /><path d="M76 34h12v44a10 10 0 0 1-20 0" fill="#e3e8f2" stroke="#aab4cc" stroke-width="4" /><rect x="20" y="25" width="48" height="10" rx="2" fill={INK} /><rect x="20" y="42" width="22" height="20" rx="2" fill="#7fb0ff" />{L('M48 45h19M48 53h19M48 61h19M21 71h46M21 79h30', '#aab4cc', 4)}</>,
  box: BOX,
  letter: <><rect x="8" y="24" width="84" height="56" rx="6" fill="#fff" stroke="#aab4cc" stroke-width="4" />{L('M10 28l40 30 40-30M10 78l28-26M90 78L62 52', '#aab4cc', 4)}<circle cx="50" cy="56" r="8" fill="#f2543d" /></>,
  eggbox: <><path d="M6 56h88l-7 26a8 8 0 0 1-8 6H21a8 8 0 0 1-8-6z" fill="#a5a094" /><path d="M8 56q0-22 14-22t14 22q0-22 14-22t14 22q0-22 14-22t14 22z" fill="#c4bfb2" />{L('M36 58v26M64 58v26', '#8a8578', 4)}</>,
  roll: <><path d="M26 22v56c0 8 11 14 24 14s24-6 24-14V22z" fill={CARD} />{L('M27 44c14 14 34 12 46 0M27 66c14 14 34 12 46 0', DARK, 3)}<ellipse cx="50" cy="22" rx="24" ry="13" fill="#e6bb85" /><ellipse cx="50" cy="22" rx="16" ry="8" fill="#8a5f2e" /></>,
  sleeve: <><path d="M16 30h68l-8 48H24z" fill={CARD} stroke={DARK} stroke-width="4" stroke-linejoin="round" /><path d="M20 30q30 14 60 0" fill="none" stroke={DARK} stroke-width="4" /><circle cx="50" cy="58" r="9" fill="#f2543d" /><path d="M50 49q2-7 9-8" fill="none" stroke={LEAF} stroke-width="5" stroke-linecap="round" /></>,
  shampoo: <><path d="M40 8h30v8H56v12H44V16h-4z" fill="#8a5cf6" /><path d="M36 28h28c10 4 14 12 14 22v34a10 10 0 0 1-10 10H32a10 10 0 0 1-10-10V50c0-10 4-18 14-22z" fill="#ff9fce" /><rect x="30" y="52" width="40" height="28" rx="6" fill="#fff" /><g fill="#7fb0ff"><circle cx="44" cy="68" r="6" /><circle cx="56" cy="62" r="4.500" /></g></>,
  milk: <><path d="M16 38h46v58H16z" fill="#fff" /><path d="M62 38 84 32v56l-22 8z" fill="#c9dcff" /><path d="M16 38 26 14h48L62 38z" fill="#7fb0ff" /><path d="M74 14 84 32 62 38z" fill="#4a86e8" /><path d="M24 4h52v11H24z" fill="#c9dcff" /><path d="M16 70q12-10 23 0t23 0v26H16z" fill="#5b9dff" /><path d="M62 70 84 62v26l-22 8z" fill="#3f78d1" /><ellipse cx="39" cy="54" rx="10" ry="7" fill="#5b9dff" /><path d="M16 38h46v58H16z" fill="none" stroke="#aebfe0" stroke-width="3" /></>,
  tin: <><path d="M22 26v54c0 8 12 14 28 14s28-6 28-14V26z" fill="#aab4cc" /><path d="M22 38c8 12 48 12 56 0v32c-8 12-48 12-56 0z" fill="#f2543d" /><ellipse cx="50" cy="26" rx="28" ry="12" fill="#dfe5f0" /><ellipse cx="50" cy="26" rx="20" ry="8" fill="#7c879f" /><circle cx="50" cy="62" r="9" fill="#ffe08a" /></>,
  pot: <>{POT}{L('M36 42l3 36', '#e3e8f2', 6)}</>, lid: LID, bag: <>{BAG}{L('M34 50l-4 30M66 50l4 30', '#c6daf5', 4)}</>,
  jar: JAR,
  bottle: <><path d="M42 6h16v24c0 8 14 12 14 28v28a9 9 0 0 1-9 9H37a9 9 0 0 1-9-9V58c0-16 14-20 14-28z" fill="#5fae6e" />{L('M37 58v24', '#c6efcd', 6)}<rect x="39" y="4" width="22" height="9" rx="3" fill="#3c8a4c" /></>,
  flask: <><path d="M42 12h16v22c16 4 26 16 26 30a34 30 0 0 1-68 0c0-14 10-26 26-30z" fill="#ffd9ec" stroke="#e39cc0" stroke-width="4" /><rect x="37" y="8" width="26" height="9" rx="4" fill="#e39cc0" />{L('M28 60c0-7 4-13 10-16', '#fff', 6)}</>,
  honey: <><path d="M22 24h56v8c7 5 9 11 9 20v28a12 12 0 0 1-12 12H25a12 12 0 0 1-12-12V52c0-9 2-15 9-20z" fill="#fff3cf" stroke="#d6b45c" stroke-width="4" /><path d="M17 76c12-8 20 4 34-2s22 0 32-4v10a8 8 0 0 1-8 8H25a8 8 0 0 1-8-8z" fill="#ffb31a" />{L('M27 46v18', '#fff', 6)}</>,
  core: <><path d="M32 24c12 6 24 6 36 0 4 6 2 12-4 16-8 6-8 16 0 24 8 6 10 14 4 20-12 6-24 6-36 0-6-6-4-14 4-20 8-8 8-18 0-24-6-4-8-10-4-16z" fill="#fff3cf" /><path d="M30 26c12 8 28 8 40 0-2-10-12-12-20-6-8-6-18-4-20 6zM30 82c12-6 28-6 40 0-4 10-14 14-20 8-6 6-16 2-20-8z" fill="#f2543d" />{L('M50 20c0-6 2-10 7-13', '#5a2d10')}<g fill="#5a2d10"><ellipse cx="46" cy="50" rx="3" ry="5" /><ellipse cx="55" cy="56" rx="3" ry="5" /></g></>,
  peel: <><path d="M50 18c-4 18-10 26-40 40-4 4 0 10 6 9 14-2 24-8 32-18-2 16-8 26-16 36 0 6 6 8 11 4 10-8 15-22 15-34 6 14 14 24 30 30 6 0 8-6 4-10-16-12-24-30-28-56z" fill="#ffcb2e" /><path d="M50 18c-1 10 2 24 8 37" fill="none" stroke="#d99f00" stroke-width="4" /><path d="M46 8h10l8 12-16 2z" fill="#6b4a00" /></>,
  leaf: <><path d="M50 6c6 12 12 14 22 12-2 10 2 14 16 18-8 8-8 14-2 24-14 0-20 2-24 12-4-4-8-6-12-6s-8 2-12 6c-4-10-10-12-24-12 6-10 6-16-2-24 14-4 18-8 16-18 10 2 16 0 22-12z" fill="#ff8a2b" />{L('M50 24v70M50 48 32 38M50 48l18-10M50 62l-14-4M50 62l14-4', '#b8530a', 4)}</>,
  tops: <><path d="M40 62c-12 0-14 10-10 14l22 18 18-20c2-8-8-14-16-12z" fill="#ff9d42" />{L('M46 64C40 44 26 34 12 32M50 62c-2-20-2-36 2-52M56 62c4-18 16-28 32-32', LEAF, 7)}<g fill={LEAF}><circle cx="14" cy="30" r="9" /><circle cx="28" cy="40" r="7" /><circle cx="52" cy="14" r="10" /><circle cx="48" cy="34" r="7" /><circle cx="86" cy="28" r="9" /><circle cx="70" cy="38" r="7" /></g></>,
  flower: FLOWER,
  toothbrush: <g transform="rotate(38 50 50)"><rect x="4" y="50" width="92" height="12" rx="6" fill="#35d6c7" /><path d="M8 34h26v16H8z" fill="#fff" stroke="#c9d3f2" stroke-width="3" />{L('M15 36v12M21 36v12M27 36v12', '#7fb0ff', 3)}</g>,
  plaster: <g transform="rotate(-32 50 50)"><rect x="4" y="34" width="92" height="32" rx="16" fill="#f0b48c" /><rect x="34" y="34" width="32" height="32" fill="#ffdcc2" /><g fill="#c98a62">{[14, 24, 76, 86].flatMap(x => [44, 56].map(y => <circle key={`${x}${y}`} cx={x} cy={y} r="2.500" />))}</g></g>,
  cup: <><path d="M10 34h26l-6 14 10 10-8 14 6 18H26a12 12 0 0 1-12-12z" fill="#5b9dff" /><path d="M10 34h26l-6 14 10 10-8 14 6 18" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" /><g transform="translate(8 2) rotate(10 60 60)"><path d="M46 32h26v44a12 12 0 0 1-12 12h-8l-4-18 8-14-10-10z" fill="#5b9dff" /><path d="M72 42h6a11 11 0 0 1 0 24h-6" fill="none" stroke="#3f78d1" stroke-width="7" /></g></>,
  sponge: <><rect x="8" y="30" width="84" height="26" rx="8" fill="#33bd74" /><path d="M8 48h84v18a10 10 0 0 1-10 10H18A10 10 0 0 1 8 66z" fill="#ffd84d" /><g fill="#d9a800"><circle cx="24" cy="62" r="4" /><circle cx="42" cy="56" r="3" /><circle cx="56" cy="66" r="4.500" /><circle cx="76" cy="58" r="3.500" /></g></>,
  fulljar: <><g transform="translate(0 6)">{JAR}<path d="M17 68c16-8 24 4 36-2s20 0 30-4v20a8 8 0 0 1-8 8H25a8 8 0 0 1-8-8z" fill="#f2543d" opacity=".75" /></g><rect x="17" y="14" width="66" height="18" rx="6" fill="#ffcb2e" />{L('M28 20v7M39 20v7M50 20v7M61 20v7M72 20v7', '#c99a1c', 4)}</>,
  parcel: <><g transform="translate(20 -4) scale(.6)">{BAG}</g>{BOX}</>,
  yoghurt: <>{POT}<path d="M22 40h56l-5 38H27z" fill={CARD} stroke={DARK} stroke-width="3" /><circle cx="50" cy="60" r="9" fill="#f2543d" /><path d="M50 51q2-7 9-8" fill="none" stroke={LEAF} stroke-width="4" stroke-linecap="round" /></>,
  bouquet: <><g transform="translate(6 -6) scale(.86)">{FLOWER}</g><path d="M14 40 86 34 60 92H42z" fill="#eaf4ff" opacity=".78" stroke="#9dbbe6" stroke-width="4" stroke-linejoin="round" />{L('M42 76h18', '#ff6fae', 6)}</>,
}
export const Scrap = ({ name }: { name: Waste | Whole }) => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true">{DRAWN[name]}</svg>

/** In the colours of Belgium: a blue one for packaging. */
const SHOWS: Record<Bin, Waste> = { paper: 'news', packaging: 'milk', glass: 'bottle', food: 'core', rest: 'toothbrush' }
export type BinMood = 'calm' | 'wants' | 'yum' | 'no' | 'glad'
/** The lid stays inside its own drawing, also when it is open: a device may cut off what lies outside of one that moves. */
export function BinPicture({ of, mood, look }: { of: Bin; mood: BinMood; look: keyof typeof COLOURS }) {
  const [c, dark] = COLOURS[look][of], eyes = mood === 'yum' || mood === 'glad' ? L('M29 46q6-8 12 0M59 46q6-8 12 0', INK, 4) : <>{[35, 65].map(x => <g key={x}><circle cx={x} cy="43" r="9" fill="#fff" /><circle cx={x} cy={mood === 'wants' ? 39 : 44} r="4.500" fill={INK} /></g>)}</>
  return (
    <svg class="trash-face" data-mood={mood} viewBox="-12 -40 124 170" aria-hidden="true">
      <ellipse cx="50" cy="122" rx="42" ry="6" fill={INK} opacity=".16" /><g fill={INK}><circle cx="26" cy="116" r="7" /><circle cx="74" cy="116" r="7" /></g><path class="trash-body" d="M9 26h82l-7 84a7 7 0 0 1-7 6H23a7 7 0 0 1-7-6z" fill={c} /><rect x="13" y="24" width="74" height="9" fill={dark} /><g class="trash-lid"><rect x="4" y="16" width="92" height="12" rx="6" fill={dark} /><rect x="38" y="9" width="24" height="9" rx="4.500" fill={dark} /></g>
      {eyes}{mood === 'wants' ? <ellipse cx="50" cy="58" rx="8" ry="6" fill={INK} /> : mood === 'no' ? <>{L('M41 59h18', INK, 4)}<path d="M47 59h9v6a4.500 4.500 0 0 1-9 0z" fill="#ff6fae" /></> : mood === 'glad' ? <path d="M38 52h24q-1 12-12 12T38 52z" fill="#8f2438" /> : L('M42 55q8 8 16 0', INK, 4)}
      <rect x="28" y="66" width="44" height="42" rx="10" fill="#fff" /><g transform="translate(32 69) scale(.36)">{DRAWN[SHOWS[of]]}</g>
    </svg>
  )
}
