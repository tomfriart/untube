/** What one washes with, each drawn in a box of 100. */
import type { ComponentChildren } from 'preact'
import type { Dirt, Tool } from './washing'

const INK = '#0e2350'
const DRAWN: Record<Tool, ComponentChildren> = {
  brush: <><path d="M14 62h72v10q-3 18-8 18-4 0-5-9-3 11-8 11t-8-11q-3 12-8 12t-8-12q-3 11-8 11t-8-11q-1 9-5 9-4 0-6-18z" fill="#fff" stroke="#c9d3f2" stroke-width="3" stroke-linejoin="round" /><rect x="10" y="44" width="80" height="22" rx="11" fill="#ff8a6b" /><path d="M24 46C24 14 76 14 76 46h-14c0-13-24-13-24 0z" fill="#d95f3f" /></>,
  sponge: <><path d="M14 34q10-10 36-10t36 10q8 16 0 40-10 10-36 10T14 74q-8-24 0-40z" fill="#ffcb2e" /><path d="M10 60q2 10 4 14 10 10 36 10t36-10q3-6 4-14-12 10-40 10T10 60z" fill="#e0a400" /><g fill="#e0a400"><ellipse cx="32" cy="42" rx="6" ry="4" /><ellipse cx="56" cy="36" rx="5" ry="3.500" /><ellipse cx="70" cy="50" rx="6" ry="4" /><ellipse cx="44" cy="56" rx="5" ry="3.500" /></g><g fill="#fff" stroke="#bfe6ff" stroke-width="2"><circle cx="22" cy="24" r="8" /><circle cx="34" cy="17" r="6" /><circle cx="80" cy="28" r="6" /></g></>,
  cloth: <><path d="M12 30q38-14 76 0-5 26 0 50-20-9-38 0-20 9-38 0 6-26 0-50z" fill="#35d6c7" /><path d="M12 80q6-26 0-50l14-4q6 26 0 58-8 0-14-4z" fill="#17a99b" /><path d="M36 25v54M50 23v56M64 24v53M78 27v50" stroke="#fff" stroke-width="4" opacity=".6" /></>,
  shower: <><path d="M72 6q18 4 18 24v64" fill="none" stroke="#9aa3b5" stroke-width="11" stroke-linecap="round" /><path d="M20 40C22 14 62-2 76 8q10 12-4 30L34 60Q18 54 20 40z" fill="#c3cad9" /><path d="M17 38 40 63" stroke="#66708c" stroke-width="9" stroke-linecap="round" /><path d="M16 58l-6 14M28 70l-5 14M8 82l-2 6" stroke="#5b9dff" stroke-width="7" stroke-linecap="round" /></>,
  towel: <><path d="M18 14h64v70H18z" fill="#ff8ccb" /><path d="M18 62h64v9H18zM18 28h64v5H18z" fill="#fff" opacity=".85" /><path d="M20 84v9M30 84v9M40 84v9M50 84v9M60 84v9M70 84v9M80 84v9" stroke="#d95f9f" stroke-width="5" stroke-linecap="round" /><path d="M18 14h64v8H18z" fill="#d95f9f" /></>,
}
export const Washer = ({ tool }: { tool: Tool }) => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true">{DRAWN[tool]}</svg>
/** A bit of the dirt that a tool is for. */
const BIT: Record<Dirt, ComponentChildren> = {
  mud: <><path d="M20 6c9-3 15 4 14 12 3 8-4 17-13 15C11 36 4 28 7 19 5 11 11 5 20 6z" fill="#6b4423" /><g fill="#99683f"><circle cx="16" cy="16" r="3" /><circle cx="25" cy="23" r="3.500" /></g><circle cx="16" cy="26" r="2" fill="#4a2d13" /></>,
  jam: <><path d="M20 5c10-1 15 6 13 13-1 6-4 6-4 12 0 7-6 7-6 0 0-5-3-3-4 2-1 5-6 4-6-1C6 27 5 20 7 14 9 8 14 5 20 5z" fill="#e8305f" /><path d="M12 13c2-3 5-4 8-4" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" /></>,
  chalk: <path d="M6 28 12 11l5 17 6-17 5 17 6-15" fill="none" stroke="#ff6fbc" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />,
}
export const Bit = ({ of }: { of: Dirt }) => <span class="g-bit"><svg viewBox="0 0 40 40" aria-hidden="true">{BIT[of]}</svg></span>
/** The box for what is clean: what lies behind the toys, and its front. */
export const Chest = ({ part }: { part: 'back' | 'front' }) => <svg class="g-thing" viewBox="0 0 200 110" aria-hidden="true">{part === 'back'
  ? <><path d="M14 26h172v40H14z" fill="#a8541f" /><path d="M22 -14q78-26 156 0l8 40H14z" fill="#ffb65c" /><path d="M36 -6q64-19 128 0l6 24H30z" fill="#f08a24" /></>
  : <><path d="M8 34h184l-8 66a10 10 0 0 1-10 9H26a10 10 0 0 1-10-9z" fill="#ff9d42" /><rect x="2" y="26" width="196" height="20" rx="10" fill="#ffc37c" /><path d="M100 52l7 15 17 2-12 12 3 17-15-8-15 8 3-17-12-12 17-2z" fill="#fff" /></>}</svg>
/** What lies where the washing is done. */
export const Star = () => <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1q3 16 19 19-16 3-19 19Q17 23 1 20 17 17 20 1z" fill="#fff" stroke={INK} stroke-opacity=".12" stroke-width="1.500" /></svg>
