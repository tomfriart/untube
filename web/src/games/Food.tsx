/** What one cooks with, each drawn in a box of 100: whole, and a piece of it once it is cut. */
import type { ComponentChildren } from 'preact'
import type { Food } from './cooking'
import { Thing } from './Thing'
import type { ThingName } from './things'

const L = (d: string, stroke: string, w = 6) => <path d={d} fill="none" stroke={stroke} stroke-width={w} stroke-linecap="round" stroke-linejoin="round" />
const LEAF = '#3fae5c', DARK = '#2c8a47'
const WHOLE: Partial<Record<Food, ComponentChildren>> = {
  carrot: <><path d="M50 30c-6-12-20-18-28-14 2 10 14 18 28 14zM50 30c6-12 20-18 28-14-2 10-14 18-28 14zM50 30c-6-8-4-20 0-26 4 6 6 18 0 26z" fill={LEAF} /><path d="M28 34c4-10 40-10 44 0 4 12-10 62-22 62S24 46 28 34z" fill="#ff8a2b" />{L('M34 46h12M58 58h9M38 70h10', '#c95f0e', 5)}</>,
  tomato: <><circle cx="50" cy="56" r="40" fill="#f2543d" /><path d="M50 26c-5-5-18-6-24 0 6 6 16 7 24 2 8 5 18 4 24-2-6-6-19-5-24 0z" fill={LEAF} />{L('M50 26V12', DARK, 7)}{L('M24 52c-2 8 0 16 5 22', '#fff')}</>,
  potato: <><path d="M22 34c12-18 38-18 52-4 16 16 14 44-4 54-20 11-46 4-54-14-5-12-2-26 6-36z" fill="#d9a05b" /><g fill="#a8702f"><circle cx="38" cy="42" r="4" /><circle cx="62" cy="52" r="4" /><circle cx="44" cy="68" r="4" /><circle cx="68" cy="74" r="3" /></g>{L('M30 40c-4 5-6 11-5 17', '#f3cf9c')}</>,
  mushroom: <><path d="M36 52h28l5 34a9 9 0 0 1-9 9H40a9 9 0 0 1-9-9z" fill="#f0d6b0" /><path d="M6 54C6 26 26 10 50 10s44 16 44 44c0 6-8 8-14 8H20c-6 0-14-2-14-8z" fill="#c98a56" /><g fill="#f3dcc0"><circle cx="34" cy="34" r="7" /><circle cx="60" cy="28" r="6" /><circle cx="72" cy="46" r="6" /></g></>,
  corn: <><path d="M50 4c16 8 20 30 18 50-2 18-8 34-18 40-10-6-16-22-18-40-2-20 2-42 18-50z" fill="#ffcb2e" />{L('M42 18v58M50 12v70M58 18v58M36 34h28M34 50h32M36 66h28', '#e0a400', 3)}<path d="M50 96C26 92 16 68 20 44c14 8 26 26 30 52zM50 96c24-4 34-28 30-52-14 8-26 26-30 52z" fill={LEAF} /></>,
  pea: <><path d="M6 40c20 34 62 38 88 8-4 34-28 46-48 42C24 86 8 64 6 40z" fill={DARK} />{L('M10 36c22 26 56 28 80 8', LEAF, 12)}<g fill="#8ee06a"><circle cx="30" cy="58" r="10" /><circle cx="50" cy="65" r="11" /><circle cx="70" cy="60" r="10" /></g></>,
  onion: <><path d="M50 14c4 14 38 20 38 48 0 20-18 30-38 30S12 82 12 62c0-28 34-34 38-48z" fill="#a86bd6" />{L('M50 20c-10 20-20 26-20 44 0 10 4 18 8 24M50 20c10 20 20 26 20 44 0 10-4 18-8 24', '#d9b3f2', 4)}{L('M50 16V5', '#8a4fb8', 7)}</>,
  broccoli: <><path d="M40 52h20l4 34a9 9 0 0 1-9 9H45a9 9 0 0 1-9-9z" fill="#8ccf6a" />{L('M42 62 28 50M58 62l14-12', '#8ccf6a', 10)}<g fill={DARK}><circle cx="24" cy="42" r="17" /><circle cx="76" cy="42" r="17" /><circle cx="38" cy="24" r="18" /><circle cx="63" cy="24" r="18" /><circle cx="50" cy="42" r="19" /></g><g fill={LEAF}><circle cx="34" cy="20" r="6" /><circle cx="59" cy="18" r="6" /><circle cx="22" cy="38" r="5" /><circle cx="47" cy="38" r="6" /><circle cx="74" cy="38" r="5" /></g></>,
  pumpkin: <><path d="M46 26c-2-10 2-18 12-20l5 6c-6 3-7 8-6 14z" fill={DARK} /><g fill="#ff9d42"><ellipse cx="24" cy="60" rx="20" ry="30" /><ellipse cx="76" cy="60" rx="20" ry="30" /></g><g fill="#ff8a2b"><ellipse cx="37" cy="59" rx="18" ry="34" /><ellipse cx="63" cy="59" rx="18" ry="34" /></g><ellipse cx="50" cy="59" rx="15" ry="35" fill="#ff9d42" />{L('M18 46c-3 8-3 18 1 26', '#ffd0a0', 5)}</>,
  olive: <><path d="M50 14C49 7 54 3 60 2" fill="none" stroke="#8a5a24" stroke-width="6" stroke-linecap="round" /><ellipse cx="50" cy="55" rx="32" ry="41" fill="#4a5c30" />{L('M31 42c-4 7-4 17-1 25', '#93a86a')}</>,
  pepper: <>{L('M50 26c-1-8 3-14 11-17', DARK, 10)}<path d="M50 24c14-9 38-4 38 22 0 24-12 48-26 48-5 0-7-3-12-3s-7 3-12 3C24 94 12 70 12 46c0-26 24-31 38-22z" fill={LEAF} />{L('M50 28c-5 18-5 40 0 58', DARK, 5)}{L('M25 42c-3 9-1 20 4 28', '#a5e5a0')}</>,
  basil: <>{L('M50 96V46', DARK, 6)}<path d="M50 78C30 86 8 74 6 48c24-2 42 10 44 30zM50 78c20 8 42-4 44-30-24-2-42 10-44 30z" fill={LEAF} /><path d="M50 62C30 46 32 18 50 4c18 14 20 42 0 58z" fill={DARK} />{L('M50 54V20M42 70 22 56M58 70l20-14', '#8ee06a', 4)}</>,
  pineapple: <><path d="M50 36C36 32 26 22 24 8c8 2 14 6 18 12 0-8 3-14 8-18 5 4 8 10 8 18 4-6 10-10 18-12-2 14-12 24-26 28z" fill={DARK} /><ellipse cx="50" cy="65" rx="28" ry="32" fill="#ffcb2e" />{L('M30 48l38 40M46 35l30 32M70 48 32 88M54 35 24 67', '#e0a400', 4)}</>,
  boot: <><path d="M30 8h34v44c0 8 26 8 28 26v10H28c-6-26 2-52 2-80z" fill="#5b9dff" /><path d="M24 86h70v10H24zM30 8h34v12H30z" fill="#2f6fe0" />{L('M42 32h12M42 44h12', '#d9e8ff', 5)}</>,
}
const SLICE: Partial<Record<Food, ComponentChildren>> = {
  carrot: <><circle cx="50" cy="50" r="40" fill="#f07a1c" /><circle cx="50" cy="50" r="33" fill="#ff9d42" />{L('M50 24v52M24 50h52M32 32l36 36M68 32 32 68', '#ffc27d', 4)}<circle cx="50" cy="50" r="12" fill="#ffd3a1" /></>,
  potato: <><path d="M12 48c2-24 28-36 50-28 22 6 32 28 22 46-10 20-38 24-56 12C17 71 11 60 12 48z" fill="#b98543" /><path d="M20 49c2-18 23-28 40-21 17 5 24 21 17 35-8 15-29 18-43 9-9-5-15-13-14-23z" fill="#f9e6b0" />{L('M36 42c6-5 13-6 20-4', '#fff')}</>,
  corn: <><circle cx="50" cy="50" r="41" fill="#e0a400" /><circle cx="50" cy="50" r="29" fill="none" stroke="#ffcb2e" stroke-width="21" stroke-dasharray="12.7 2.5" /><circle cx="50" cy="50" r="17" fill="#fff3c9" /></>,
  pea: <><g fill="#5fb545"><circle cx="32" cy="62" r="22" /><circle cx="70" cy="62" r="20" /><circle cx="52" cy="31" r="21" /></g><g fill="#8ee06a"><circle cx="28" cy="56" r="10" /><circle cx="66" cy="56" r="9" /><circle cx="48" cy="25" r="9" /></g></>,
  onion: <><circle cx="50" cy="50" r="41" fill="#a86bd6" /><circle cx="50" cy="50" r="34" fill="#f6e8ff" /><g fill="none" stroke="#c99bea" stroke-width="5"><circle cx="50" cy="50" r="25" /><circle cx="50" cy="50" r="14" /></g></>,
  broccoli: <><path d="M40 52h20l5 32c1 6-3 10-8 10H43c-5 0-9-4-8-10z" fill="#a9dd86" /><g fill={DARK}><circle cx="28" cy="42" r="20" /><circle cx="72" cy="42" r="20" /><circle cx="50" cy="28" r="22" /><circle cx="50" cy="48" r="15" /></g><g fill={LEAF}><circle cx="24" cy="36" r="8" /><circle cx="46" cy="21" r="9" /><circle cx="69" cy="36" r="8" /></g></>,
  pumpkin: <><path d="M6 30c2 62 86 62 88 0-6 8-14 12-22 14H28C20 42 12 38 6 30z" fill="#f07a1c" /><path d="M15 38c10 38 60 38 70 0-14 14-56 14-70 0z" fill="#ffc06e" /></>,
  tomato: <><circle cx="50" cy="50" r="42" fill="#d93a26" /><circle cx="50" cy="50" r="34" fill="#ff7a62" /><g fill="#ffd9a0"><ellipse cx="50" cy="30" rx="6" ry="10" /><ellipse cx="50" cy="70" rx="6" ry="10" /><ellipse cx="30" cy="50" rx="10" ry="6" /><ellipse cx="70" cy="50" rx="10" ry="6" /></g></>,
  mushroom: <><path d="M8 50C8 24 28 12 50 12s42 12 42 38c0 8-12 10-22 8l3 26c0 6-6 8-10 8H37c-4 0-10-2-10-8l3-26C20 60 8 58 8 50z" fill="#c98a56" /><path d="M18 48c2-18 16-26 32-26s30 8 32 26c-8 4-16 2-22 0l2 34H38l2-34c-6 2-14 4-22 0z" fill="#fff3df" /></>,
  olive: <path d="M50 14a36 36 0 1 0 0 72 36 36 0 0 0 0-72zM50 35a15 15 0 1 1 0 30 15 15 0 0 1 0-30z" fill="#4a5c30" fill-rule="evenodd" />,
  pepper: <><path d="M50 10c14-6 34 4 36 22 2 14-6 18-2 32 4 16-12 28-26 24-6-2-10-2-16 0-14 4-30-8-26-24 4-14-4-18-2-32C16 14 36 4 50 10zM50 28c8-4 18 0 19 10 1 8-5 12-2 20 2 10-7 16-15 13h-4c-8 3-17-3-15-13 3-8-3-12-2-20 1-10 11-14 19-10z" fill={LEAF} fill-rule="evenodd" /></>,
  basil: <><path d="M50 94C18 80 10 40 50 6c40 34 32 74 0 88z" fill={DARK} />{L('M50 90V24M50 44 34 32M50 44l16-12M50 64 32 52M50 64l18-12', '#8ee06a', 4)}</>,
  pineapple: <><path d="M50 8 92 76a10 10 0 0 1-9 14H17a10 10 0 0 1-9-14z" fill="#ffcb2e" />{L('M34 52 60 84M50 28l28 44M66 52 40 84M50 28 24 72', '#e0a400', 4)}</>,
}
/** Only what is drawn of a piece, for in the pan. */
export const pieceOf = (name: Food) => SLICE[name]
export const Whole = ({ name }: { name: Food }) => WHOLE[name] ? <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true">{WHOLE[name]}</svg> : <Thing name={name as ThingName} />
export const Slice = ({ name }: { name: Food }) => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true">{SLICE[name]}</svg>
/** A kitchen knife, its point up. */
export const Knife = () => <svg class="g-thing" viewBox="0 0 40 150" aria-hidden="true"><path d="M12 98V22C12 12 18 5 28 2c4 28 6 62 4 96z" fill="#e6ecf7" stroke="#8fa0c4" stroke-width="2.5" stroke-linejoin="round" /><path d="M17 90V26" stroke="#fff" stroke-width="4" stroke-linecap="round" /><path d="M10 96h24v8H10z" fill="#5b6b8f" /><path d="M12 104h18l3 34a9 9 0 0 1-9 10h-5a9 9 0 0 1-9-10z" fill="#0e2350" /></svg>
/** What soup of it looks like. */
export const BROTH: Partial<Record<Food, string>> = { carrot: '#f0893a', tomato: '#e2553b', potato: '#e8bd6c', mushroom: '#c99a6b', corn: '#f5c93f', pea: '#8cc455', onion: '#e0b978', broccoli: '#7fb356', pumpkin: '#f09a30' }
export const Tick = () => <svg class="g-tick" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="#1f9a59" stroke="#fff" stroke-width="4" /><path d="M11 21l6 6 12-14" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" /></svg>
