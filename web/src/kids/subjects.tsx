/** What a child can ask for: the same as in backend/wishes.py. Each has a colour of the Kids look and a small drawing, for who can not read yet. */
import type { ComponentChildren } from 'preact'
import { Figure } from './Figure'
import { nth, type Look } from './looks'

const line = { fill: 'none', 'stroke-width': 7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const
const INK = 'var(--ink)', WHITE = '#fff'

const DRAWN = {
  trains: [1, <><path d="m35 76-9 17M65 76l9 17M29 86h42" {...line} stroke={INK} stroke-width="6" /><rect x="22" y="9" width="56" height="66" rx="17" fill={WHITE} /><rect x="31" y="21" width="38" height="24" rx="8" fill={INK} /><circle cx="36" cy="60" r="5.500" fill={INK} /><circle cx="64" cy="60" r="5.500" fill={INK} /></>],
  sea: [2, <><path d="M68 52q14-20 25-21-5 21 0 42-11-1-25-21z" fill={WHITE} /><ellipse cx="42" cy="52" rx="34" ry="23" fill={WHITE} /><circle cx="26" cy="46" r="5" fill={INK} /><path d="M48 40q9 12 0 24" {...line} stroke={INK} stroke-width="5" /><circle cx="17" cy="19" r="6" fill={WHITE} opacity=".8" /><circle cx="32" cy="12" r="4" fill={WHITE} opacity=".8" /></>],
  space: [0, <><g transform="rotate(35 50 50)"><path d="M41 74h18l-9 22z" fill="#ffcb2e" /><path d="M34 48 20 68v11l15-8zM66 48l14 20v11l-15-8z" fill={INK} /><path d="M50 3c15 12 19 28 19 45v27H31V48C31 31 35 15 50 3z" fill={WHITE} /><circle cx="50" cy="39" r="9" fill={INK} /></g><circle cx="17" cy="24" r="4.500" fill="#ffcb2e" /><circle cx="84" cy="78" r="4.500" fill="#ffcb2e" /></>],
  boats: [5, <><path d="M50 9v54" {...line} stroke={INK} /><path d="M58 13 85 57H58zM42 23v34H18z" fill={WHITE} stroke={WHITE} stroke-width="4" stroke-linejoin="round" /><path d="M11 67h78L78 87a7 7 0 0 1-6 4H28a7 7 0 0 1-6-4z" fill={INK} /></>],
  bikes: [4, <><g {...line} stroke={WHITE}><circle cx="23" cy="66" r="17" /><circle cx="77" cy="66" r="17" /></g><path d="M23 66 38 38h29l10 28M38 38l12 28 17-28M23 66h27M30 27h14M34 27l4 11M67 38l-4-15h12" {...line} stroke={INK} stroke-width="6" /></>],
  plants: [3, <><path d="M50 64V36" {...line} stroke={INK} /><path d="M49 50C29 51 17 38 16 20c19 0 33 10 33 30zM51 40c0-19 11-31 33-31 0 20-12 32-33 31z" fill={WHITE} /><path d="M27 62h46l-6 27a6 6 0 0 1-6 5H39a6 6 0 0 1-6-5z" fill={INK} /></>],
  music: [6, <><path d="M38 74V25l45-10v49" {...line} stroke={INK} stroke-width="8" /><path d="M38 29 83 19" {...line} stroke={INK} stroke-width="14" stroke-linecap="butt" /><ellipse cx="26" cy="75" rx="16" ry="12" fill={WHITE} transform="rotate(-15 26 75)" /><ellipse cx="71" cy="65" rx="16" ry="12" fill={WHITE} transform="rotate(-15 71 65)" /></>],
  cooking: [7, <><path d="M36 14q-5-6 0-12M50 12q-5-6 0-11M64 14q-5-6 0-12" {...line} stroke={WHITE} stroke-width="5" /><path d="M19 44a31 21 0 0 1 62 0z" fill={WHITE} /><path d="M10 58h80" {...line} stroke={INK} stroke-width="9" /><path d="M19 50h62v24a16 16 0 0 1-16 16H35a16 16 0 0 1-16-16z" fill={INK} /></>],
} satisfies Record<string, [number, ComponentChildren]>

/** On the two that hold films and series. Nobody asks for these. */
const CINEMA = {
  films: <><path d="M17 45h66v35a9 9 0 0 1-9 9H26a9 9 0 0 1-9-9z" fill={WHITE} /><g transform="rotate(-13 17 40)"><rect x="17" y="23" width="68" height="17" rx="5" fill={WHITE} /><path d="m31 23-8 17h13l8-17zM56 23l-8 17h13l8-17z" fill={INK} /></g><path d="M43 56v22l20-11z" fill={INK} stroke={INK} stroke-width="5" stroke-linejoin="round" /></>,
  tv: <><path d="M33 9l17 18L67 9M33 92l4-9M67 92l-4-9" {...line} stroke={INK} stroke-width="6" /><rect x="12" y="26" width="76" height="58" rx="15" fill={WHITE} /><rect x="21" y="35" width="44" height="40" rx="9" fill={INK} /><circle cx="76" cy="45" r="5" fill={INK} /><circle cx="76" cy="61" r="5" fill={INK} /></>,
}
export type Subject = keyof typeof DRAWN | 'surprise'
export type Drawn = Subject | keyof typeof CINEMA
export const SUBJECTS = [...Object.keys(DRAWN), 'surprise'] as Subject[]
const VIOLET = nth(0)
export const lookOf = (s: Subject): Pick<Look, 'colour' | 'ink'> => s === 'surprise' ? { colour: '#ffffff', ink: VIOLET.ink } : nth(DRAWN[s][0])
export const Drawing = ({ of }: { of: Drawn }) => of === 'surprise' ? <Figure look={VIOLET} glad /> : <svg class="drawing" viewBox="0 0 100 100" aria-hidden="true">{of in CINEMA ? CINEMA[of as keyof typeof CINEMA] : DRAWN[of as keyof typeof DRAWN][1]}</svg>
