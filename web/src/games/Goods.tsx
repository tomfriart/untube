/** What is for sale that is not drawn elsewhere, the money, the basket and the bag, each in a box of 100. */
import type { ComponentChildren } from 'preact'
import type { Food } from './cooking'
import { Whole } from './Food'
import { OWN, type Coin, type Ware } from './shop'

const L = (d: string, stroke: string, w = 5) => <path d={d} fill="none" stroke={stroke} stroke-width={w} stroke-linecap="round" stroke-linejoin="round" />
const INK = '#141a33', W = '#fff'
const DRAWN: Record<typeof OWN[number], ComponentChildren> = {
  bread: <><path d="M14 44C4 26 22 14 50 14s46 12 36 30c-2 4-4 6-4 10v26a8 8 0 0 1-8 8H26a8 8 0 0 1-8-8V54c0-4-2-6-4-10z" fill="#c9823f" /><path d="M22 43c-8-13 6-21 28-21s36 8 28 21c-3 5-4 7-4 11v22a4 4 0 0 1-4 4H30a4 4 0 0 1-4-4V54c0-4-1-6-4-11z" fill="#f3d3a0" /><g fill="#d9ad72"><circle cx="40" cy="42" r="3" /><circle cx="58" cy="36" r="2.500" /><circle cx="54" cy="58" r="3" /><circle cx="38" cy="64" r="2.500" /></g></>,
  milk: <><path d="M26 34 36 14h28l10 20v52a8 8 0 0 1-8 8H34a8 8 0 0 1-8-8z" fill={W} stroke="#9dbbe6" stroke-width="4" stroke-linejoin="round" /><path d="M34 6h32v11H34z" fill="#5b9dff" /><path d="M28 36h44" stroke="#9dbbe6" stroke-width="4" /><path d="M28 60q11-9 22 0t22 0v26a6 6 0 0 1-6 6H34a6 6 0 0 1-6-6z" fill="#5b9dff" /></>,
  cheese: <><path d="M6 56 70 20c14 2 24 16 24 34z" fill="#ffe08a" /><path d="M6 56h88v26a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5z" fill="#ffcb2e" /><g fill="#e0a400"><circle cx="26" cy="72" r="8" /><circle cx="54" cy="66" r="6" /><circle cx="76" cy="76" r="7" /><ellipse cx="66" cy="42" rx="9" ry="5" /></g></>,
  cookie: <><circle cx="50" cy="50" r="42" fill="#b9783c" /><circle cx="50" cy="48" r="38" fill="#dca05f" /><g fill="#5a2d10"><circle cx="34" cy="34" r="6" /><circle cx="62" cy="28" r="5" /><circle cx="70" cy="52" r="6" /><circle cx="46" cy="56" r="5" /><circle cx="28" cy="60" r="5" /><circle cx="56" cy="74" r="6" /></g></>,
  teddy: <><g fill="#b9783c"><circle cx="26" cy="20" r="12" /><circle cx="74" cy="20" r="12" /><ellipse cx="17" cy="62" rx="11" ry="15" transform="rotate(24 17 62)" /><ellipse cx="83" cy="62" rx="11" ry="15" transform="rotate(-24 83 62)" /><ellipse cx="33" cy="88" rx="15" ry="10" /><ellipse cx="67" cy="88" rx="15" ry="10" /><ellipse cx="50" cy="70" rx="27" ry="24" /><circle cx="50" cy="34" r="28" /></g><ellipse cx="50" cy="72" rx="16" ry="15" fill="#f0d3ac" /><ellipse cx="50" cy="43" rx="14" ry="10" fill="#f0d3ac" /><circle cx="39" cy="30" r="4.500" fill={INK} /><circle cx="61" cy="30" r="4.500" fill={INK} /><ellipse cx="50" cy="39" rx="5" ry="3.500" fill={INK} />{L('M44 46q6 5 12 0', INK, 3)}</>,
  train: <><path d="M8 50h50v26H8z" fill="#f2543d" /><path d="M56 22h34v54H56z" fill="#5b9dff" /><path d="M50 14h46v11H50z" fill="#2f6fe0" /><path d="M64 34h18v18H64z" fill="#d9f3ff" /><path d="M16 26h14v24H16z" fill={INK} /><path d="M12 20h22v9H12z" fill={INK} /><path d="M4 74h90v7H4z" fill={INK} /><g fill="#ffcb2e" stroke={INK} stroke-width="5"><circle cx="22" cy="84" r="9" /><circle cx="46" cy="84" r="9" /><circle cx="76" cy="82" r="12" /></g></>,
}
export const Goods = ({ name }: { name: Ware }) => name in DRAWN ? <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true">{DRAWN[name as keyof typeof DRAWN]}</svg> : <Whole name={name as Food} />

const Sign = ({ n, size, y = 50, x = 50 }: { n: number; size: number; y?: number; x?: number }) => <text x={x} y={y} text-anchor="middle" dominant-baseline="central" font-size={size} font-weight="850" fill={INK}>{n}</text>
export const Money = ({ of }: { of: Coin }) => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true">{of === 5
  ? <><rect x="2" y="20" width="96" height="60" rx="8" fill="#7fc4a4" /><rect x="8" y="26" width="84" height="48" rx="5" fill="#c9ecdb" /><path d="M14 68V44a12 12 0 0 1 24 0v24M20 68V46a6 6 0 0 1 12 0v22" fill="none" stroke="#5aa683" stroke-width="3.500" /><Sign n={5} size={42} x={66} y={51} /></>
  : <><circle cx="50" cy="50" r="46" fill={of === 1 ? '#c98f1c' : '#8d97ad'} /><circle cx="50" cy="48" r="44" fill={of === 1 ? '#ffcb2e' : '#d5dbe8'} /><circle cx="50" cy="48" r="31" fill={of === 1 ? '#e6eaf3' : '#ffd95e'} /><Sign n={of} size={44} y={50} /></>}</svg>

export const Basket = ({ part }: { part: 'back' | 'front' }) => <svg class={`shop-basket ${part}`} viewBox="0 0 200 110" preserveAspectRatio="none" aria-hidden="true">{part === 'back'
  ? <><path d="M34 52C34 4 166 4 166 52" fill="none" stroke="#a8541f" stroke-width="9" /><ellipse cx="100" cy="54" rx="90" ry="12" fill="#a8541f" /></>
  : <><path d="M10 54h180l-14 46a10 10 0 0 1-10 7H34a10 10 0 0 1-10-7z" fill="#e39a4f" />{L('M20 72h160M26 90h148', '#c47a33', 5)}{L('M56 60l6 42M100 60v42M144 60l-6 42', '#c47a33', 5)}<rect x="4" y="46" width="192" height="14" rx="7" fill="#f3b36c" /></>}</svg>
export const Bag = ({ part }: { part: 'back' | 'front' }) => <svg class={`shop-paper ${part}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{part === 'back' ? <path d="M12 30h76v60H12z" fill="#b98852" /> : <><path d="m12 42 9-7 9 7 10-7 10 7 10-7 10 7 9-7 9 7v52a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z" fill="#dcae79" />{L('M34 62q16 18 32 0', '#a8763f', 4)}</>}</svg>
