/** Which games there are, in the order of the playground: a shape, one of the eight colours, and a small drawing for who can not read. */
import type { ComponentChildren } from 'preact'
import { COLOURS } from '../kids/looks'
import type { ShapeName } from '../lib/shapes'
import './badge.css'

const L = (d: string, stroke: string, w = 7) => <path d={d} fill="none" stroke={stroke} stroke-width={w} stroke-linecap="round" stroke-linejoin="round" />
const INK = 'var(--ink)', W = '#fff'
const ALL = {
  puzzle: ['c4', 0, <path d="M14 34h20c-6-16 5-24 14-24s20 8 14 24h24v22c14-6 14 28 0 22v14H62c5-14-3-20-13-20s-18 6-13 20H14V72c14 6 18-4 18-11s-6-14-18-9z" fill={W} stroke={INK} stroke-width="5" stroke-linejoin="round" />],
  differences: ['circle', 5, <><rect x="8" y="22" width="34" height="34" rx="8" fill={W} /><rect x="50" y="22" width="34" height="34" rx="8" fill={W} /><circle cx="25" cy="39" r="8" fill={INK} /><path d="M67 30l9 16H58z" fill={INK} /><circle cx="64" cy="62" r="17" fill="none" stroke={INK} stroke-width="8" />{L('m77 75 14 14', INK, 10)}</>],
  drawing: ['sq', 7, <g transform="rotate(38 50 50)"><path d="M34 26h32v52H34z" fill={W} /><path d="M34 26 50 2l16 24z" fill={INK} /><path d="M34 42h32M34 64h32" stroke={INK} stroke-width="5" /><rect x="34" y="78" width="32" height="14" rx="5" fill={INK} /></g>],
  dressing: ['c4', 6, <><path d="M34 16 8 32l10 20 12-6v40h40V46l12 6 10-20-26-16q-16 14-32 0z" fill={W} stroke={INK} stroke-width="5" stroke-linejoin="round" /><path d="m50 44 5 10 11 1-8 8 2 11-10-5-10 5 2-11-8-8 11-1z" fill={INK} /></>],
  hairdresser: ['clover', 0, <>{L('M22 12 62 68M66 12 34 68', W, 10)}<circle cx="24" cy="78" r="12" fill="none" stroke={INK} stroke-width="8" /><circle cx="70" cy="78" r="12" fill="none" stroke={INK} stroke-width="8" /></>],
  caring: ['c9', 3, <g fill={INK}><ellipse cx="50" cy="66" rx="22" ry="18" /><ellipse cx="20" cy="46" rx="9" ry="12" /><ellipse cx="39" cy="27" rx="9" ry="13" /><ellipse cx="62" cy="27" rx="9" ry="13" /><ellipse cx="81" cy="46" rx="9" ry="12" /><path d="M46 54h8v8h8v8h-8v8h-8v-8h-8v-8h8z" fill={W} /></g>],
  baby: ['circle', 6, <><path d="M42 5h16l4 14H38z" fill={INK} /><rect x="29" y="18" width="42" height="11" rx="4" fill={INK} /><path d="M31 30h38q9 8 9 20v32a13 13 0 0 1-13 13H35a13 13 0 0 1-13-13V50q0-12 9-20z" fill={W} stroke={INK} stroke-width="5" /><path d="M26 56q12-7 24 0t24 0v25a10 10 0 0 1-10 10H36a10 10 0 0 1-10-10z" fill={INK} opacity=".28" />{L('M60 44h14M64 58h10M60 72h14', INK, 5)}</>],
  dentist: ['circle', 2, <><path d="M22 24c10-10 20-2 28-2s18-8 28 2c12 13 4 30 1 42-3 13-4 26-12 26-9 0-6-26-17-26s-8 26-17 26c-8 0-9-13-12-26-3-12-11-29 1-42z" fill={W} stroke={INK} stroke-width="5" stroke-linejoin="round" />{L('M32 38c2-5 6-7 10-7', INK, 5)}</>],
  racing: ['c9', 4, <><path d="M6 62q22-6 34-24c6-9 26-9 34 2l10 16q12 2 12 16v6H8q-6-8-2-16z" fill={W} /><path d="M46 40h18l8 14H40z" fill={INK} /><circle cx="28" cy="78" r="13" fill={INK} /><circle cx="28" cy="78" r="5" fill={W} /><circle cx="74" cy="78" r="13" fill={INK} /><circle cx="74" cy="78" r="5" fill={W} />{L('M4 26h20M12 42h16', INK, 6)}</>],
  building: ['c6', 2, <><rect x="8" y="54" width="38" height="38" rx="7" fill={W} /><rect x="54" y="54" width="38" height="38" rx="7" fill={INK} /><rect x="31" y="32" width="38" height="18" rx="6" fill={W} /><path d="M50 4 72 28H28z" fill={INK} stroke={INK} stroke-width="5" stroke-linejoin="round" /></>],
  cooking: ['clover', 1, <><path d="M12 46h76v26a18 18 0 0 1-18 18H30a18 18 0 0 1-18-18z" fill={W} /><path d="M4 46h92" stroke={INK} stroke-width="9" stroke-linecap="round" /><g>{L('M34 32c-7-8 7-12 0-22M52 32c-7-8 7-12 0-22M70 32c-7-8 7-12 0-22', INK, 6)}</g></>],
  shop: ['sun', 7, <><path d="M30 44C30 8 70 8 70 44" fill="none" stroke={INK} stroke-width="8" /><path d="M8 42h84l-8 42a9 9 0 0 1-9 7H25a9 9 0 0 1-9-7z" fill={W} />{L('M36 54v24M50 54v24M64 54v24', INK, 7)}</>],
  washing: ['sun', 2, <><path d="M10 50h80l-7 32a10 10 0 0 1-10 8H27a10 10 0 0 1-10-8z" fill={INK} /><path d="M4 50h92" stroke={W} stroke-width="9" stroke-linecap="round" /><g fill={W}><circle cx="30" cy="32" r="13" /><circle cx="52" cy="24" r="15" /><circle cx="72" cy="34" r="11" /></g></>],
  trash: ['sq', 3, <><path d="M22 34h56l-5 52a7 7 0 0 1-7 6H34a7 7 0 0 1-7-6z" fill={W} /><rect x="14" y="20" width="72" height="13" rx="6" fill={INK} /><rect x="38" y="10" width="24" height="12" rx="5" fill={INK} />{L('M40 48v28M60 48v28', INK, 8)}</>],
  planets: ['circle', 6, <><circle cx="50" cy="50" r="27" fill={W} stroke={INK} stroke-width="5" />{L('M27 40h40M24 54h46', INK, 4)}<path d="M25 61C7 74 1 84 6 89c8 8 38-8 61-31S98 13 91 8c-6-4-17 2-30 14" fill="none" stroke={INK} stroke-width="7" stroke-linecap="round" /></>],
  dinos: ['c12', 3, <><path d="M12 70Q28 74 36 58 40 34 58 32L60 22Q62 12 76 14 90 16 90 26 90 34 78 35L73 37Q74 62 62 70V84H52V74H42V84H32V74Q18 78 12 70z" fill={W} stroke={INK} stroke-width="5" stroke-linejoin="round" /><circle cx="76" cy="23" r="3.500" fill={INK} /></>],
  shapes: ['c12', 5, <><path d="M31 8 56 50H6z" fill={W} stroke={W} stroke-width="5" stroke-linejoin="round" /><circle cx="73" cy="30" r="21" fill={INK} /><rect x="29" y="56" width="40" height="38" rx="6" fill={INK} /></>],
  train: ['c6', 1, <><path d="M10 44h80l-8 32a7 7 0 0 1-7 5H25a7 7 0 0 1-7-5z" fill={INK} /><circle cx="33" cy="30" r="13" fill={W} /><path d="M52 16h25v25H52z" fill={W} /><circle cx="31" cy="87" r="8" fill={INK} /><circle cx="69" cy="87" r="8" fill={INK} /></>],
  pairs: ['c9', 6, <><rect x="8" y="20" width="46" height="62" rx="10" fill={INK} transform="rotate(-10 31 51)" /><g transform="rotate(8 67 49)"><rect x="44" y="18" width="46" height="62" rx="10" fill={W} /><path d="M67 66c-13-9-17-14-17-21s11-11 17-2c6-9 17-5 17 2s-4 12-17 21z" fill={INK} /></g></>],
  counting: ['sun', 4, <><g fill={W}><circle cx="22" cy="28" r="14" /><circle cx="60" cy="24" r="14" /><circle cx="82" cy="54" r="14" /></g>{L('M20 62h30L34 76c20-2 20 20 2 20-8 0-14-3-17-8', INK, 9)}</>],
  sums: ['c12', 6, <>{L('M22 28v34M5 45h34', W, 11)}<g fill={INK}><rect x="52" y="30" width="42" height="10" rx="5" /><rect x="52" y="50" width="42" height="10" rx="5" /></g><g fill={W}><circle cx="20" cy="84" r="9" /><circle cx="44" cy="84" r="9" /></g><circle cx="74" cy="84" r="9" fill={INK} /></>],
  tracing: ['circle', 2, <>{L('M10 78C22 30 40 30 48 56s26 24 40-30', W, 15)}<path d="M10 78C22 30 40 30 48 56s26 24 40-30" fill="none" stroke={INK} stroke-width="5" stroke-linecap="round" stroke-dasharray="1 13" /><circle cx="10" cy="78" r="10" fill={INK} /></>],
  writing: ['sq', 5, <><path d="M8 24h84M8 78h84" stroke={INK} stroke-width="4" stroke-linecap="round" /><path d="M16 78 34 24l18 54M22 60h24" fill="none" stroke={W} stroke-width="9" stroke-linecap="round" stroke-linejoin="round" /><path d="M84 52a14 14 0 1 0 0 14M85 46v32" fill="none" stroke={W} stroke-width="9" stroke-linecap="round" stroke-linejoin="round" /></>],
  numbers: ['sun', 3, <>{L('M14 40 26 28v44', W, 10)}{L('M39 38c1-13 21-13 21 1 0 11-15 19-21 33h22', INK, 9)}{L('M71 30h17L78 45c15-1 14 27-2 27-4 0-7-2-9-4', W, 9)}</>],
  name: ['c9', 4, <><rect x="6" y="26" width="88" height="54" rx="12" fill={W} /><path d="M6 44V38a12 12 0 0 1 12-12h64a12 12 0 0 1 12 12v6z" fill={INK} /><path d="M20 66q8-18 14-4t12-2 12 2 11-4 11 2" fill="none" stroke={INK} stroke-width="6" stroke-linecap="round" stroke-linejoin="round" /></>],
  first: ['clover', 1, <><path d="M10 74 28 20l18 54M16 56h24" fill="none" stroke={W} stroke-width="11" stroke-linecap="round" stroke-linejoin="round" /><path d="M74 36c-6-6-22-5-22 13 0 15 10 27 17 27 3 0 3-1 5-1s2 1 5 1c7 0 17-12 17-27 0-18-16-19-22-13z" fill={INK} /><path d="M74 35c0-6 2-10 6-13" stroke={INK} stroke-width="5" stroke-linecap="round" /></>],
  next: ['c6', 3, <><circle cx="18" cy="60" r="16" fill={W} /><circle cx="43" cy="52" r="16" fill={INK} /><circle cx="67" cy="60" r="16" fill={W} />{L('M80 24c1-13 18-10 15 2-2 7-9 6-9 14M86 51v.1', INK)}</>],
  music: ['c12', 0, <>{L('M38 74V25l45-10v49', INK, 8)}<path d="M38 29 83 19" stroke={INK} stroke-width="14" /><g fill={W}><ellipse cx="26" cy="75" rx="16" ry="12" transform="rotate(-15 26 75)" /><ellipse cx="71" cy="65" rx="16" ry="12" transform="rotate(-15 71 65)" /></g></>],
  hiding: ['c4', 2, <><g fill={W}><circle cx="36" cy="38" r="15" /><circle cx="66" cy="38" r="15" /></g><g fill={INK}><circle cx="39" cy="38" r="7" /><circle cx="69" cy="38" r="7" /><path d="M4 90c-4-20 10-28 20-24 4-14 22-16 28-5 8-10 24-6 26 6 12-2 22 8 18 23z" /></g></>],
} satisfies Record<string, [ShapeName, number, ComponentChildren]>

export type GameId = keyof typeof ALL
export const GAMES = Object.keys(ALL) as GameId[]
/** As the child sees it: its shape in its colour, with the drawing on it. */
export const Badge = ({ of }: { of: GameId }) => { const [shape, colour, drawing] = ALL[of]; return <span class="game-badge" aria-hidden="true" style={{ '--c': COLOURS[colour]![0], '--ink': COLOURS[colour]![1], clipPath: `var(--x-${shape})` }}><svg viewBox="0 0 100 100">{drawing}</svg></span> }

export const colourOf = (id: GameId) => COLOURS[ALL[id][1]]![0]

/** How far one is: a sprout, a flower, a sunflower, a tree, one in blossom, and one with apples. Ten levels each. */
const GROWN = [
  <><path d="M20 36V20" stroke="#1d7a46" stroke-width="4" stroke-linecap="round" /><path d="M20 23C10 23 5 16 5 8c10 0 15 6 15 15zM20 20c0-9 5-14 15-14 0 9-6 14-15 14z" fill="#33bd74" /></>,
  <><path d="M20 37V22" stroke="#1d7a46" stroke-width="4" stroke-linecap="round" /><path d="M20 34c-6 0-10-3-11-8 7 0 11 3 11 8z" fill="#33bd74" /><g fill="#ff5fae">{[0, 1, 2, 3, 4].map(i => <circle key={i} cx={20 + 7 * Math.sin(i * 1.2566)} cy={13 - 7 * Math.cos(i * 1.2566)} r="5.500" />)}</g><circle cx="20" cy="13" r="4.500" fill="#ffcb2e" /></>,
  <><path d="M20 39V18" stroke="#1d7a46" stroke-width="4" stroke-linecap="round" /><path d="M20 35c-7 1-11-2-13-8 8-1 12 2 13 8zM20 31c7 0 11-3 12-9-8 0-12 3-12 9z" fill="#33bd74" /><g fill="#ffb31a">{Array.from({ length: 10 }, (_, i) => <ellipse key={i} cx="20" cy="4" rx="3.400" ry="5" transform={`rotate(${i * 36} 20 13)`} />)}</g><circle cx="20" cy="13" r="6" fill="#7a4a20" /></>,
  <><path d="M20 38V22" stroke="#7a4a20" stroke-width="6" stroke-linecap="round" /><g fill="#33bd74"><circle cx="13" cy="18" r="9" /><circle cx="27" cy="18" r="9" /><circle cx="20" cy="11" r="10" /></g></>,
  <><path d="M20 38V22" stroke="#7a4a20" stroke-width="6" stroke-linecap="round" /><g fill="#33bd74"><circle cx="12" cy="18" r="10" /><circle cx="28" cy="18" r="10" /><circle cx="20" cy="11" r="10.500" /></g><g fill="#ffb3dc"><circle cx="9" cy="15" r="3.600" /><circle cx="14" cy="23" r="3.400" /><circle cx="17" cy="7" r="3.600" /><circle cx="26" cy="9" r="3.400" /><circle cx="21" cy="16" r="3.600" /><circle cx="31" cy="17" r="3.600" /><circle cx="26" cy="24" r="3.200" /></g></>,
  <><path d="M20 38V22" stroke="#7a4a20" stroke-width="6" stroke-linecap="round" /><g fill="#1f9a59"><circle cx="12" cy="18" r="10" /><circle cx="28" cy="18" r="10" /><circle cx="20" cy="11" r="10.500" /></g><g fill="#f2543d"><circle cx="12" cy="17" r="3.200" /><circle cx="21" cy="8" r="3.200" /><circle cx="28" cy="17" r="3.200" /><circle cx="19" cy="21" r="3.200" /></g></>,
]
export const stage = (level: number) => Math.min(GROWN.length - 1, Math.floor((level - 1) / 10))
export const Grown = ({ level }: { level: number }) => <svg class="g-grown" viewBox="0 0 40 40" aria-hidden="true">{GROWN[stage(level)]}</svg>
