/** The hairdresser: washing, combing, cutting and colouring. */
import { useMemo } from 'preact/hooks'
import { Bench, type Stand, type Tool } from './Bench'
import type { layBench } from './bench'
import type { Game, Playing } from './game'
import { Can, Client, DecorTool, Falls, Line, TOOLS } from './Hairs'
import { LOCKS, make, stagesOf, type Hair, type Work } from './hairdresser'
import './hairdresser.css'
import type { Area } from './lay'
import { useLater } from './parts'
import { useNow } from './scene'
import { Washer } from './Tools'

const LOOKS = 1700, ORDER = ['shampoo', 'shower', 'dryer', 'comb', 'scissors'] as const, TIP: Record<typeof ORDER[number], [number, number]> = { shampoo: [50, 60], shower: [16, 66], dryer: [2, 40], comb: [50, 74], scissors: [40, 20] }
const HEARD: Record<typeof ORDER[number], Pick<Tool, 'sound' | 'heard'>> = { shampoo: { sound: 'foam' }, shower: { sound: 'shower', heard: 'held' }, dryer: { sound: 'dryer', heard: 'held' }, comb: { sound: 'comb' }, scissors: { sound: 'snip', heard: 'each' } }
const Mirror = ({ x, y, size }: ReturnType<typeof layBench>) => <svg class="hair-mirror" aria-hidden="true"><rect x={x - size * .12} y={y - size * .06} width={size * 1.24} height={size * .98} rx={size * .12} fill="#fff" /><rect x={x - size * .08} y={y - size * .02} width={size * 1.16} height={size * .9} rx={size * .09} fill="#d6effb" /><path d={`M${x + size * .02} ${y + size * .22}l${size * .2} ${-size * .2}M${x + size * .02} ${y + size * .36}l${size * .34} ${-size * .34}`} stroke="#fff" stroke-width={size * .03} stroke-linecap="round" opacity=".8" /><rect x="0" y={y + size * 1.11} width="100%" height="100%" fill="#f1c7a0" /></svg>

function Play(p: Playing<Hair>) {
  const { round, w, onDone, onEarn, onSay, onTurn } = p, t = w.hairdresser, later = useLater(), [over, , setOver] = useNow(false, 'over'), stages = useMemo(() => stagesOf(round), [round]), used = new Set(stages.flat().map(j => 'tool' in j ? j.tool : ''))
  const idOf = (s: Stand) => stages[s.stage]![0]!.id as Work, snips = (s: Stand, i: number) => Math.round(s.at('cut', i) * (round.long - round.want))
  const tools = (s: Stand): Tool[] => idOf(s) === 'colour' ? round.cans.map(c => ({ id: `c${c}`, label: w.colours[c]!, art: <Can colour={c} />, tip: [14, 18], size: 34, sound: 'spray' })) : idOf(s) === 'decor' ? round.decors.map(d => ({ id: d, label: t.decor[d], art: <DecorTool of={d} />, put: true, size: 30, sound: 'plop' }))
    : ORDER.filter(o => used.has(o)).map(o => ({ id: o, label: t.tool[o], art: o === 'shower' ? <Washer tool="shower" /> : TOOLS[o], tip: TIP[o], size: 32, rains: o === 'shower', ...HEARD[o] }))
  const like = (s: Stand) => <Client round={round} look={{ long: i => round.long - snips(s, i), wild: i => 1 - s.at('comb', i), dyed: i => i < round.given ? 1 : s.at('colour', i - round.given), glad: s.all, decor: s.at('decor', 0) >= 1 ? round.decor : null, fresh: true, blows: s.busy === 'dryer', ...(['colour', 'decor'].includes(idOf(s)) && { spots: stages[s.stage]!.flatMap(j => j.how === 'rub' ? [] : j.spots.filter((_, i) => s.at(j.id, i) < 1)) }) }} />
  const photo = ({ x, y, w: wide, h }: Area) => { const size = Math.min(wide * .94, h * .94), look = { class: 'hair-photo', 'aria-label': t.photo, 'data-over': over ? '' : undefined, style: { left: `${x + (wide - size) / 2}px`, top: `${y + Math.min((h - size) / 2, 30)}px`, width: `${size}px`, height: `${size}px` } }, inside = <><svg viewBox="-12 -12 124 124" aria-hidden="true"><Client round={round} look={{ long: () => round.want, wild: () => 0, dyed: () => 1, glad: true, decor: round.decor }} /></svg><span class="hair-back" aria-hidden="true">?</span></>; return round.photo === 'turns' ? <button type="button" {...look} onPointerDown={e => e.stopPropagation()} onClick={() => setOver(!over)}>{inside}</button> : <span role="img" {...look}>{inside}</span> }
  return <Bench play={p} stages={stages} tools={tools} label={t.hair} table={t.table} helps={round.helps} back={lay => <Mirror {...lay} />} {...(round.photo !== 'none' && { aside: photo })} under={like}
    over={s => <>{idOf(s) === 'cut' && !s.all && round.photo === 'none' && <Line long={round.want} />}{round.cuts && Array.from({ length: LOCKS }, (_, i) => Array.from({ length: snips(s, i) }, (_, k) => <Falls key={`${i}.${k}`} round={round} i={i} from={round.long - k} />))}</>}
    onBegin={() => { onSay(''); if (round.photo === 'turns') setOver(true) }} onStage={n => { onSay(''); onTurn(n) }} onWrong={() => onSay(round.photo !== 'none' ? t.look : '')} onAll={() => { setOver(false); onEarn(); onSay(t.pretty); later.after(LOOKS, () => onDone()) }} />
}
const taskOf = (r: Hair, turn: number) => { const id = (stagesOf(r)[turn] ?? stagesOf(r)[0]!)[0]!.id as Work; return id === 'cut' && r.photo !== 'none' ? 'cutLike' : id === 'colour' && r.photo === 'none' ? 'next' : id }
export const hairdresser: Game<Hair> = { id: 'hairdresser', make, task: (r, w, turn) => w.hairdresser.does[taskOf(r, turn)], end: w => w.hairdresser.done, back: ['#ffe1d2', '#ffd0ba'], Play }
