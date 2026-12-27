/** Drawings for the puzzle, and what everything in them does when it is tapped. All of them are 400 by 300. */
import type { ComponentChildren } from 'preact'
import { drawing } from './Thing'
import type { ThingName } from './things'

export const SCENES = ['sea', 'meadow', 'night', 'street'] as const
export type SceneName = typeof SCENES[number]
/** Where its middle is, how large it is, and how it moves. */
export interface Part { thing: ThingName; x: number; y: number; size: number; does: 'jumps' | 'drives' | 'leaps' | 'flies' | 'sways' }
const part = (thing: ThingName, x: number, y: number, size: number, does: Part['does']): Part => ({ thing, x, y, size, does })
const wave = (y: number, c: string) => <path d={`M0 ${y}q25-13 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0V300H0z`} fill={c} />
const cloud = (x: number, y: number) => <path d={`M${x} ${y}a14 14 0 0 1 26-7 17 17 0 0 1 29 7 11 11 0 0 1 0 19H${x + 1}a10 10 0 0 1-1-19z`} fill="#fff" />

export const LIVING: Record<SceneName, { back: ComponentChildren; parts: Part[] }> = {
  sea: { back: <><path d="M0 0h400v300H0z" fill="#aee6ff" />{cloud(172, 44)}{wave(158, '#6fb0ff')}{wave(196, '#3f7ee8')}</>, parts: [part('sun', 60, 58, 92, 'jumps'), part('kite', 332, 62, 88, 'flies'), part('boat', 238, 122, 124, 'drives'), part('whale', 104, 206, 136, 'leaps'), part('octopus', 222, 246, 88, 'jumps'), part('fish', 330, 226, 88, 'leaps')] },
  meadow: { back: <><path d="M0 0h400v300H0z" fill="#aee6ff" />{cloud(150, 40)}<path d="M0 158Q110 118 220 150T400 140V300H0z" fill="#33bd74" /><path d="M0 214Q130 182 260 212T400 204V300H0z" fill="#5dd88b" /></>, parts: [part('sun', 58, 54, 86, 'jumps'), part('balloon', 262, 62, 84, 'flies'), part('tree', 84, 146, 138, 'sways'), part('house', 318, 146, 138, 'jumps'), part('duck', 176, 214, 92, 'drives'), part('cat', 318, 244, 92, 'leaps'), part('frog', 68, 252, 80, 'leaps')] },
  night: { back: <><path d="M0 0h400v300H0z" fill="#232b6e" />{[[30, 40], [96, 24], [150, 66], [214, 28], [268, 84], [370, 130], [22, 110], [196, 108]].map(([x, y], i) => <circle key={x} cx={x} cy={y} r={i % 3 + 2} fill="#ffe98a" />)}<path d="M0 206Q120 172 230 200T400 188V300H0z" fill="#1f7a55" /></>, parts: [part('moon', 332, 58, 90, 'jumps'), part('rocket', 122, 92, 104, 'flies'), part('tree', 226, 150, 124, 'sways'), part('tent', 92, 226, 134, 'jumps'), part('owl', 330, 172, 82, 'leaps'), part('lamp', 210, 248, 78, 'sways'), part('cat', 318, 252, 82, 'leaps')] },
  street: { back: <><path d="M0 0h400v300H0z" fill="#c4ebff" />{cloud(120, 38)}<path d="M0 150h400v150H0z" fill="#8fdc9f" /><path d="M0 206h400v94H0z" fill="#5d6785" /><path d="M10 254h44M98 254h44M186 254h44M274 254h44M362 254h30" stroke="#fff" stroke-width="7" stroke-linecap="round" /></>, parts: [part('sun', 356, 48, 78, 'jumps'), part('balloon', 226, 60, 82, 'flies'), part('house', 72, 128, 142, 'jumps'), part('tree', 180, 144, 110, 'sways'), part('house', 306, 136, 124, 'jumps'), part('bus', 110, 224, 124, 'drives'), part('car', 292, 244, 108, 'drives')].filter((p, i, all) => all.findIndex(q => q.thing === p.thing) === i) },
}
/** `go` counts how often each of them was tapped. */
export const Living = ({ name, go = {} }: { name: SceneName; go?: Readonly<Record<number, number>> }) => { const { back, parts } = LIVING[name]; return <>
  {back}{parts.map((p, i) => <g key={p.thing} transform={`translate(${p.x - p.size / 2} ${p.y - p.size / 2}) scale(${p.size / 100})`}><g key={go[i] ?? 0} class={`act-live ${p.does}`} data-go={go[i] ? '' : undefined}>{drawing(p.thing)}</g></g>)}
</> }
