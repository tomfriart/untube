/** Getting dressed: from the shelf onto somebody, and then out, or into bed. */
import { Doll, Piece, Sky, type Mood } from './Dolls'
import { feels, FIRST, layDressing, make, type Dressing, type Hanging, type Weather } from './dressing'
import './dressing.css'
import type { Game, Playing } from './game'
import type { Area, Point } from './lay'
import { Hand, useLater } from './parts'
import { Carry, useNow } from './scene'
import type { Words } from './words'

/** So long somebody says what it thinks of it; one looks at the last thing; a jump takes; and how many there are. */
const SAYS = 1100, LOOKS = 900, JUMPS = 620, TIMES = 3
const middle = (a: Area): Point => ({ x: a.x + a.w / 2, y: a.y + a.h * .55 }), WET: Weather[] = ['rain', 'snow', 'beach']

function Play({ round, box, w, hint, idle, onGood, onMiss, onDone, onSay, onEarn }: Playing<Dressing>) {
  const t = w.dressing, later = useLater(), lay = layDressing(box, round), { dolls, hangs, photo } = round, two = dolls.length > 1
  const [on, onNow, setOn] = useNow<number[]>([], 'on'), [picked, pickedNow, setPicked] = useNow(-1), [no, , setNo] = useNow(-1), [mood, moodNow, setMood] = useNow<Record<number, Mood>>({}), [over, , setOver] = useNow(false, 'over'), [out, , setOut] = useNow(false), [jumps, jumpsNow, setJumps] = useNow(0), [up, upNow, setUp] = useNow(-1)
  const wants = hangs.filter(h => h.for >= 0).length, ready = on.length === wants
  /** What has to go on first, and still hangs there. */
  const before = ({ name, for: of }: Hanging) => (FIRST[name] ?? []).find(f => hangs.some((h, k) => h.name === f && h.for === of && !onNow.current.includes(k)))
  const feel = (d: number, m: Mood) => { setMood({ ...moodNow.current, [d]: m }); later.after(SAYS, () => { if (moodNow.current[d] === m) setMood({ ...moodNow.current, [d]: 'calm' }) }, true) }
  const refuse = (i: number, d: number, m: Mood, says: string) => { setNo(-1); requestAnimationFrame(() => setNo(i)); later.after(500, () => setNo(-1), true); feel(d, m); onSay(says); onMiss() }
  const put = (i: number, d: number) => {
    setPicked(-1); if (onNow.current.includes(i) || onNow.current.length === wants) return
    if (photo === 'turns') setOver(true)
    const it = hangs[i]!, first = before(it) as keyof typeof t.first | undefined
    if (it.for !== d) { const m = photo === 'none' ? feels(it.name, dolls[d]!.weather) : 'no'; refuse(i, d, m, photo === 'none' ? t.feels[m] : t.other); return }
    if (first) { refuse(i, d, 'no', t.first[first]); return }
    setOn([...onNow.current, i]); feel(d, 'glad'); onSay(''); onGood()
    if (onNow.current.length === wants) { onEarn(); later.after(LOOKS, () => { setOut(true); onSay(dolls.every(x => x.weather === 'night') ? t.tuck : t.jump) }) }
  }
  const dollAt = (p: Point) => lay.dolls.findIndex(a => p.x > a.x - 10 && p.x < a.x + a.w + 10 && p.y > a.y - 20 && p.y < a.y + a.h + 20)
  const jump = (d: number) => {
    if (upNow.current >= 0 || jumpsNow.current >= TIMES) return
    setUp(d); setJumps(jumpsNow.current + 1); later.after(JUMPS, () => setUp(-1)); if (jumpsNow.current === TIMES) later.after(JUMPS + LOOKS, onDone)
  }
  const worn = (d: number) => on.map(i => hangs[i]!).filter(h => h.for === d), moodOf = (d: number): Mood => mood[d] && mood[d] !== 'calm' ? mood[d] : dolls[d]!.weather === 'night' ? 'sleepy' : 'calm'
  if (out) return (
    <div class="act-all dress-out">
      {dolls.map(({ who, weather }, d) => {
        const wide = box.w / dolls.length, dh = Math.min(box.h * .8, wide * 1.05, 620), dw = dh * lay.dolls[0]!.w / lay.dolls[0]!.h, bed = weather === 'night', asleep = bed && jumps >= TIMES
        return (
          <div key={d} class="dress-place" data-weather={weather} style={{ left: `${d * wide}px`, width: `${wide}px` }}>
            {bed ? <span class="dress-bedroom" aria-hidden="true"><svg viewBox="0 0 100 80"><Sky of="night" /></svg></span> : <svg class="dress-sky" viewBox="0 0 100 80" preserveAspectRatio="xMinYMax slice" aria-hidden="true"><Sky of={weather} /></svg>}
            <button type="button" class="dress-jumps" data-voice={asleep ? undefined : who} data-up={up === d ? '' : undefined} data-bed={bed ? jumps : undefined} aria-label={bed ? t.tuck : t.jump} style={{ left: `${(wide - dw) / 2}px`, bottom: `${box.h * (bed ? .04 : .07)}px`, width: `${dw}px`, height: `${dh}px` }} onClick={() => jump(d)}>
              {bed && <i class="dress-board" aria-hidden="true"><b /></i>}
              <Doll who={who} worn={worn(d)} mood={asleep ? 'asleep' : bed ? 'sleepy' : up === d || jumps >= TIMES ? 'glad' : 'calm'} />
              {bed && <i class="dress-blanket" aria-hidden="true" />}{up === d && !bed && <i class="dress-splash" data-of={WET.includes(weather) ? weather : 'grass'} aria-hidden="true">{Array.from({ length: 7 }, (_, k) => <b key={k} style={{ '--x': `${(k - 3) * 34}px`, '--y': `${-34 - (k % 3) * 18}px` }} />)}</i>}
            </button>
          </div>
        )
      })}
      {idle && jumps < TIMES && <Hand from={{ x: box.w / dolls.length / 2, y: box.h * .6 }} />}
    </div>
  )
  const next = hangs.findIndex((h, i) => h.for >= 0 && !on.includes(i) && !before(h)), frame = { left: `${lay.photo.x}px`, top: `${lay.photo.y}px`, width: `${lay.photo.w}px`, height: `${lay.photo.h}px` }
  const wanted = hangs.filter(h => h.for === 0), shown = <><Doll who={dolls[0]!.who} worn={wanted} mood="glad" /><span class="dress-back" aria-hidden="true">?</span></>
  return (
    <div class="act-all">
      <span class="dress-floor" aria-hidden="true" style={{ top: `${lay.floor}px` }} /><span class="dress-closet" aria-hidden="true" style={{ left: `${lay.shelves.x}px`, top: `${lay.shelves.y}px`, width: `${lay.shelves.w}px`, height: `${lay.shelves.h}px` }} />
      {dolls.map(({ weather }, d) => { const a = lay.windows[d]!; return <span key={d} class="dress-window" data-weather={weather} role="img" aria-label={t.weather[weather]} style={{ left: `${a.x}px`, top: `${a.y}px`, width: `${a.w}px`, height: `${a.h}px` }}><svg viewBox="0 0 100 80" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><Sky of={weather} /></svg></span> })}
      {dolls.map(({ who }, d) => { const a = lay.dolls[d]!, look = { class: `dress-doll ${two && picked >= 0 ? 'calls' : ''}`, 'data-mood': moodOf(d), 'data-voice': who, style: { left: `${a.x}px`, top: `${a.y}px`, width: `${a.w}px`, height: `${a.h}px` } }, inside = <Doll who={who} mood={moodOf(d)} worn={worn(d)} fresh={hangs[on.at(-1)!]?.name} />; return two ? <button key={d} type="button" {...look} aria-label={t.who[who]} onClick={() => { if (pickedNow.current >= 0) put(pickedNow.current, d) }}>{inside}</button> : <div key={d} {...look} role="img" aria-label={t.who[who]}>{inside}</div> })}
      {photo === 'hangs' ? <span class="dress-photo" role="img" aria-label={t.photo} style={frame}>{shown}</span> : photo === 'turns' && <button type="button" class="dress-photo" data-over={over ? '' : undefined} aria-label={t.photo} style={frame} onClick={() => setOver(!over)}>{shown}</button>}
      {lay.rows.map(y => <span key={y} class="dress-shelf" aria-hidden="true" style={{ left: `${lay.shelves.x}px`, width: `${lay.shelves.w}px`, top: `${y + lay.size * .5}px` }} />)}
      {hangs.map((h, i) => !on.includes(i) && <Carry key={i} name={h.name} at={lay.at(i)} size={lay.size} scale={picked === i ? 1.16 : 1} kind={`dress-hangs ${no === i ? 'g-no' : ''}`} label={h.colour < 0 ? w.dressing.garment[h.name] : `${t.garment[h.name]}, ${w.colours[h.colour]!}`} pressed={picked === i} off={ready} onDrop={q => { const d = dollAt(q); if (d >= 0) put(i, d) }} onTap={() => { if (two) setPicked(picked === i ? -1 : i); else put(i, 0) }}><Piece {...h} /></Carry>)}
      {!ready && next >= 0 && (hint ? <Hand from={lay.at(next)} to={middle(lay.dolls[hangs[next]!.for]!)} /> : idle && <Hand from={lay.at(next)} />)}
    </div>
  )
}
const task = ({ dolls, hangs, photo }: Dressing, { dressing: t }: Words) => photo === 'hangs' ? t.like : photo === 'turns' ? t.remember : dolls.length > 1 ? t.both : t[hangs.some(h => h.for < 0) ? 'need' : 'help'](t.going[dolls[0]!.weather])
export const dressing: Game<Dressing> = { id: 'dressing', make, task, end: w => w.dressing.done, back: ['#ffe4ef', '#ffd3e4'], Play }
