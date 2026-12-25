/** What one cooks with, each drawn in a box of 100: whole for soup, sliced for on a pizza. */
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
  mushroom: <><path d="M36 52h28l5 34a9 9 0 0 1-9 9H40a9 9 0 0 1-9-9z" fill="#fff3df" /><path d="M6 54C6 26 26 10 50 10s44 16 44 44c0 6-8 8-14 8H20c-6 0-14-2-14-8z" fill="#c98a56" /><g fill="#f3dcc0"><circle cx="34" cy="34" r="7" /><circle cx="60" cy="28" r="6" /><circle cx="72" cy="46" r="6" /></g></>,
  corn: <><path d="M50 4c16 8 20 30 18 50-2 18-8 34-18 40-10-6-16-22-18-40-2-20 2-42 18-50z" fill="#ffcb2e" />{L('M42 18v58M50 12v70M58 18v58M36 34h28M34 50h32M36 66h28', '#e0a400', 3)}<path d="M50 96C26 92 16 68 20 44c14 8 26 26 30 52zM50 96c24-4 34-28 30-52-14 8-26 26-30 52z" fill={LEAF} /></>,
  pea: <><path d="M6 40c20 34 62 38 88 8-4 34-28 46-48 42C24 86 8 64 6 40z" fill={DARK} />{L('M10 36c22 26 56 28 80 8', LEAF, 12)}<g fill="#8ee06a"><circle cx="30" cy="58" r="10" /><circle cx="50" cy="65" r="11" /><circle cx="70" cy="60" r="10" /></g></>,
  onion: <><path d="M50 14c4 14 38 20 38 48 0 20-18 30-38 30S12 82 12 62c0-28 34-34 38-48z" fill="#a86bd6" />{L('M50 20c-10 20-20 26-20 44 0 10 4 18 8 24M50 20c10 20 20 26 20 44 0 10-4 18-8 24', '#d9b3f2', 4)}{L('M50 16V5', '#8a4fb8', 7)}</>,
  broccoli: <><path d="M40 52h20l4 34a9 9 0 0 1-9 9H45a9 9 0 0 1-9-9z" fill="#8ccf6a" />{L('M42 62 28 50M58 62l14-12', '#8ccf6a', 10)}<g fill={DARK}><circle cx="24" cy="42" r="17" /><circle cx="76" cy="42" r="17" /><circle cx="38" cy="24" r="18" /><circle cx="63" cy="24" r="18" /><circle cx="50" cy="42" r="19" /></g><g fill={LEAF}><circle cx="34" cy="20" r="6" /><circle cx="59" cy="18" r="6" /><circle cx="22" cy="38" r="5" /><circle cx="47" cy="38" r="6" /><circle cx="74" cy="38" r="5" /></g></>,
  pumpkin: <><path d="M46 26c-2-10 2-18 12-20l5 6c-6 3-7 8-6 14z" fill={DARK} /><g fill="#ff9d42"><ellipse cx="24" cy="60" rx="20" ry="30" /><ellipse cx="76" cy="60" rx="20" ry="30" /></g><g fill="#ff8a2b"><ellipse cx="37" cy="59" rx="18" ry="34" /><ellipse cx="63" cy="59" rx="18" ry="34" /></g><ellipse cx="50" cy="59" rx="15" ry="35" fill="#ff9d42" />{L('M18 46c-3 8-3 18 1 26', '#ffd0a0', 5)}</>,
  boot: <><path d="M30 8h34v44c0 8 26 8 28 26v10H28c-6-26 2-52 2-80z" fill="#5b9dff" /><path d="M24 86h70v10H24zM30 8h34v12H30z" fill="#2f6fe0" />{L('M42 32h12M42 44h12', '#d9e8ff', 5)}</>,
}
const SLICE: Partial<Record<Food, ComponentChildren>> = {
  tomato: <><circle cx="50" cy="50" r="42" fill="#d93a26" /><circle cx="50" cy="50" r="34" fill="#ff7a62" /><g fill="#ffd9a0"><ellipse cx="50" cy="30" rx="6" ry="10" /><ellipse cx="50" cy="70" rx="6" ry="10" /><ellipse cx="30" cy="50" rx="10" ry="6" /><ellipse cx="70" cy="50" rx="10" ry="6" /></g></>,
  mushroom: <><path d="M8 50C8 24 28 12 50 12s42 12 42 38c0 8-12 10-22 8l3 26c0 6-6 8-10 8H37c-4 0-10-2-10-8l3-26C20 60 8 58 8 50z" fill="#c98a56" /><path d="M18 48c2-18 16-26 32-26s30 8 32 26c-8 4-16 2-22 0l2 34H38l2-34c-6 2-14 4-22 0z" fill="#fff3df" /></>,
  olive: <><circle cx="50" cy="50" r="36" fill="#3a4a2a" /><circle cx="50" cy="50" r="15" fill="#ffd76a" /></>,
  pepper: <><path d="M50 10c14-6 34 4 36 22 2 14-6 18-2 32 4 16-12 28-26 24-6-2-10-2-16 0-14 4-30-8-26-24 4-14-4-18-2-32C16 14 36 4 50 10z" fill={LEAF} /><path d="M50 28c8-4 18 0 19 10 1 8-5 12-2 20 2 10-7 16-15 13h-4c-8 3-17-3-15-13 3-8-3-12-2-20 1-10 11-14 19-10z" fill="#ffd76a" /></>,
  basil: <><path d="M50 94C18 80 10 40 50 6c40 34 32 74 0 88z" fill={DARK} />{L('M50 90V24M50 44 34 32M50 44l16-12M50 64 32 52M50 64l18-12', '#8ee06a', 4)}</>,
  pineapple: <><path d="M50 8 92 76a10 10 0 0 1-9 14H17a10 10 0 0 1-9-14z" fill="#ffcb2e" />{L('M34 52 60 84M50 28l28 44M66 52 40 84M50 28 24 72', '#e0a400', 4)}</>,
}
/** Of a whole one also only what is drawn, for in the pan. */
export const drawn = (name: Food) => WHOLE[name]
export const Whole = ({ name }: { name: Food }) => WHOLE[name] ? <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true">{WHOLE[name]}</svg> : <Thing name={name as ThingName} />
export const Slice = ({ name }: { name: Food }) => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true">{SLICE[name]}</svg>
/** A bowl full of it. */
export const Bowl = ({ name }: { name: Food }) => <svg class="g-thing" viewBox="0 0 184 136" aria-hidden="true"><g transform="translate(20 4) scale(.62)">{SLICE[name]}</g><g transform="translate(100 2) scale(.62)">{SLICE[name]}</g><g transform="translate(58 -4) scale(.68)">{SLICE[name]}</g><path d="M8 58h168c0 42-30 72-84 72S8 100 8 58z" fill="#fff" /><path d="M8 58h168q0 8-2 16H10q-2-8-2-16z" fill="#dfe7fa" /></svg>
/** What soup of it looks like. */
export const BROTH: Partial<Record<Food, string>> = { carrot: '#f0893a', tomato: '#e2553b', potato: '#e8bd6c', mushroom: '#c99a6b', corn: '#f5c93f', pea: '#8cc455', onion: '#e0b978', broccoli: '#7fb356', pumpkin: '#f09a30' }
export const Tick = () => <svg class="g-tick" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="#1f9a59" stroke="#fff" stroke-width="4" /><path d="M11 21l6 6 12-14" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" /></svg>
