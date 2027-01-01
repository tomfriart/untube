/** Learning the dinosaurs: from under the sand, by their shadow, their little one, what they eat, what only they have, in halves, by their bones, and digging those up. */
import { useEffect } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { loadMore, speaks } from '../kids/sound'
import { useBoard, type Goal } from './board'
import { boneOf, SKELETON } from './dinopics'
import { FOOD, layDinos, make, PART, WIDE, type Bone, type Boned, type Dig, type Dino, type Food } from './dinos'
import { DinoFilm } from './DinoFilm'
import { BonePic, DinoPic, EggPic, FoodPic, HalfPic, PartPic, Skeleton } from './Dinos'
import type { Game, Playing } from './game'
import { lately, longAgo, saw } from './lately'
import { useNaming } from './naming'
import { at, Hand, useLater } from './parts'
import { Sands, type Heap } from './Sand'
import { Meadow, useNow } from './scene'
import { sound } from './sounds'
import './dinos.css'

/** So long all are glad at the end, before the film; so long a skeleton stands before it is alive again; so long one eats before its name is said; so long what stands at the top stays at least, and at most when the voice does not come to its end. */
const JOY = 1100, STANDS = 900, OPEN = 3, MUNCH = 1000, READ = 2200, LONG = 9000
/** The bones stand a little inside their tile. */
const INSIDE = .92
/** Around what lies in a tile; the same stands in dinos.css. */
const EDGE = 6
/** Far behind: a mountain that smokes, and ferns. */
const Land = () => <><svg class="dino-far" viewBox="0 0 200 110" aria-hidden="true"><path d="M8 110Q56 96 78 34 88 26 100 32 112 26 122 34 144 96 192 110z" fill="#b59ad1" /><path d="M78 34Q88 26 100 32 112 26 122 34 126 48 118 44 112 56 106 46 98 60 92 46 84 54 78 46z" fill="#ff8a5c" /><g class="dino-smoke" fill="#fff"><circle cx="98" cy="18" r="9" /><circle cx="110" cy="9" r="7" /><circle cx="89" cy="8" r="6" /></g></svg><Meadow from={.42} colours={['#7fcf7a', '#a5dd8c']} /></>

function Play({ round, box, w, look, who, hint, idle, onGood, onMiss, onDone, onSay, onEarn, onTurn }: Playing<Dig>) {
  const t = w.dinos, { kind, shown, things, bites, shut, grains, brings, helps } = round, later = useLater(), naming = useNaming(), lay = layDinos(box, round), [free, freeNow, setFree] = useNow<readonly string[]>([], 'free'), [cracks, cracksNow, setCracks] = useNow<Readonly<Record<string, number>>>({}, 'cracks'), [hungry, , setHungry] = useNow<Dino | ''>('', 'hungry'), [end, , setEnd] = useNow(false), [alive, , setAlive] = useNow(false), [film, , setFilm] = useNow(false), [star, starNow, setStar] = useNow<Dino | ''>(''), [, last, setLast] = useNow<Dino>(shown[0]!, 'last')
  // What is said in the film is there before it begins.
  useEffect(() => { if (speaks.peek()) void loadMore('film') }, [])
  const heaps: Heap[] = (kind === 'sand' ? shown.map((d, i) => ({ id: d as string, at: lay.places[i]!, wide: lay.wide, high: lay.high })) : kind === 'build' ? things.map((x, i) => ({ id: x.id, at: lay.tray(i), wide: lay.long, high: lay.lies })) : []).filter(x => !free.includes(x.id)), of = shown[0]!, placeOf = (d: Dino) => lay.places[shown.indexOf(d)]!, thingOf = (id: string) => things.find(x => x.id === id)!, open = (id: string) => !shut || (cracks[id] ?? 0) >= OPEN, liesAt = (id: string) => lay.tray(things.findIndex(x => x.id === id))
  const bones = things.map(x => x.what as Bone), place = (lay.long - 2 * EDGE) / Math.max(1, lay.lies - 2 * EDGE)
  /** Where a group of bones belongs on the screen, never so small that a finger misses it. */
  const boneAt = (bone: Bone) => {
    const { box: b } = boneOf(of as Boned, bone, bones), { wide } = SKELETON[of as Boned], p = placeOf(of), pw = (wide > WIDE ? lay.wide : lay.high * wide) * INSIDE, ph = pw / wide
    return { x: p.x - pw / 2 + (b.x + b.w / 2) * pw / 100, y: p.y - ph / 2 + (b.y + b.h / 2) * ph / 100, w: Math.max(44, b.w * pw / 100), h: Math.max(44, b.h * ph / 100) }
  }
  const goals: Goal[] = kind === 'build' ? things.map(x => { const b = boneAt(x.what as Bone); return { id: x.id, at: b, reach: Math.max(70, lay.high * .34) } }) : shown.map((d, i) => ({ id: d, at: lay.places[i]!, reach: Math.max(lay.wide, lay.high) * .55 }))
  /** All is right: the top says something about one of them, the voice reads that, and then comes a short film about it. It is the one of which the film was not there for the longest time, the last one if there are more. */
  const tells = (wait = 0) => {
    const newest = last.current, d = longAgo([newest, ...shown.filter(x => x !== newest)], lately(who, 'dinos.film'), 1)[0]!, line = kind === 'eat' ? t.eats[d] : t.about[d], reads = (wait: number) => {
      setStar(d); onSay(line); naming.name(line, wait); naming.then(wait, () => sound(kind === 'eggs' ? 'chirp' : d), LONG)
      naming.then(wait + READ, () => { setEnd(true); later.after(JOY, () => setFilm(true)) }, LONG)
    }
    onEarn(); saw(who, 'dinos.film', [d])
    if (d === newest) reads(wait); else { naming.name(t.name[newest], wait); naming.then(wait + 700, () => reads(0)) }
  }
  /** Its name, and then its own voice: not through each other. */
  const roars = (d: Dino) => { naming.name(t.name[d]); naming.then(0, newest => { if (newest) sound(d) }, undefined, true) }
  const { placed, picked, thing, goal } = useBoard({
    goals, many: kind === 'eat', count: things.length,
    open: (g, taken) => kind !== 'eat' || taken.filter(x => x === g).length < bites,
    fits: (id, g) => { const x = thingOf(id); return kind === 'build' ? id === g : kind === 'eat' ? x.what === FOOD[g as Dino] : open(id) && x.of === g },
    tap: id => { if (kind !== 'eggs' || (cracksNow.current[id] ?? (shut ? 0 : OPEN)) >= OPEN) return false; const n = (cracksNow.current[id] ?? 0) + 1; setCracks({ ...cracksNow.current, [id]: n }); sound(n === OPEN ? 'chirp' : 'chop'); return true },
    onGood: (id, g) => {
      onGood(); if (kind === 'build') { sound('plop'); onSay(t.bone[thingOf(id).what as Bone]); return }
      const d = g as Dino; setLast(d); sound(kind === 'eat' ? 'munch' : 'plop'); if (kind === 'eat') setHungry('')
      // Of the last one the whole sentence is said.
      if (Object.keys(placed).length + 1 === things.length) return
      onSay(kind === 'eat' ? t.eats[d] : kind === 'eggs' ? t.little : t.about[d]); if (kind === 'bones' || kind === 'shadow') roars(d); else if (kind !== 'eat' || fed(d) + 1 === bites) naming.name(t.name[d], kind === 'eat' ? MUNCH : 0)
    },
    onMiss: (id, g) => { if (kind === 'eat') { setHungry(g as Dino); onSay(t.eats[g as Dino]) } else onSay(kind === 'build' ? t.where : !open(id) ? t.first : kind === 'shadow' || kind === 'bones' ? t.other : t.that[g as Dino]); onMiss() },
    onDone: () => { if (kind === 'build') { onEarn(); later.after(STANDS, () => { setAlive(true); tells() }) } else tells(kind === 'eat' ? MUNCH : 0) },
  })
  /** Brushed free: a dinosaur that wakes up, or a bone. */
  const found = (id: string) => {
    setFree([...freeNow.current, id]); onGood(); const all = freeNow.current.length === (kind === 'sand' ? shown.length : things.length)
    if (kind !== 'sand') { sound('plop'); if (all) { onSay(''); onTurn(1) } return }
    setLast(id as Dino); if (all) tells(); else { roars(id as Dino); onSay(t.about[id as Dino]) }
  }
  const first = things.find(x => !placed[x.id]), buried = kind === 'sand' ? shown.find(d => !free.includes(d)) : kind === 'build' ? things.find(x => !free.includes(x.id))?.id : undefined
  const fed = (d: Dino) => Object.values(placed).filter(g => g === d).length
  const goalLabel = (d: Dino) => kind === 'part' ? `${t.name[d]}: ${t.part[PART[d as keyof typeof PART]]}` : kind === 'half' ? `${t.name[d]}: ${t.half[brings]}` : kind === 'eat' ? fed(d) < bites ? `${t.name[d]}: ${t.food[FOOD[d]]}` : t.name[d] : kind === 'eggs' ? `${t.name[d]}: ${t.egg(things.findIndex(x => x.id === d) + 1)}` : t.place(t.name[d])
  const label = (id: string) => { const x = thingOf(id); return kind === 'part' ? t.part[PART[x.of as keyof typeof PART]] : kind === 'half' ? `${t.half[brings]} ${things.indexOf(x) + 1}` : kind === 'eat' ? t.food[x.what as Food] : kind === 'eggs' ? t.egg(things.indexOf(x) + 1) : kind === 'build' ? t.bone[x.what as Bone] : t.name[x.of] }
  const art = (id: string) => {
    const x = thingOf(id), it = { of: x.of, name: label(id), place }
    return kind === 'part' ? <PartPic {...it} /> : kind === 'half' ? <HalfPic {...it} half={brings} /> : kind === 'eat' ? <FoodPic of={x.what as Food} /> : kind === 'eggs' ? <EggPic of={x.of} cracks={open(id) ? OPEN : cracks[id] ?? 0} /> : kind === 'build' ? <BonePic {...it} of={x.of as Boned} bone={x.what as Bone} all={bones} /> : <DinoPic {...it} />
  }
  const name = (d: Dino, more?: ComponentChildren) => <span class="dino-name">{t.name[d]}{more}</span>, one = (d: Dino) => ({ of: d, name: t.name[d], place: WIDE })
  if (film) return <div class="act-all dino-all"><Land /><DinoFilm of={starNow.current || last.current} who={who} box={box} look={look} w={w} onSay={onSay} onDone={() => onDone()} /></div>
  return (
    <div class="act-all dino-all" data-dinos={kind} style={{ '--dino': `${lay.high}px` }}>
      <Land />
      {kind === 'build' ? <>
        <span class="dino-one" data-awake={alive ? '' : undefined} data-glad={end ? '' : undefined} style={at(placeOf(of), lay.wide, lay.high)}>{alive ? <><DinoPic {...one(of)} />{name(of)}</> : <span class="dino-bones"><Skeleton of={of as Boned} all={bones} has={Object.keys(placed)} place={WIDE} /></span>}</span>
        {!alive && things.map(x => ({ x, b: boneAt(x.what as Bone) })).sort((a, b) => b.b.w * b.b.h - a.b.w * a.b.h).map(({ x, b }) => <button type="button" key={x.id} class="g-goal dino-spot" aria-label={t.place(label(x.id))} style={at(b, b.w, b.h)} {...goal(x.id)} />)}
      </> : shown.map((d, i) => {
        const where = at(lay.places[i]!, lay.wide, lay.high), done = Object.values(placed).includes(d), up = kind === 'sand' ? free.includes(d) : done || !['shadow', 'bones'].includes(kind)
        if (kind === 'sand') return <span key={d} class="dino-one" data-star={star === d ? '' : undefined} data-awake={up ? '' : undefined} data-glad={end ? '' : undefined} style={where}><DinoPic {...one(d)} />{up && name(d)}</span>
        return (
          <button type="button" key={d} class="g-goal dino-one" data-dino={d} data-star={star === d ? '' : undefined} data-awake={up ? '' : undefined} data-glad={end || (done && (kind !== 'eat' || fed(d) === bites)) ? '' : undefined} aria-label={goalLabel(d)} style={where} {...goal(d)}>
            {kind === 'bones' && !done ? <span class="dino-bones" data-bones={d}><Skeleton of={d as Boned} place={WIDE} /></span> : <DinoPic {...one(d)} shadow={kind === 'shadow' && !done} lacks={done ? undefined : kind === 'part' ? 'part' : kind === 'half' ? brings : undefined} helps={kind !== 'half' || helps} />}
            {kind === 'eggs' && done && <span class="dino-child"><DinoPic {...one(d)} /></span>}
            {kind === 'eat' && !end && fed(d) < bites && (helps || hungry === d) && <span class="dino-thinks"><FoodPic of={FOOD[d]} /></span>}
            {up && name(d, kind === 'eat' ? <span class="dino-bites" data-bites={fed(d)}>{Array.from({ length: bites }, (_, n) => <i key={n} data-had={n < fed(d) ? '' : undefined} />)}</span> : null)}
          </button>
        )
      })}
      {heaps.length > 0 && <Sands heaps={heaps} times={grains} label={t.sand} onGone={found} />}
      {things.filter(x => kind !== 'build' || free.includes(x.id)).map(x => <button type="button" key={x.id} class="g-carry dino-carry" data-of={x.of} aria-label={label(x.id)} data-cracks={kind === 'eggs' ? open(x.id) ? OPEN : cracks[x.id] ?? 0 : undefined} {...thing(x.id, liesAt(x.id))} style={{ ...at(liesAt(x.id), lay.long, lay.lies), '--scale': picked === x.id ? 1.1 : 1 }}>{art(x.id)}</button>)}
      {kind === 'build' && things.filter(x => !free.includes(x.id)).map(x => <span key={`u${x.id}`} class="dino-under" style={at(liesAt(x.id), lay.long, lay.lies)}>{art(x.id)}</span>)}
      {buried && (hint || idle) && (p => <Hand from={{ x: p.x - 40, y: p.y }} to={{ x: p.x + 40, y: p.y + 10 }} />)(kind === 'sand' ? placeOf(buried as Dino) : liesAt(buried))}
      {!buried && first && !picked && !end && (hint && open(first.id) ? <Hand from={liesAt(first.id)} to={kind === 'build' ? boneAt(first.what as Bone) : placeOf(first.of)} /> : (idle || hint) && <Hand from={liesAt(first.id)} />)}
    </div>
  )
}
export const dinos: Game<Dig> = { id: 'dinos', make, names: true, task: (r, w, turn) => r.kind === 'build' && turn ? w.dinos.build : w.dinos.ask[r.kind], end: w => w.dinos.done, shows: r => r.shown, back: ['#cfeefc', '#e6f6d2'], Play }
