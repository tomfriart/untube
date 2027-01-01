/** The first letter, later on: monsters that only eat what begins with their letter. */
import { useEffect } from 'preact/hooks'
import { COLOURS } from '../kids/looks'
import { say } from '../kids/sound'
import type { Feast, First } from './first'
import type { Playing } from './game'
import { grid, near, sides, type Box } from './lay'
import { at, Hand, useLater } from './parts'
import { Carry, useClicks, useNow } from './scene'
import { Thing } from './Thing'
import type { ThingName } from './things'
import { sound } from './sounds'
import type { Words } from './words'

/** Chewing, and pulling a face; how long the last one is enjoyed. */
const CHEWS = 1300, FACE = 1500, BURP = 1900, HUES = [0, 5, 4]

/** Where the monsters stand and where the food lies. */
export function layFeast(box: Box, monsters: number, food: number) {
  const wide = box.w > box.h, [a, b] = sides(box, wide ? [.36, .5, .58][monsters - 1]! : .44), top = Math.min(74, a.h * .17), stand = grid(monsters, { ...a, y: a.y + top, h: a.h - top }, .9, wide || monsters < 3 ? 1 : undefined), lies = grid(food, { x: b.x + 6, y: b.y + 6, w: b.w - 12, h: b.h - 16 })
  return { a, top, stand, high: Math.min(stand.size * .98, 380), lies, meal: Math.min(lies.size * .88, 170) }
}
function Monster({ letter, hue, open, no }: { letter: string; hue: number; open: boolean; no: boolean }) {
  const [skin, dark] = COLOURS[hue]!, look = open ? 64 : 60
  return <>
    <svg viewBox="0 0 180 200" aria-hidden="true">
      <ellipse cx="58" cy="192" rx="24" ry="9" fill={dark} /><ellipse cx="122" cy="192" rx="24" ry="9" fill={dark} />
      <path d="M14 96h152v58q0 38-38 38H52q-38 0-38-38z" fill={skin} /><path d="M22 92h136v26q-68 34-136 0z" fill="#4a0f1e" /><path d="M52 118q38-26 76 0-38 20-76 0z" fill="#ff6b7d" />
      <path class="act-teeth" d={`M14 98h152l-9 14-10-12-11 14-11-14-11 14-11-14-11 14-11-14-11 14-11-14-11 14-11-14-11 14-11-14-10 12z`} fill="#fff" />
      <path d="M20 54h140v56H20z" fill="#4a0f1e" class="act-gullet" />
      <g class="act-jaw">
        <path d="M14 100V66q0-46 46-46h60q46 0 46 46v34z" fill={skin} /><path d="M30 26 22 2l26 16zM150 26l8-24-26 16z" fill={dark} /><circle cx="62" cy="58" r="21" fill="#fff" /><circle cx="118" cy="58" r="21" fill="#fff" />
        {no ? <path d="M50 52l22 12M130 52l-22 12" stroke="#141a33" stroke-width="7" stroke-linecap="round" /> : <><circle cx="66" cy={look} r="11" fill="#141a33" /><circle cx="114" cy={look} r="11" fill="#141a33" /><circle cx="70" cy="55" r="4" fill="#fff" /><circle cx="118" cy="55" r="4" fill="#fff" /></>}
        <path d="M16 98h148l-10 12-11-12-11 12-11-12-11 12-11-12-11 12-11-12-11 12-11-12-11 12-11-12-10 12z" fill="#fff" />
      </g>
      <circle cx="90" cy="158" r="29" fill="#fff" /><text x="90" y="158" dy=".35em" text-anchor="middle" font-size="34" font-weight="900" fill="#0e2350">{letter.toUpperCase()}<tspan font-size="29" font-weight="850">{letter}</tspan></text>
    </svg>
  </>
}

const nameOf = (t: ThingName, w: Words) => w.thing[t], firstOf = (t: ThingName, w: Words) => nameOf(t, w)[0]!.toLowerCase()
export function Monsters({ feast: { letters, food }, box, w, hint, idle, onGood, onMiss, onSign, onDone, onSay, onEarn }: Omit<Playing<First>, 'round'> & { feast: Feast }) {
  const t = w.monster, later = useLater(), [, tried, setTried] = useNow<readonly ThingName[]>([], 'tried'), clicks = useClicks(), { a, top, stand, high, lies, meal } = layFeast(box, letters.length, food.length)
  const [eaten, now, setEaten] = useNow<ThingName[]>([], 'eaten'), [held, , setHeld] = useNow<ThingName | null>(null), [mouth, , setMouth] = useNow(-1), [chews, , setChews] = useNow(-1), [bah, bahNow, setBah] = useNow<[number, ThingName] | null>(null), [says, , setSays] = useNow<ThingName | null>(null), [full, , setFull] = useNow(false)
  const need = food.filter(f => letters.includes(firstOf(f, w))), one = letters.length === 1, asks = one ? t.only(letters[0]!.toUpperCase()) : t.who
  useEffect(() => { onSay(asks) }, [])
  const feed = (f: ThingName, m: number) => {
    if (now.current.includes(f) || bahNow.current?.[1] === f) return
    const l = firstOf(f, w); setMouth(-1); setHeld(null); setSays(f)
    if (letters.includes(l) && !tried.current.includes(f) && !hint) { setTried([...tried.current, f]); onSign(l, 'know', l === letters[m]) }
    if (l !== letters[m]) { setBah([m, f]); onMiss(); onSay(t.yuck(nameOf(f, w), l.toUpperCase())); later.after(FACE, () => { if (bahNow.current?.[1] !== f) return; setBah(null); setSays(null); onSay(asks) }); return }
    setEaten([...now.current, f]); setBah(null); setChews(m); sound('crunch', { loud: .5 }); onGood(); onSay(`${l.toUpperCase()}… ${nameOf(f, w)}!`); void say(w.isFor(l, f))
    const all = now.current.length === need.length
    if (all) onEarn()
    later.after(CHEWS, () => { setChews(-1); setSays(null); if (all) { setFull(true); onSay(t.gone); later.after(BURP, () => onDone()) } })
  }
  const nearest = (p: { x: number; y: number }, reach: number) => letters.findIndex((_, m) => near(stand.at(m), p) < high * reach), first = need.find(f => !eaten.includes(f)), told = says ?? (one ? held : null)
  return (
    <>
      {told && <span class="act-word" key={told} style={{ left: `${a.x + a.w / 2}px`, top: `${a.y}px`, fontSize: `${top * .62}px` }}><b>{nameOf(told, w)[0]!.toLowerCase()}</b>{nameOf(told, w).slice(1).toLowerCase()}</span>}
      {letters.map((l, m) => { const no = bah?.[0] === m, open = mouth === m || (held !== null && !no) || (hint && idle && chews < 0 && !no); return <button type="button" key={l} data-voice="monster" class={`act-monster ${no ? 'g-no' : ''} ${full ? 'full' : ''}`} aria-label={t.name(l.toUpperCase())} data-open={open ? '' : undefined} data-chews={chews === m ? '' : undefined} style={at(stand.at(m), high * .9, high)} onPointerDown={e => { if (e.button || !held) return; clicks.mark(e.currentTarget); feed(held, m) }} onClick={e => { if (held && clicks.free(e.currentTarget)) feed(held, m) }}><Monster letter={l} hue={HUES[m]!} open={open} no={no} /></button> })}
      {food.map((f, i) => !eaten.includes(f) && <Carry key={f} at={lies.at(i)} size={meal} label={nameOf(f, w)} kind={`meal ${bah?.[1] === f ? 'spat' : ''}`} pressed={held === f} off={full} onTap={() => setHeld(held === f ? null : f)} onMove={p => setMouth(p ? nearest(p, .75) : -1)} onDrop={p => { const m = nearest(p, .68); if (m >= 0) feed(f, m) }}><Thing name={f} /></Carry>)}
      {hint && first && <Hand from={lies.at(food.indexOf(first))} to={stand.at(letters.indexOf(firstOf(first, w)))} />}
    </>
  )
}
