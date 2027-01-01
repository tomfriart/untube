/** Counting: pick them, bring them, and see them being eaten one by one. Too few or too many shows by itself. */
import { useEffect, useRef } from 'preact/hooks'
import { nth } from '../kids/looks'
import { make, type Asked, type Counting, type Picked } from './counting'
import type { Game, Playing } from './game'
import { grid, near, sides, type Point } from './lay'
import { at, Hand, Hills, useLater } from './parts'
import { Carry, Friend, Meadow, Tap, useGoesOn, useNow } from './scene'
import { sound } from './sounds'

const RED = '#f2543d', GREEN = '#8ac926', HUES = [RED, GREEN], WANTS = ['red', 'green']
/** So many dots next to each other, in one, two or three rows. */
const colsOf = (m: number) => Math.ceil(m / (m > 4 ? m > 12 ? 3 : 2 : 1))
/** Before the first bite; from bite to bite, sooner when it is a lot; how long one looks at somebody who is glad; the next one walks up. */
const FIRST = 650, BITE = 330, GLAD = 1500, WALK = 800
const said = ({ how, want, a, b }: Asked, all: boolean) => how === 'plus' ? `${a} + ${b}${all ? ` = ${want}` : ''}` : how === 'minus' ? `${a} − ${b}${all ? ` = ${want}` : ''}` : how === 'missing' ? `${a} + ${all ? want : '?'} = ${b}` : how === 'both' ? `${a} + ${b}` : `${want}`
const Apple = ({ c }: { c: string }) => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 30c-10-10-38-8-38 22 0 25 17 42 28 42 5 0 6-2 10-2s5 2 10 2c11 0 28-17 28-42 0-30-28-32-38-22z" fill={c} /><path d="M50 32c0-10 3-17 10-22" fill="none" stroke="#7a4a20" stroke-width="6" stroke-linecap="round" /><path d="M56 18c8-10 20-8 24-5-5 9-15 12-24 5z" fill="#33bd74" /><ellipse cx="30" cy="50" rx="6" ry="10" fill="#fff" opacity=".45" transform="rotate(18 30 50)" /></svg>

const Berry = () => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 94C28 82 12 58 16 38 20 24 36 24 50 28 64 24 80 24 84 38 88 58 72 82 50 94z" fill="#ee3f55" /><g fill="#ffe08a">{[[34, 46], [50, 42], [66, 46], [28, 60], [43, 58], [58, 58], [71, 60], [38, 73], [52, 74], [63, 72], [50, 85]].map(([x, y]) => <ellipse key={`${x}.${y}`} cx={x} cy={y} rx="2.500" ry="3.600" />)}</g><path d="M50 32C40 38 28 36 22 28c10-2 16-6 20-12l8 6 8-6c4 6 10 10 20 12-6 8-18 10-28 4z" fill="#2f9e4f" /><path d="M50 22V8" stroke="#2f9e4f" stroke-width="6" stroke-linecap="round" /></svg>
const Carrot = () => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><path d="M48 36C44 22 34 14 24 14 26 26 34 34 46 38zM52 36C56 22 66 14 76 14 74 26 66 34 54 38zM50 38C42 26 42 12 50 2 58 12 58 26 50 38z" fill="#3fae5a" /><path d="M30 40Q50 28 70 40 72 66 50 98 28 66 30 40z" fill="#ff8b2e" /><path d="M32 52h14M54 62h12M38 74h10" stroke="#e06a10" stroke-width="4" stroke-linecap="round" /></svg>
const Cookie = () => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="51" r="42" fill="#d8954a" /><circle cx="50" cy="48" r="40" fill="#edb56c" /><g fill="#6b3d1e"><circle cx="34" cy="34" r="7" /><circle cx="62" cy="28" r="5.500" /><circle cx="70" cy="50" r="7" /><circle cx="46" cy="54" r="6" /><circle cx="28" cy="60" r="5" /><circle cx="56" cy="74" r="7" /></g></svg>
const Drawn = ({ of, c }: { of: Picked; c: number }) => of === 'apples' ? <Apple c={HUES[c]!} /> : of === 'berries' ? <Berry /> : of === 'carrots' ? <Carrot /> : <Cookie />
/** Where they hang or lie, in a square that is drawn as wide and high as there is room. */
const Grows = ({ of }: { of: Picked }) => of === 'apples' ? <><path d="M44 100c3-10 3-20 0-34h12c-3 14-3 24 0 34z" fill="#7a4a20" /><path d="M12 14C22-2 38 4 50 2s30-4 39 11c12 6 11 22 8 31 4 17-3 34-19 35-9 8-20 4-28 3-9 3-20 4-29-3C5 79-2 62 3 46-1 32 1 20 12 14z" fill="#1f9a59" /><path d="M16 17c9-13 23-7 34-9s25-3 34 9c10 6 9 18 7 26 3 14-3 28-16 29-8 6-17 3-25 2-8 2-17 3-25-2C11 72 5 58 9 44 6 33 7 23 16 17z" fill="#33bd74" /></>
  : of === 'berries' ? <><path d="M6 100C-4 78 2 62 6 52 0 34 10 18 24 18 32 4 48 4 54 10 66 0 84 8 86 22 98 28 100 44 94 54 102 72 100 88 96 100z" fill="#1f8a4c" /><path d="M12 100C4 80 8 66 12 54 8 38 16 26 28 25 36 12 48 14 54 18 66 10 78 16 80 28 90 34 92 46 87 56 93 72 92 88 88 100z" fill="#37b062" />{[[14, 30], [60, 14], [90, 44], [8, 74], [92, 82], [34, 20]].map(([x, y]) => <circle key={`${x}.${y}`} cx={x} cy={y} r="2.200" fill="#fff" />)}</>
  : of === 'carrots' ? <><rect x="0" y="4" width="100" height="94" rx="6" fill="#7b4d2a" /><rect x="3" y="7" width="94" height="88" rx="5" fill="#96613a" />{[18, 32, 46, 60, 74, 88].map(y => <path key={y} d={`M8 ${y}h84`} stroke="#7b4d2a" stroke-width="1.600" stroke-linecap="round" stroke-dasharray="9 5" />)}</>
  : <><rect x="0" y="4" width="100" height="94" rx="6" fill="#8493ab" /><rect x="3" y="7" width="94" height="88" rx="4" fill="#dfe6f0" /><rect x="7" y="12" width="86" height="78" rx="2" fill="#fbf3e2" /></>
/** Behind them: the hills, the ground of the garden, or the table. */
const GROUND: Record<Picked, readonly [string, string] | null> = { apples: null, berries: null, carrots: ['#33bd74', '#5dd88b'], cookies: ['#c98a4f', '#dda76b'] }

type Where = 'tree' | 'basket' | 'mouth' | 'gone'
interface Fruit { c: number; where: Where; /** Which came first. */ order: number }
type MoodOf = 'waits' | 'eats' | 'glad' | 'full' | 'more'
function Play({ round: { of, asks, tree: [reds, greens], easy }, box, w, hint, idle, onGood, onMiss, onSign, onDone, onSay, onEarn }: Playing<Counting>) {
  const t = w.counting, later = useLater(), back = useRef(useGoesOn()), [, told, setTold] = useNow(-1, 'told'), n = reds + greens, wide = box.w > box.h, [tree, side] = sides(box, wide ? .54 : .5)
  const [apples, now, setApples] = useNow<Fruit[]>(() => Array.from({ length: n }, (_, i) => ({ c: greens && (i % 2 ? Math.floor(i / 2) < greens : i / 2 >= reds) ? 1 : 0, where: 'tree', order: 0 })), 'apples'), nr = useRef(Math.max(0, ...apples.map(a => a.order)))
  const [turn, turnNow, setTurn] = useNow(0, 'turn'), [eaten, eatenNow, setEaten] = useNow([0, 0], 'eaten'), [mood, moodNow, setMood] = useNow<MoodOf>('waits', 'mood'), [given, givenNow, setGiven] = useNow(false), [bite, , setBite] = useNow(false), [walks, , setWalks] = useNow(false)
  const ask = asks[turn]!, wantOf = (a: Asked) => a.how === 'both' ? [a.a!, a.b!] : [a.want, 0], want = wantOf(ask), dots = ask.how === 'dots' || ask.how === 'both' ? want.filter(m => m > 0) : null, ground = GROUND[of], lay = grid(n, { x: tree.x + tree.w * .08, y: tree.y + tree.h * (of === 'apples' ? .07 : of === 'berries' ? .2 : .1), w: tree.w * .84, h: tree.h * (of !== 'apples' ? .76 : wide ? .58 : .62) }), size = Math.min(Math.max(lay.size * .88, Math.min(40, lay.size * .97)), 112)
  const queue = asks.length > turn + 1, big = Math.min(side.h * .46, side.w * .36), guest: Point = { x: side.x + side.w * (queue ? .74 : .78), y: side.y + side.h * .7 }, bw = Math.min(side.w * .36, side.h * .5, 230), home = { x: side.x + side.w * .2, y: side.y + side.h - bw * .4 }, basket = given ? { x: guest.x - big * .5 - bw * .38, y: Math.min(home.y, guest.y + big * .3) } : home
  const inside = apples.map((a, i) => ({ ...a, i })).filter(a => a.where === 'basket').sort((a, b) => a.order - b.order), rack = grid(Math.max(6, inside.length), { x: basket.x - bw * .4, y: basket.y - bw * .36, w: bw * .8, h: bw * .42 })
  const set = (i: number, where: Where) => setApples(now.current.map((a, k) => k === i ? { ...a, where, order: ++nr.current } : a)), left = () => { const wants = wantOf(asks[turnNow.current]!); return [wants[0]! - eatenNow.current[0]!, wants[1]! - eatenNow.current[1]!] }
  const has = (c: number) => inside.filter(a => a.c === c).length, enough = [0, 1].every(c => has(c) === want[c]! - eaten[c]!), over = [0, 1].some(c => has(c) > want[c]! - eaten[c]!)
  const first = ask.how === 'both' ? t.two : t.ask[of]
  useEffect(() => { if (back.current) { back.current = false; return } onSay(first) }, [turn])
  const pick = (i: number, where: 'tree' | 'basket') => {
    if (givenNow.current || moodNow.current === 'glad' || now.current[i]!.where === where) return
    set(i, where); onGood()
    const l = left(), k = [0, 1].map(c => now.current.filter(a => a.where === 'basket' && a.c === c).length)
    onSay(!k[0] && !k[1] ? first : easy && k[0] === l[0] && k[1] === l[1] ? t.enough : t.ready)
  }
  const give = () => {
    if (givenNow.current || moodNow.current === 'glad' || !now.current.some(a => a.where === 'basket')) return
    setGiven(true); setMood('eats'); onSay(t.along)
    const pace = Math.max(360, 760 - ask.want * 24)
    const eat = () => {
      const l = left(), i = now.current.map((a, k) => ({ ...a, k })).filter(a => a.where === 'basket' && l[a.c]! > 0).sort((a, b) => a.order - b.order)[0]?.k
      if (i !== undefined) { set(i, 'mouth'); setBite(true); sound('crunch', { loud: .6 }); later.after(BITE, () => { set(i, 'gone'); const e = [...eatenNow.current]; e[now.current[i]!.c]!++; setEaten(e); setBite(false); onGood() }); later.after(Math.max(BITE + 20, pace), eat); return }
      const rest = now.current.some(a => a.where === 'basket'), short = l[0]! + l[1]!
      // Only where it counts by itself, and not a sum: that one is about more than the number.
      if (told.current !== turnNow.current) { setTold(turnNow.current); if (!easy && !hint && ['dots', 'number', 'both'].includes(ask.how)) wantOf(ask).forEach((n, c) => { if (n) onSign(`${n}`, 'know', !l[c] && !now.current.some(a => a.where === 'basket' && a.c === c)) }) }
      if (rest) { setMood('full'); onMiss(); onSay(short ? t.others : t.full); later.after(700, () => setApples(now.current.map(a => a.where === 'basket' ? { ...a, where: 'tree' } : a))) }
      later.after(rest ? 1700 : 300, () => {
        setGiven(false)
        if (short) { setMood('more'); if (!rest) onMiss(); onSay(t.hungry(short)); return }
        setMood('glad'); onSay(t.yum); const last = turnNow.current === asks.length - 1
        if (last) onEarn()
        later.after(GLAD, () => { if (last) { onDone(); return } setWalks(true); later.after(WALK, () => { setTurn(turnNow.current + 1); setEaten([0, 0]); setMood('waits'); setApples(now.current.map(a => a.where === 'gone' ? { ...a, where: 'tree' } : a)); setWalks(false) }) })
      })
    }
    later.after(FIRST, eat)
  }
  const free = apples.findIndex(a => a.where === 'tree' && has(a.c) < want[a.c]! - eaten[a.c]!), waits = !given && mood !== 'glad', ready = waits && inside.length > 0, all = eaten[0]! + eaten[1]!, arrow = Math.min(side.w * .2, side.h * .26, 92), between = { x: (home.x + bw * .5 + guest.x - big * .5) / 2, y: guest.y + big * .06 }, done = mood === 'glad'
  const moves = { left: `${basket.x - bw / 2}px`, top: `${basket.y - bw * .4}px`, width: `${bw}px`, height: `${bw * .8}px` }
  return (
    <div class="act-all">
      {ground ? <Meadow from={(tree.y + tree.h * .1) / box.h} colours={ground} /> : <Hills />}
      <svg class="g-tree" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ left: `${tree.x}px`, top: `${tree.y}px`, width: `${tree.w}px`, height: `${tree.h}px` }}><Grows of={of} /></svg>
      {asks.slice(turn + 1).map((_, i) => <span key={turn + i} class="act-queue" style={at({ x: box.w - big * .16, y: guest.y + big * .12 - i * big * .1 }, big * .6)}><Friend n={(turn + i + 1) * 3 + 1} size={big * .56} /></span>).reverse()}
      <div class="act-wish" style={{ left: `${side.x + side.w * .04}px`, top: `${side.y}px`, width: `${side.w * .92}px`, height: `${side.h * .36}px`, '--h': `${Math.min(side.h * .36, side.w * .5, dots ? side.w * .92 / (.35 + dots.length * .45 + dots.reduce((s, m) => s + colsOf(m), 0) * .2) : Infinity)}px`, '--long': said(ask, true).length }} data-calls={mood === 'more' ? '' : undefined} role="img" aria-label={w.wants(said(ask, done))}>
        {ask.how === 'dots' || ask.how === 'both' ? want.map((m, c) => m > 0 && <span key={c} data-wants={WANTS[c]} style={{ '--c': HUES[c] }}><b>{m}</b><span class="act-dots" style={{ '--n': colsOf(m) }}>{Array.from({ length: m }, (_, i) => <i key={i} data-on={i < eaten[c]! ? '' : undefined} />)}</span></span>) : <strong>{said(ask, done)}</strong>}
      </div>
      <span class={`act-guest ${mood === 'full' ? 'g-no' : ''}`} data-walks={walks ? '' : undefined} data-mood={mood} data-asks={ready ? '' : undefined} style={at(guest, big)}><Friend look={nth(turn * 3 + 1)} size={big} glad={bite || done || ready} />{all > 0 && <b class="act-number" key={all}>{all}</b>}</span>
      <svg class="act-basket" viewBox="0 0 120 100" aria-hidden="true" style={moves}><path d="M20 44Q60-26 100 44" fill="none" stroke="#a8621f" stroke-width="7" /><path d="M8 46h104v12H8z" fill="#8a4f18" /></svg>
      {apples.map((a, i) => { const k = inside.findIndex(b => b.i === i), p = a.where === 'basket' ? rack.at(k) : a.where === 'tree' ? lay.at(i) : { x: guest.x, y: guest.y + big * .12 }; return <Carry key={i} at={p} size={size} kind={`apple ${of} ${a.where} ${WANTS[a.c]}`} label={a.c ? t.green : t.one[of]} off={given || done || a.where === 'gone' || a.where === 'mouth'} scale={a.where === 'basket' ? Math.min(.8, rack.size / size) : a.where === 'tree' ? 1 : a.where === 'mouth' ? .5 : 0} onTap={() => a.where === 'basket' && easy && enough ? give() : pick(i, a.where === 'tree' ? 'basket' : 'tree')} onDrop={q => { const there = near(q, basket) < bw * .8; if (there !== (a.where === 'basket')) pick(i, there ? 'basket' : 'tree') }}><Drawn of={of} c={a.c} /></Carry> })}
      <Tap at={basket} size={bw} high={bw * .8} kind={`act-front ${ready && enough && easy ? 'calls' : ''}`} label={t.basket} off={!ready} onTap={give}><svg viewBox="0 0 120 100" aria-hidden="true"><path d="M8 48h104l-11 46a7 7 0 0 1-7 5H26a7 7 0 0 1-7-5z" fill="#d98a3d" /><path d="M14 64h92M18 79h84" stroke="#a8621f" stroke-width="3.500" /><rect x="2" y="42" width="116" height="11" rx="5.500" fill="#a8621f" /></svg></Tap>
      {ready && <b class="act-number basket" key={inside.length} style={{ left: `${basket.x}px`, top: `${basket.y - bw * .66}px` }}>{inside.length}</b>}
      {ready && <button type="button" class="act-bring" aria-label={t.bring} data-calls={(easy ? enough : idle) ? '' : undefined} style={at(between, arrow)} onClick={give}><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M18 50h56M52 24l28 26-28 26" fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" /></svg></button>}
      {waits && ((ready && enough && (easy || hint || idle)) ? <Hand from={{ x: basket.x, y: basket.y - bw * .02 }} /> : hint && (over ? <Hand from={rack.at(inside.findIndex(a => has(a.c) > want[a.c]! - eaten[a.c]!))} /> : free >= 0 && <Hand from={lay.at(free)} to={{ x: basket.x, y: basket.y }} />))}
    </div>
  )
}
export const counting: Game<Counting> = { id: 'counting', make, task: (r, w) => r.asks[0]!.how === 'both' ? w.counting.two : w.counting.ask[r.of], end: w => w.thanks, back: ['#8edcff', '#8edcff'], Play }
