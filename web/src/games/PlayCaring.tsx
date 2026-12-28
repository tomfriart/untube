/** Caring for an animal: washing, brushing, a plaster, food, and what it wants. */
import { useMemo } from 'preact/hooks'
import { Bench, type Stand, type Tool } from './Bench'
import type { layBench } from './bench'
import { careOf, EATS, make, stagesOf, type Item, type Stay } from './caring'
import './caring.css'
import type { Game, Playing } from './game'
import { TOOLS } from './Mouths'
import { useLater } from './parts'
import { Animal, Bed, Burr, Has, ItemTool, PatchTool, Sore, Thinks, Tuft, type Eyes } from './Pets'
import { Washer } from './Tools'

const LOOKS = 1900, ORDER = ['tweezers', 'sponge', 'shower', 'towel', 'brush'] as const, TIP: Partial<Record<typeof ORDER[number], [number, number]>> = { tweezers: [12, 12], shower: [16, 66], brush: [50, 80] }
const Room = ({ x, y, size }: ReturnType<typeof layBench>) => <svg class="pet-room" aria-hidden="true"><rect x="0" y={y + size * .8} width="100%" height="100%" fill="#e8c79c" /><ellipse cx={x + size / 2} cy={y + size * 1.02} rx={size * .64} ry={size * .13} fill="#ff9d8a" /><ellipse cx={x + size / 2} cy={y + size * 1.02} rx={size * .54} ry={size * .095} fill="#ffb8a8" /></svg>

function Play(p: Playing<Stay>) {
  const { round, w, onDone, onEarn, onSay, onTurn } = p, t = w.caring, later = useLater(), stages = useMemo(() => stagesOf(round), [round]), used = new Set(stages.flat().map(j => 'tool' in j ? j.tool : '')), many = round.pets.length
  const now = (s: Stand) => stages[s.stage]![0]!, care = (s: Stand) => careOf(now(s).id)
  const tools = (s: Stand): Tool[] => care(s) === 'sore' ? round.patches.map(f => ({ id: f, label: t.patch[f], art: <PatchTool of={f} />, put: true, size: 26 })) : now(s).how === 'put' ? round.tray.map(i => ({ id: i, label: t.item[i], art: <ItemTool of={i} />, put: true, size: 28 }))
    : ORDER.filter(o => used.has(o)).map(o => ({ id: o, label: t.tool[o], art: o === 'tweezers' ? TOOLS.tweezers : <Washer tool={o} />, ...(TIP[o] && { tip: TIP[o] }), size: 34, rains: o === 'shower' }))
  /** What everybody has by now, and what this one is thinking of. */
  const has = (s: Stand, i: number): Item[] => [...s.at('food', i) >= 1 ? [EATS[round.pets[i]!]] : [], ...round.wishes.filter((_, k) => many > 1 ? k === i && s.at('wish0', i) >= 1 : s.at(`wish${k}`, 0) >= 1)]
  const wants = (s: Stand, i: number) => { const j = now(s); return s.all || j.how !== 'put' || s.at(j.id, many > 1 ? i : 0) >= 1 || !(care(s) === 'wish' || care(s) === 'food' && round.shows) ? null : j.spots[many > 1 ? i : 0]!.tool as Item }
  const asleep = (s: Stand) => s.at('bed', 0) >= 1, eyes = (s: Stand): Eyes => asleep(s) ? 'shut' : care(s) === 'bed' ? 'sleepy' : s.all || s.busy && s.busy !== 'tweezers' ? 'glad' : 'open'
  return <Bench play={p} stages={stages} tools={tools} label={round.pets.map(x => t.pet[x]).join(', ')} table={t.table} helps={round.helps} back={lay => <Room {...lay} />}
    under={s => <>{asleep(s) && <Bed part="back" />}{round.pets.map((pet, i) => <g key={pet}><Animal pet={pet} eyes={eyes(s)} many={many} i={i} />{round.tufts.map((k, n) => <Tuft key={k} pet={pet} many={many} i={i} k={k} wild={1 - s.at('brush', i * round.tufts.length + n)} />)}</g>)}</>}
    over={s => <>
      {round.sores.map((x, i) => <Sore key={x.at} k={x.at} patch={x.patch} on={s.at('sore', i) >= 1} />)}{round.burrs.map((k, i) => <Burr key={k} k={k} out={s.at('burrs', i)} />)}{asleep(s) && <Bed part="front" />}
      {round.pets.map((pet, i) => { const thought = wants(s, i); return <g key={pet}>{has(s, i).map(x => <Has key={x} of={x} many={many} i={i} />)}{thought && <Thinks of={thought} many={many} i={i} />}</g> })}
      {!s.all && ((j => j.how === 'put' && j.spots.map((x, i) => s.at(j.id, i) < 1 && <i key={i} data-spot={`${x.x} ${x.y} ${x.tool}`} />))(now(s)))}
    </>}
    onBegin={() => onSay('')} onStage={n => { onSay(''); onTurn(n) }} onWrong={(_, job) => { const c = job && careOf(job); onSay(c === 'sore' ? t.not : c === 'food' ? t.other : c === 'wish' ? t.look : '') }} onAll={() => { onEarn(); onSay(round.bed ? t.night : t.happy); later.after(LOOKS, () => onDone()) }} />
}
const taskOf = (r: Stay, turn: number) => { const c = careOf((stagesOf(r)[turn] ?? stagesOf(r)[0]!)[0]!.id); return r.pets.length > 1 && (c === 'brush' || c === 'food' || c === 'wish') ? `${c}s` as const : c }
export const caring: Game<Stay> = { id: 'caring', make, task: (r, w, turn) => w.caring.does[taskOf(r, turn)], end: w => w.caring.done, back: ['#dff3d2', '#cbeab8'], Play }
