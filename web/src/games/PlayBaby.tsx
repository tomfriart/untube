/** Caring for a baby: its bottle, a clean nappy, a bath, what it cries for, porridge, and a song to go to sleep. */
import { useMemo, useState } from 'preact/hooks'
import { Baby, Back, Bear, BottleTool, Cot, Down, ItemTool, Lies, Mess, NappyTool, NURSE, Porridge, Powder, Smear, SuitTool, thingOf, Tub, Zs, type Mood, type Wears } from './Babies'
import { make, MESSES, nurseOf, stagesOf, type Item, type Nappy, type Nursing, type Pic, type Suit, type Tint, type Weave } from './baby'
import './baby.css'
import { Bench, type Stand, type Tool } from './Bench'
import type { layBench } from './bench'
import type { Game, Playing } from './game'
import { useLater } from './parts'
import { Cloud } from './Pets'
import { sound, type Sound } from './sounds'
import { Washer } from './Tools'

const LOOKS = 1900, SLEEPS = 3200, JOY = 1300, ORDER = ['hand', 'wipe', 'powder', 'sponge', 'shower', 'towel', 'bottle', 'spoon', 'cloth', 'box'] as const, TIP: Partial<Record<typeof ORDER[number], [number, number]>> = { bottle: [18, 90], powder: [68, 86], shower: [16, 66], spoon: [28, 70], hand: [52, 30] }
/** What one hears when it gets this. */
const GETS: Record<Item, Sound> = { dummy: 'sip', bear: 'coo', rattle: 'shaker', blanket: 'towel', duck: 'duck', book: 'swish', ball: 'plop', hat: 'towel' }, WEARS: readonly Item[] = ['dummy', 'blanket', 'hat']
/** A nursery, and a window with the sun or the moon in it. */
const Room = ({ x, y, size, night, two }: ReturnType<typeof layBench> & { night: boolean; two: boolean }) => <svg class="baby-room" aria-hidden="true"><rect x="0" y={y + size * .8} width="100%" height="100%" fill={night ? '#a99bd8' : '#f3d9b8'} /><ellipse cx={x + size / 2} cy={y + size * 1.02} rx={size * .64} ry={size * .13} fill={night ? '#7f8fe0' : '#8fd0ff'} /><ellipse cx={x + size / 2} cy={y + size * 1.02} rx={size * .54} ry={size * .095} fill={night ? '#98a6ee' : '#b5e2ff'} />
  {!two && <g transform={`translate(${x - size * .1} ${y + size * .02}) scale(${size / 100})`}><rect width="23" height="29" rx="4" fill={night ? '#2b3a78' : '#a9e1ff'} stroke="#fff" stroke-width="2.500" />{night ? <><path d="M15 5a6.500 6.500 0 1 0 4 9 5.500 5.500 0 0 1-4-9z" fill="#ffe08a" /><g fill="#fff"><circle cx="6" cy="20" r="1" /><circle cx="17" cy="23" r=".9" /></g></> : <><circle cx="16" cy="8" r="4" fill="#ffcb2e" /><path d="M1.500 21q5-6 10 0t10-1v6q0 1.500-1.500 1.500H3q-1.500 0-1.500-1.500z" fill="#7ed08a" /></>}<path d="M11.500 1v27M1 15h21" stroke="#fff" stroke-width="1.800" /></g>}</svg>

function Play(p: Playing<Nursing>) {
  const { round, w, onDone, onEarn, onSay, onTurn } = p, t = w.baby, later = useLater(), stages = useMemo(() => stagesOf(round), [round]), used = new Set(stages.flat().map(j => 'tool' in j ? j.tool : '')), many = round.babies.length, two = many > 1, [joy, setJoy] = useState(false)
  const now = (s: Stand) => stages[s.stage]![0]!, care = (s: Stand) => nurseOf(now(s).id), part = <A, B>(id: string): [A, B] => [id.slice(0, -1) as A, id.slice(-1) as B]
  const putting = (list: readonly string[], label: (id: string) => string, art: (id: string) => Tool['art'], heard: (id: string) => Sound): Tool[] => list.map(id => ({ id, label: label(id), art: art(id), put: true, size: 30, sound: heard(id) }))
  /** So much milk is left in the bottle. */
  const full = (s: Stand) => 1 - round.babies.reduce((n, _, i) => n + s.at('milk', i), 0) / many
  const heard = (o: typeof ORDER[number], s: Stand): Pick<Tool, 'sound' | 'heard'> => o === 'hand' ? care(s) === 'burp' ? { sound: 'plop', heard: 'each' } : { sound: 'towel' } : ({ wipe: { sound: 'towel' }, powder: { sound: 'shaker' }, sponge: { sound: 'foam' }, shower: { sound: 'shower', heard: 'held' }, towel: { sound: 'towel' }, bottle: { sound: 'sip' }, spoon: { sound: 'munch', heard: 'each' }, cloth: { sound: 'towel' }, box: { sound: 'lulla', heard: 'held' } } as const)[o]
  const tools = (s: Stand): Tool[] => {
    const c = care(s); if (c === 'nappy') return putting(round.nappies, id => { const [a, b] = part<Pic, Tint>(id); return `${t.nappy} ${t.pic[a]}, ${t.tint[b]}` }, id => <NappyTool of={id as Nappy} />, () => 'plop')
    if (c === 'dress') return putting(round.suits, id => { const [a, b] = part<Weave, Tint>(id); return `${t.suit} ${t.weave[a]}, ${t.tint[b]}` }, id => <SuitTool of={id as Suit} />, () => 'towel')
    if (c === 'wish') return putting(round.tray, id => t.item[id as Item], id => <ItemTool of={id as Item} />, id => GETS[id as Item])
    return ORDER.filter(o => used.has(o)).map(o => ({ id: o, label: t.tool[o], art: o === 'bottle' ? <BottleTool full={full(s)} /> : o in NURSE ? NURSE[o as keyof typeof NURSE] : <Washer tool={o as 'sponge'} />, ...(TIP[o] && { tip: TIP[o] }), size: 34, rains: o === 'shower', ...heard(o, s) }))
  }
  const has = (s: Stand, i: number) => round.wishes.filter((_, k) => two ? k === i && s.at('wish0', i) >= 1 : s.at(`wish${k}`, 0) >= 1), asleep = (s: Stand) => s.at('song', 0) >= 1
  const wants = (s: Stand, i: number) => { const j = now(s); return s.all || joy || j.how !== 'put' || care(s) !== 'wish' || s.at(j.id, two ? i : 0) >= 1 ? null : j.spots[two ? i : 0]!.tool as Item }
  const wears = (s: Stand): Wears => round.nappies.length ? { shirt: round.nappy, nappy: s.at('off', 0) < 1 ? 'dirty' : s.at('nappy', 0) >= 1 ? 'on' : 'off', down: s.at('off', 0) < 1 ? s.at('off', 0) : 0 } : !round.baths || s.at('dress', 0) >= 1 ? { suit: round.suit } : s.at('foam', 0) >= 1 ? 'towel' : 'bath'
  const mood = (s: Stand, i: number): Mood => asleep(s) ? 'shut' : care(s) === 'song' ? s.at('song', 0) > .35 ? 'sleepy' : 'open' : s.all || joy || s.busy ? 'glad' : round.cries && wants(s, i) ? 'cries' : 'open'
  const mouth = (s: Stand, i: number) => care(s) === 'milk' && s.busy && s.at('milk', i) > 0 && s.at('milk', i) < 1 ? 'drinks' as const : care(s) === 'eat' && !s.all ? 'eats' as const : 'free' as const
  return <Bench play={p} stages={stages} tools={tools} label={two ? t.two : t.one} table={t.table} helps={round.helps} first={round.nappies.length ? 'hand' : undefined} back={lay => <Room {...lay} night={round.bed} two={two} />}
    under={s => <g data-asleep={asleep(s) ? '' : undefined}>{care(s) === 'song' && <Cot part="back" turns={!!s.busy} />}{round.babies.map((look, i) => care(s) === 'burp' && !s.all && s.at('burp', i) < 1 ? <Back key={look} look={look} suit={round.suit} many={many} i={i} up={s.at('burp', i)} /> : <Baby key={look} look={look} wears={wears(s)} mood={mood(s, i)} mouth={mouth(s, i)} many={many} i={i} has={has(s, i)} />)}{wears(s) === 'bath' && <Tub />}{care(s) === 'song' && <Cot part="front" />}{asleep(s) && <Zs />}</g>}
    over={s => <>
      {care(s) === 'off' && !s.at('off', 0) && <Down />}{care(s) === 'wipe' && round.smears.map((k, i) => <Smear key={k} k={k} clean={s.at('wipe', i)} />)}{care(s) === 'powder' && [0, 1].map(k => s.at('powder', k) > 0 && <Powder key={k} k={k} up={s.at('powder', k)} />)}{care(s) === 'dress' && <Bear suit={round.suit} />}
      {round.eats && s.stage < 2 && <><Porridge left={1 - s.at('eat', 0)} />{Array.from({ length: Math.floor(s.at('eat', 0) * MESSES) }, (_, k) => <Mess key={k} k={k} clean={s.at('mouth', k)} />)}</>}
      {round.babies.map((look, i) => { const thought = wants(s, i); return <g key={look}>{has(s, i).filter(x => !WEARS.includes(x)).map((x, n) => <Lies key={x} of={x} many={many} i={i} n={n} />)}{thought && <Cloud many={many} i={i}>{thingOf(thought)}</Cloud>}</g> })}
      {!s.all && (j => j.how !== 'rub' && (j.how === 'put' || j.by === 'hold') && j.spots.map((x, i) => s.at(j.id, i) < 1 && <i key={i} {...(j.how === 'put' ? { 'data-spot': `${x.x} ${x.y} ${x.tool}` } : { 'data-hold': `${x.x} ${x.y} ${j.tool}` })} />))(now(s))}
    </>}
    onBegin={() => onSay('')} onStage={n => { const was = nurseOf(stages[n - 1]![0]!.id); onSay(''); onTurn(n); if (was === 'burp') sound('burp'); if (was === 'wish' || was === 'burp') { setJoy(true); later.after(JOY, () => setJoy(false), true) } }}
    onWrong={(_, job) => { const c = job && nurseOf(job); onSay(c === 'nappy' ? t.shirt : c === 'dress' ? t.teddy : c === 'wish' ? t.look : '') }} onAll={() => { if (nurseOf(stages.at(-1)![0]!.id) === 'burp') sound('burp'); onEarn(); onSay(round.bed ? t.night : t.happy); later.after(round.bed ? SLEEPS : LOOKS, () => onDone()) }} />
}
const taskOf = (r: Nursing, turn: number) => { const c = nurseOf((stagesOf(r)[turn] ?? stagesOf(r)[0]!)[0]!.id); return r.cries ? 'cry' as const : r.babies.length > 1 && (c === 'milk' || c === 'burp' || c === 'wish') ? `${c}s` as const : c }
export const baby: Game<Nursing> = { id: 'baby', make, task: (r, w, turn) => w.baby.does[taskOf(r, turn)], end: w => w.baby.done, back: ['#e6ecff', '#d3dcff'], Play }
