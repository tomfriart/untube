/** The dentist: a mouth with something to do in it. */
import { useMemo } from 'preact/hooks'
import { Bench, type Stand, type Tool } from './Bench'
import type { layBench } from './bench'
import { make, stagesOf, trayOf, type Mouth, type Problem } from './dentist'
import './dentist.css'
import type { Game, Playing } from './game'
import { Block, BlockTool, Gap, Head, Hole, Stuck, Tooth, TOOLS, ToothTool, Wire } from './Mouths'
import { useLater } from './parts'

const LOOKS = 1700, ORDER = ['tweezers', 'drill', 'fill', 'brush', 'water'] as const, TIP: Record<typeof ORDER[number], [number, number]> = { tweezers: [12, 12], drill: [10, 10], fill: [8, 8], brush: [20, 32], water: [11, 78] }
const HEARD: Record<typeof ORDER[number], Pick<Tool, 'sound' | 'heard'>> = { tweezers: { sound: 'plop', heard: 'done' }, drill: { sound: 'drill' }, fill: { sound: 'spray' }, brush: { sound: 'teeth' }, water: { sound: 'shower', heard: 'held' } }
const Chair = ({ x, y, size }: ReturnType<typeof layBench>) => <svg class="tooth-chair" aria-hidden="true"><rect x={x - size * .1} y={y + size * .16} width={size * 1.2} height={size * 1.1} rx={size * .2} fill="#7fc9c0" /><rect x={x + size * .06} y={y - size * .08} width={size * .88} height={size * .5} rx={size * .16} fill="#9bdcd4" /></svg>

function Play(p: Playing<Mouth>) {
  const { round, w, onDone, onEarn, onSay, onTurn } = p, t = w.dentist, later = useLater(), stages = useMemo(() => stagesOf(round), [round]), used = new Set(stages.flat().map(j => 'tool' in j ? j.tool : ''))
  const tools = ({ stage, at }: Stand): Tool[] => { const id = stages[stage]![0]!.id
    if (id === 'gap') return trayOf(round).filter(f => !round.gaps.some((g, i) => g.form === f && at('gap', i) >= 1)).map(form => ({ id: form, label: t.form[form], art: <ToothTool form={form} />, put: true, size: 19, sound: 'plop' }))
    if (id === 'brace') return [...new Set(round.brace!.colours)].sort((a, b) => a - b).map(c => ({ id: `c${c}`, label: w.colours[c]!, art: <BlockTool colour={c} />, put: true, size: 13, sound: 'plop' }))
    return ORDER.filter(o => used.has(o)).map(o => ({ id: o, label: t.tool[o], art: TOOLS[o], tip: TIP[o], size: o === 'brush' ? 42 : 34, rains: o === 'water', ...HEARD[o] }))
  }
  return <Bench play={p} stages={stages} tools={tools} label={t.mouth} table={t.table} helps={round.helps} back={lay => <Chair {...lay} />}
    under={s => <><Head who={round.who} glad={s.all} />{Array.from({ length: 12 }, (_, i) => round.gaps.some(g => g.tooth === i) ? null : <Tooth key={i} i={i} />)}</>}
    over={s => <>
      {round.gaps.map((g, i) => s.at('gap', i) >= 1 ? <Tooth key={g.tooth} i={g.tooth} form={g.form} fresh /> : <Gap key={g.tooth} i={g.tooth} form={g.form} />)}
      {round.holes.map((h, i) => <Hole key={h} i={h} clean={s.at('drill', i)} filled={s.at('fill', i)} now={['drill', 'fill'].includes(stages[s.stage]![0]!.id)} />)}
      {round.bits.map((b, i) => <Stuck key={b.after} {...b} out={s.at('bits', i)} />)}
      {round.brace && s.stage === stages.length - 1 && <><Wire />{round.brace.colours.map((c, i) => { const on = i < round.brace!.from || s.at('brace', i - round.brace!.from) >= 1; return <Block key={i} i={i} colour={on ? c : -1} {...(!on && { wants: c })} /> })}</>}
    </>}
    onBegin={() => onSay('')} onStage={n => { onSay(''); onTurn(n) }} onWrong={(_, job) => onSay(job === 'gap' ? t.not : job === 'brace' ? t.next : '')} onAll={() => { onEarn(); onSay(t.shine); later.after(LOOKS, () => onDone()) }} />
}
export const dentist: Game<Mouth> = { id: 'dentist', make, task: (r, w, turn) => w.dentist.does[(stagesOf(r)[turn] ?? stagesOf(r)[0]!)[0]!.id as Problem], end: w => w.dentist.done, back: ['#d5f3ee', '#bfeae3'], Play }
