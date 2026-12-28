/** The animal doctor: listening, a fever, X-rays, a bandage, and all that an animal needs besides. */
import { useMemo } from 'preact/hooks'
import { Bench, type Stand, type Tool } from './Bench'
import type { layBench } from './bench'
import { careOf, earAt, EATS, heartAt, make, stagesOf, type Item, type Pet, type Stay } from './caring'
import './caring.css'
import type { Game, Playing } from './game'
import { TOOLS } from './Mouths'
import { useLater } from './parts'
import type { Sound } from './sounds'
import { Animal, Bed, Burr, Has, ItemTool, PatchTool, Sore, Thinks, Tuft, type Eyes } from './Pets'
import { Washer } from './Tools'
import { Beats, Drip, DrugTool, Fever, Film, Note, VET, Wrap } from './Vet'

const LOOKS = 1900, ORDER = ['stethoscope', 'thermometer', 'tweezers', 'sponge', 'shower', 'towel', 'drops', 'xray', 'bandage', 'brush', 'cotton'] as const, TIP: Partial<Record<typeof ORDER[number], [number, number]>> = { stethoscope: [18, 80], thermometer: [16, 84], tweezers: [12, 12], shower: [16, 66], drops: [14, 88], xray: [50, 42], brush: [50, 80] }
const HEARD: Record<typeof ORDER[number], Pick<Tool, 'sound' | 'heard'>> = { stethoscope: { sound: 'heart' }, thermometer: { sound: 'beep', heard: 'done' }, drops: { sound: 'plop', heard: 'done' }, xray: { sound: 'beep', heard: 'done' }, bandage: { sound: 'towel' }, cotton: { sound: 'foam' }, tweezers: { sound: 'plop', heard: 'done' }, sponge: { sound: 'foam' }, shower: { sound: 'shower', heard: 'held' }, towel: { sound: 'towel' }, brush: { sound: 'comb' } }
/** What one hears when it gets this. */
const GETS: Record<Exclude<Item, 'ball'>, Sound> = { bone: 'crunch', carrot: 'crunch', fish: 'nibble', cheese: 'nibble', water: 'plop', blanket: 'towel' }, CALLS: Record<Pet, Sound> = { dog: 'dog', cat: 'cat', rabbit: 'nibble', mouse: 'squeak' }
const Room = ({ x, y, size }: ReturnType<typeof layBench>) => <svg class="pet-room" aria-hidden="true"><rect x="0" y={y + size * .8} width="100%" height="100%" fill="#e8c79c" /><ellipse cx={x + size / 2} cy={y + size * 1.02} rx={size * .64} ry={size * .13} fill="#ff9d8a" /><ellipse cx={x + size / 2} cy={y + size * 1.02} rx={size * .54} ry={size * .095} fill="#ffb8a8" /></svg>

function Play(p: Playing<Stay>) {
  const { round, w, onDone, onEarn, onSay, onTurn } = p, t = w.caring, later = useLater(), stages = useMemo(() => stagesOf(round), [round]), used = new Set(stages.flat().map(j => 'tool' in j ? j.tool : '')), many = round.pets.length
  const now = (s: Stand) => stages[s.stage]![0]!, care = (s: Stand) => careOf(now(s).id)
  const tools = (s: Stand): Tool[] => care(s) === 'sore' ? round.patches.map(f => ({ id: f, label: t.patch[f], art: <PatchTool of={f} />, put: true, size: 26, sound: 'plop' })) : care(s) === 'drug' ? round.drugs.map(d => ({ id: d, label: t.drug[d], art: <DrugTool of={d} />, put: true, size: 28, sound: 'sip' })) : now(s).how === 'put' ? round.tray.map(i => ({ id: i, label: t.item[i], art: <ItemTool of={i} />, put: true, size: 28, sound: i === 'ball' ? CALLS[round.pets[0]!] : GETS[i] }))
    : ORDER.filter(o => used.has(o)).map(o => ({ id: o, label: t.tool[o], art: o === 'tweezers' ? TOOLS.tweezers : o in VET ? VET[o as keyof typeof VET] : <Washer tool={o as 'brush'} />, ...(TIP[o] && { tip: TIP[o] }), size: 34, rains: o === 'shower', ...HEARD[o] }))
  /** What everybody has by now, and what this one is thinking of. */
  const has = (s: Stand, i: number): Item[] => [...s.at('food', i) >= 1 ? [EATS[round.pets[i]!]] : [], ...round.wishes.filter((_, k) => many > 1 ? k === i && s.at('wish0', i) >= 1 : s.at(`wish${k}`, 0) >= 1)]
  const wants = (s: Stand, i: number) => { const j = now(s); return s.all || j.how !== 'put' || s.at(j.id, many > 1 ? i : 0) >= 1 || !(care(s) === 'wish' || care(s) === 'food' && round.shows) ? null : j.spots[many > 1 ? i : 0]!.tool as Item }
  /** Not yet helped with what hurts. */
  const sad = (s: Stand) => round.ill && s.at('drug', 0) < 1 || round.leg >= 0 && s.at('bandage', 0) < 1 || round.sores.some((_, i) => s.at('sore', i) < 1), after = stages.findIndex(j => j[0]!.id === 'drug') + 1
  const asleep = (s: Stand) => s.at('bed', 0) >= 1, eyes = (s: Stand): Eyes => asleep(s) ? 'shut' : sad(s) ? 'sad' : care(s) === 'bed' ? 'sleepy' : s.all || s.busy && s.busy !== 'tweezers' ? 'glad' : 'open'
  return <Bench play={p} stages={stages} tools={tools} label={round.pets.map(x => t.pet[x]).join(', ')} table={t.table} helps={round.helps} back={lay => <Room {...lay} />}
    under={s => <>{asleep(s) && <Bed part="back" />}{round.pets.map((pet, i) => <g key={pet}><Animal pet={pet} eyes={eyes(s)} many={many} i={i} />{round.tufts.map((k, n) => <Tuft key={k} pet={pet} many={many} i={i} k={k} wild={1 - s.at('brush', i * round.tufts.length + n)} />)}</g>)}</>}
    over={s => <>
      {round.sores.map((x, i) => <Sore key={x.at} k={x.at} patch={x.patch} on={s.at('sore', i) >= 1} clean={s.at('clean', i)} />)}
      {care(s) === 'heart' && round.pets.map((pet, i) => s.at('heart', i) > 0 && <Beats key={pet} at={heartAt(many, i)} s={many > 1 ? .8 : 1.150} />)}{care(s) === 'ears' && [0, 1].map(k => s.at('ears', k) > 0 && <Drip key={k} at={earAt(round.pets[0]!, k)} up={s.at('ears', k)} />)}
      {round.ill && s.stage <= after && <Fever up={s.at('warm', 0)} high={s.at('drug', 0) < 1} />}{care(s) === 'drug' && <Note of={round.drug} />}
      {round.leg >= 0 && <>{s.at('bandage', 0) > 0 && <Wrap k={round.leg} up={s.at('bandage', 0)} />}{(care(s) === 'xray' || care(s) === 'bandage') && [0, 1, 2].map(k => s.at('xray', k) > 0 && <Film key={k} k={k} up={s.at('xray', k)} broken={k === round.leg} beside={care(s) === 'bandage'} />)}</>}{round.burrs.map((k, i) => <Burr key={k} k={k} out={s.at('burrs', i)} />)}{asleep(s) && <Bed part="front" />}
      {round.pets.map((pet, i) => { const thought = wants(s, i); return <g key={pet}>{has(s, i).map(x => <Has key={x} of={x} many={many} i={i} />)}{thought && <Thinks of={thought} many={many} i={i} />}</g> })}
      {!s.all && (j => j.how !== 'rub' && (j.how === 'put' || j.by === 'hold') && j.spots.map((x, i) => s.at(j.id, i) < 1 && <i key={i} {...(j.how === 'put' ? { 'data-spot': `${x.x} ${x.y} ${x.tool}` } : { 'data-hold': `${x.x} ${x.y} ${j.tool}` })} />))(now(s))}
    </>}
    onBegin={() => onSay('')} onStage={n => { onSay(''); onTurn(n) }} onWrong={(_, job) => { const c = job && careOf(job); onSay(c === 'sore' ? t.not : c === 'drug' ? t.otherDrug : c === 'food' ? t.other : c === 'wish' ? t.look : '') }} onAll={() => { onEarn(); onSay(round.bed ? t.night : t.happy); later.after(LOOKS, () => onDone()) }} />
}
const taskOf = (r: Stay, turn: number) => { const c = careOf((stagesOf(r)[turn] ?? stagesOf(r)[0]!)[0]!.id); return r.pets.length > 1 && (c === 'heart' || c === 'brush' || c === 'food' || c === 'wish') ? `${c}s` as const : c }
export const caring: Game<Stay> = { id: 'caring', make, task: (r, w, turn) => w.caring.does[taskOf(r, turn)], end: w => w.caring.done, back: ['#dff3d2', '#cbeab8'], Play }
