/** Learning the dinosaurs: from under the sand, what each has, what it eats, its little one, its bones, and digging those up. */
import type { ComponentChildren } from 'preact'
import { useBoard, type Goal } from './board'
import { FOOD, layDinos, make, PART, REAL, type Bone, type Dig, type Dino, type Food } from './dinos'
import { BonePic, boneBox, DinoPic, EggPic, FoodPic, PartPic, Skeleton } from './Dinos'
import type { Game, Playing } from './game'
import { useNaming } from './naming'
import { at, Hand, useLater } from './parts'
import { Sands, type Heap } from './Sand'
import { Meadow, useNow } from './scene'
import { sound } from './sounds'
import './dinos.css'

/** So long all are glad at the end; so long a skeleton stands before it is alive again; so long one eats before its name is said; and from this height on there is room for what a grown-up calls it. */
const JOY = 2200, STANDS = 900, OPEN = 3, MUNCH = 1000, ROOM = 130
/** Far behind: a mountain that smokes, and ferns. */
const Land = () => <><svg class="dino-far" viewBox="0 0 200 110" aria-hidden="true"><path d="M8 110Q56 96 78 34 88 26 100 32 112 26 122 34 144 96 192 110z" fill="#b59ad1" /><path d="M78 34Q88 26 100 32 112 26 122 34 126 48 118 44 112 56 106 46 98 60 92 46 84 54 78 46z" fill="#ff8a5c" /><g class="dino-smoke" fill="#fff"><circle cx="98" cy="18" r="9" /><circle cx="110" cy="9" r="7" /><circle cx="89" cy="8" r="6" /></g></svg><Meadow from={.42} colours={['#7fcf7a', '#a5dd8c']} /></>

function Play({ round, box, w, hint, idle, onGood, onMiss, onDone, onSay, onEarn, onTurn }: Playing<Dig>) {
  const t = w.dinos, { kind, shown, things, bites, shut, grains } = round, later = useLater(), naming = useNaming(), lay = layDinos(box, round), [free, freeNow, setFree] = useNow<readonly string[]>([]), [cracks, cracksNow, setCracks] = useNow<Readonly<Record<string, number>>>({}), [hungry, , setHungry] = useNow<Dino | ''>(''), [end, , setEnd] = useNow(false), [alive, , setAlive] = useNow(false)
  const heaps: Heap[] = (kind === 'sand' ? shown.map((d, i) => ({ id: d as string, at: lay.places[i]!, wide: lay.wide, high: lay.high })) : kind === 'build' ? things.map((x, i) => ({ id: x.id, at: lay.tray(i), wide: lay.lies, high: lay.lies })) : []).filter(x => !free.includes(x.id)), of = shown[0]!, placeOf = (d: Dino) => lay.places[shown.indexOf(d)]!, thingOf = (id: string) => things.find(x => x.id === id)!, open = (id: string) => !shut || (cracks[id] ?? 0) >= OPEN, liesAt = (id: string) => lay.tray(things.findIndex(x => x.id === id))
  /** Where a group of bones belongs on the screen, never so small that a finger misses it. */
  const boneAt = (bone: Bone) => { const b = boneBox(of, bone), s = lay.high / 150, p = placeOf(of); return { x: p.x - lay.wide / 2 + (b.x + b.w / 2) * s, y: p.y - lay.high / 2 + (b.y + b.h / 2) * s, w: Math.max(44, b.w * s), h: Math.max(44, b.h * s) } }
  const goals: Goal[] = kind === 'build' ? things.map(x => { const b = boneAt(x.what as Bone); return { id: x.id, at: b, reach: Math.max(70, lay.high * .34) } }) : shown.map((d, i) => ({ id: d, at: lay.places[i]!, reach: Math.max(lay.wide, lay.high) * .62 }))
  const cheers = (wait: number) => { onEarn(); naming.then(wait, () => { setEnd(true); setAlive(true); sound(kind === 'eggs' ? 'chirp' : shown[Math.floor(Math.random() * shown.length)]!); later.after(JOY, () => onDone()) }) }
  /** Its name, and then its own voice: not through each other. */
  const roars = (d: Dino) => { naming.name(t.name[d]); naming.then(0, newest => { if (newest) sound(d) }) }
  const { placed, picked, thing, goal } = useBoard({
    goals, many: kind === 'eat', count: things.length,
    open: (g, taken) => kind !== 'eat' || taken.filter(x => x === g).length < bites,
    fits: (id, g) => { const x = thingOf(id); return kind === 'build' ? id === g : kind === 'eat' ? x.what === FOOD[g as Dino] : open(id) && x.of === g },
    tap: id => { if (kind !== 'eggs' || (cracksNow.current[id] ?? (shut ? 0 : OPEN)) >= OPEN) return false; const n = (cracksNow.current[id] ?? 0) + 1; setCracks({ ...cracksNow.current, [id]: n }); sound(n === OPEN ? 'chirp' : 'chop'); return true },
    onGood: (id, g) => {
      const d = g as Dino; if (kind === 'bones' && Object.keys(placed).length + 1 < things.length) roars(d); else { sound(kind === 'eat' ? 'munch' : 'plop'); if (kind !== 'build' && (kind !== 'eat' || fed(d) + 1 === bites)) naming.name(t.name[d], kind === 'eat' ? MUNCH : 0) }
      if (kind === 'eat') setHungry(''); onSay(kind === 'build' ? t.bone[thingOf(id).what as Bone] : kind === 'eat' ? t.eats[g as Dino] : kind === 'eggs' ? t.little : t.about[d]); onGood()
    },
    onMiss: (id, g) => { if (kind === 'eat') { setHungry(g as Dino); onSay(t.eats[g as Dino]) } else onSay(kind === 'build' ? t.where : open(id) ? t.that[g as Dino] : t.first); onMiss() },
    onDone: () => { if (kind !== 'build') { cheers(700); return } onEarn(); later.after(STANDS, () => { setAlive(true); onSay(t.about[of]); naming.name(t.name[of]); cheers(0) }) },
  })
  /** Brushed free: a dinosaur that wakes up, or a bone. */
  const found = (id: string) => {
    setFree([...freeNow.current, id]); onGood(); const all = freeNow.current.length === (kind === 'sand' ? shown.length : things.length)
    if (kind === 'sand') { roars(id as Dino); onSay(t.about[id as Dino]); if (all) { onEarn(); naming.then(0, () => cheers(1300)) } } else { sound('plop'); if (all) { onSay(''); onTurn(1) } }
  }
  const first = things.find(x => !placed[x.id]), buried = kind === 'sand' ? shown.find(d => !free.includes(d)) : kind === 'build' ? things.find(x => !free.includes(x.id))?.id : undefined
  const pic = (d: Dino, more: Partial<Parameters<typeof DinoPic>[0]> = {}) => <DinoPic of={d} face={end ? 'glad' : 'awake'} {...more} />, fed = (d: Dino) => Object.values(placed).filter(g => g === d).length
  const goalLabel = (d: Dino) => kind === 'part' ? `${t.name[d]}: ${t.part[PART[d as keyof typeof PART]]}` : kind === 'eat' ? fed(d) < bites ? `${t.name[d]}: ${t.food[FOOD[d]]}` : t.name[d] : kind === 'eggs' ? `${t.name[d]}: ${t.egg(things.findIndex(x => x.id === d) + 1)}` : t.place(t.name[d])
  const label = (id: string) => { const x = thingOf(id); return kind === 'part' ? t.part[PART[x.of as keyof typeof PART]] : kind === 'eat' ? t.food[x.what as Food] : kind === 'eggs' ? t.egg(things.indexOf(x) + 1) : kind === 'bones' ? t.name[x.of] : t.bone[x.what as Bone] }
  const art = (id: string) => { const x = thingOf(id); return kind === 'part' ? <PartPic of={x.of} /> : kind === 'eat' ? <FoodPic of={x.what as Food} /> : kind === 'eggs' ? <EggPic of={x.of} cracks={open(id) ? OPEN : cracks[id] ?? 0} /> : kind === 'bones' ? <DinoPic of={x.of} /> : <BonePic of={x.of} bone={x.what as Bone} /> }
  const name = (d: Dino, more?: ComponentChildren) => <span class="dino-name">{t.name[d]}{more}{lay.high >= ROOM && REAL[d] && <small>{REAL[d]}</small>}</span>
  return (
    <div class="act-all dino-all" data-dinos={kind} style={{ '--dino': `${lay.high}px` }}>
      <Land />
      {kind === 'build' ? <>
        <span class="dino-one" data-awake={alive ? '' : undefined} data-glad={end ? '' : undefined} style={at(placeOf(of), lay.wide, lay.high)}>{alive ? <>{pic(of)}{name(of)}</> : <span class="dino-bones"><Skeleton of={of} all={things.map(x => x.what as Bone)} has={Object.keys(placed)} /></span>}</span>
        {!alive && things.map(x => ({ x, b: boneAt(x.what as Bone) })).sort((a, b) => b.b.w * b.b.h - a.b.w * a.b.h).map(({ x, b }) => <button type="button" key={x.id} class="g-goal dino-spot" aria-label={t.place(label(x.id))} style={at(b, b.w, b.h)} {...goal(x.id)} />)}
      </> : shown.map((d, i) => {
        const where = at(lay.places[i]!, lay.wide, lay.high), done = !!Object.values(placed).includes(d)
        if (kind === 'sand') { const up = free.includes(d); return <span key={d} class="dino-one" data-awake={up ? '' : undefined} data-glad={end ? '' : undefined} style={where}>{pic(d, up ? {} : { face: 'asleep' })}{up && name(d)}</span> }
        return (
          <button type="button" key={d} class="g-goal dino-one" data-awake={kind !== 'bones' || done ? '' : undefined} data-glad={end || (done && (kind !== 'eat' || fed(d) === bites)) ? '' : undefined} aria-label={goalLabel(d)} style={where} {...goal(d)}>
            {kind === 'bones' && !done ? <span class="dino-bones" data-bones={d}><Skeleton of={d} all={['skull', 'ribs', 'tail', 'legs', 'arms', 'back']} /></span> : pic(d, { without: kind === 'part' && !done })}
            {kind === 'eggs' && done && <span class="dino-child"><DinoPic of={d} young face={end ? 'glad' : 'awake'} /></span>}
            {kind === 'eat' && !end && fed(d) < bites && (round.tells || hungry === d) && <span class="dino-thinks"><FoodPic of={FOOD[d]} /></span>}
            {(kind !== 'bones' || done) && name(d, kind === 'eat' ? <span class="dino-bites" data-bites={fed(d)}>{Array.from({ length: bites }, (_, n) => <i key={n} data-had={n < fed(d) ? '' : undefined} />)}</span> : null)}
          </button>
        )
      })}
      {heaps.length > 0 && <Sands heaps={heaps} times={grains} label={t.sand} onGone={found} />}
      {things.filter(x => kind !== 'build' || free.includes(x.id)).map(x => <button type="button" key={x.id} class="g-carry dino-carry" aria-label={label(x.id)} data-cracks={kind === 'eggs' ? open(x.id) ? OPEN : cracks[x.id] ?? 0 : undefined} {...thing(x.id, liesAt(x.id))} style={{ ...at(liesAt(x.id), lay.lies), '--scale': picked === x.id ? 1.1 : 1 }}>{art(x.id)}</button>)}
      {kind === 'build' && things.filter(x => !free.includes(x.id)).map(x => <span key={`u${x.id}`} class="dino-under" style={at(liesAt(x.id), lay.lies)}><BonePic of={x.of} bone={x.what as Bone} /></span>)}
      {buried && (hint || idle) && (p => <Hand from={{ x: p.x - 40, y: p.y }} to={{ x: p.x + 40, y: p.y + 10 }} />)(kind === 'sand' ? placeOf(buried as Dino) : liesAt(buried))}
      {!buried && first && !picked && !end && (hint && open(first.id) ? <Hand from={liesAt(first.id)} to={kind === 'build' ? boneAt(first.what as Bone) : placeOf(first.of)} /> : (idle || hint) && <Hand from={liesAt(first.id)} />)}
    </div>
  )
}
export const dinos: Game<Dig> = { id: 'dinos', make, names: true, task: (r, w, turn) => r.kind === 'build' && turn ? w.dinos.build : w.dinos.ask[r.kind], end: w => w.dinos.done, back: ['#cfeefc', '#e6f6d2'], Play }
