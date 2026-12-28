/** Counting: pick them, bring them, and see them being eaten one by one. Too few or too many shows by itself. */
import { useEffect, useRef } from 'preact/hooks'
import { nth } from '../kids/looks'
import { make, type Asked, type Counting } from './counting'
import type { Game, Playing } from './game'
import { grid, near, sides, type Point } from './lay'
import { at, Hand, Hills, useLater } from './parts'
import { Carry, Friend, Tap, useNow } from './scene'
import { sound } from './sounds'

const RED = '#f2543d', GREEN = '#8ac926', HUES = [RED, GREEN], WANTS = ['red', 'green']
/** Before the first bite; from bite to bite, sooner when it is a lot; how long one looks at somebody who is glad; the next one walks up. */
const FIRST = 650, BITE = 330, GLAD = 1500, WALK = 800
const said = ({ how, want, a, b }: Asked, all: boolean) => how === 'plus' ? `${a} + ${b}${all ? ` = ${want}` : ''}` : how === 'minus' ? `${a} − ${b}${all ? ` = ${want}` : ''}` : how === 'missing' ? `${a} + ${all ? want : '?'} = ${b}` : how === 'both' ? `${a} + ${b}` : `${want}`
const Apple = ({ c }: { c: string }) => <svg class="g-thing" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 30c-10-10-38-8-38 22 0 25 17 42 28 42 5 0 6-2 10-2s5 2 10 2c11 0 28-17 28-42 0-30-28-32-38-22z" fill={c} /><path d="M50 32c0-10 3-17 10-22" fill="none" stroke="#7a4a20" stroke-width="6" stroke-linecap="round" /><path d="M56 18c8-10 20-8 24-5-5 9-15 12-24 5z" fill="#33bd74" /><ellipse cx="30" cy="50" rx="6" ry="10" fill="#fff" opacity=".45" transform="rotate(18 30 50)" /></svg>

type Where = 'tree' | 'basket' | 'mouth' | 'gone'
interface Fruit { c: number; where: Where; /** Which came first. */ order: number }
type MoodOf = 'waits' | 'eats' | 'glad' | 'full' | 'more'
function Play({ round: { asks, tree: [reds, greens], easy }, box, w, hint, idle, onGood, onMiss, onSign, onDone, onSay, onEarn }: Playing<Counting>) {
  const t = w.counting, later = useLater(), nr = useRef(0), told = useRef(-1), n = reds + greens, wide = box.w > box.h, [tree, side] = sides(box, wide ? .54 : .5)
  const [apples, now, setApples] = useNow<Fruit[]>(() => Array.from({ length: n }, (_, i) => ({ c: greens && (i % 2 ? Math.floor(i / 2) < greens : i / 2 >= reds) ? 1 : 0, where: 'tree', order: 0 })))
  const [turn, turnNow, setTurn] = useNow(0), [eaten, eatenNow, setEaten] = useNow([0, 0]), [mood, moodNow, setMood] = useNow<MoodOf>('waits'), [given, givenNow, setGiven] = useNow(false), [bite, , setBite] = useNow(false), [walks, , setWalks] = useNow(false)
  const ask = asks[turn]!, wantOf = (a: Asked) => a.how === 'both' ? [a.a!, a.b!] : [a.want, 0], want = wantOf(ask), lay = grid(n, { x: tree.x + tree.w * .08, y: tree.y + tree.h * .07, w: tree.w * .84, h: tree.h * (wide ? .58 : .62) }), size = Math.min(Math.max(lay.size * .88, Math.min(40, lay.size * .97)), 112)
  const queue = asks.length > turn + 1, big = Math.min(side.h * .46, side.w * .36), guest: Point = { x: side.x + side.w * (queue ? .74 : .78), y: side.y + side.h * .7 }, bw = Math.min(side.w * .36, side.h * .5, 230), home = { x: side.x + side.w * .2, y: side.y + side.h - bw * .4 }, basket = given ? { x: guest.x - big * .5 - bw * .38, y: Math.min(home.y, guest.y + big * .3) } : home
  const inside = apples.map((a, i) => ({ ...a, i })).filter(a => a.where === 'basket').sort((a, b) => a.order - b.order), rack = grid(Math.max(6, inside.length), { x: basket.x - bw * .4, y: basket.y - bw * .36, w: bw * .8, h: bw * .42 })
  const set = (i: number, where: Where) => setApples(now.current.map((a, k) => k === i ? { ...a, where, order: ++nr.current } : a)), left = () => { const wants = wantOf(asks[turnNow.current]!); return [wants[0]! - eatenNow.current[0]!, wants[1]! - eatenNow.current[1]!] }
  const has = (c: number) => inside.filter(a => a.c === c).length, enough = [0, 1].every(c => has(c) === want[c]! - eaten[c]!), over = [0, 1].some(c => has(c) > want[c]! - eaten[c]!)
  const first = ask.how === 'both' ? t.two : t.ask
  useEffect(() => { onSay(first) }, [turn])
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
      if (told.current !== turnNow.current) { told.current = turnNow.current; if (!easy && !hint && ['dots', 'number', 'both'].includes(ask.how)) wantOf(ask).forEach((n, c) => { if (n) onSign(`${n}`, 'know', !l[c] && !now.current.some(a => a.where === 'basket' && a.c === c)) }) }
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
      <Hills />
      <svg class="g-tree" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{ left: `${tree.x}px`, top: `${tree.y}px`, width: `${tree.w}px`, height: `${tree.h}px` }}><path d="M44 100c3-10 3-20 0-34h12c-3 14-3 24 0 34z" fill="#7a4a20" /><path d="M12 14C22-2 38 4 50 2s30-4 39 11c12 6 11 22 8 31 4 17-3 34-19 35-9 8-20 4-28 3-9 3-20 4-29-3C5 79-2 62 3 46-1 32 1 20 12 14z" fill="#1f9a59" /><path d="M16 17c9-13 23-7 34-9s25-3 34 9c10 6 9 18 7 26 3 14-3 28-16 29-8 6-17 3-25 2-8 2-17 3-25-2C11 72 5 58 9 44 6 33 7 23 16 17z" fill="#33bd74" /></svg>
      {asks.slice(turn + 1).map((_, i) => <span key={turn + i} class="act-queue" style={at({ x: box.w - big * .16, y: guest.y + big * .12 - i * big * .1 }, big * .6)}><Friend n={(turn + i + 1) * 3 + 1} size={big * .56} /></span>).reverse()}
      <div class="act-wish" style={{ left: `${side.x + side.w * .04}px`, top: `${side.y}px`, width: `${side.w * .92}px`, height: `${side.h * .36}px`, '--h': `${Math.min(side.h * .36, side.w * .5)}px`, '--long': said(ask, true).length }} data-calls={mood === 'more' ? '' : undefined} role="img" aria-label={w.wants(said(ask, done))}>
        {ask.how === 'dots' || ask.how === 'both' ? want.map((m, c) => m > 0 && <span key={c} data-wants={WANTS[c]} style={{ '--c': HUES[c] }}><b>{m}</b><span class="act-dots" style={{ '--n': Math.ceil(m / (m > 4 ? m > 12 ? 3 : 2 : 1)) }}>{Array.from({ length: m }, (_, i) => <i key={i} data-on={i < eaten[c]! ? '' : undefined} />)}</span></span>) : <strong>{said(ask, done)}</strong>}
      </div>
      <span class={`act-guest ${mood === 'full' ? 'g-no' : ''}`} data-walks={walks ? '' : undefined} data-mood={mood} data-asks={ready ? '' : undefined} style={at(guest, big)}><Friend look={nth(turn * 3 + 1)} size={big} glad={bite || done || ready} />{all > 0 && <b class="act-number" key={all}>{all}</b>}</span>
      <svg class="act-basket" viewBox="0 0 120 100" aria-hidden="true" style={moves}><path d="M20 44Q60-26 100 44" fill="none" stroke="#a8621f" stroke-width="7" /><path d="M8 46h104v12H8z" fill="#8a4f18" /></svg>
      {apples.map((a, i) => { const k = inside.findIndex(b => b.i === i), p = a.where === 'basket' ? rack.at(k) : a.where === 'tree' ? lay.at(i) : { x: guest.x, y: guest.y + big * .12 }; return <Carry key={i} at={p} size={size} kind={`apple ${a.where} ${WANTS[a.c]}`} label={a.c ? t.green : w.apple} off={given || done || a.where === 'gone' || a.where === 'mouth'} scale={a.where === 'basket' ? Math.min(.8, rack.size / size) : a.where === 'tree' ? 1 : a.where === 'mouth' ? .5 : 0} onTap={() => a.where === 'basket' && easy && enough ? give() : pick(i, a.where === 'tree' ? 'basket' : 'tree')} onDrop={q => { const there = near(q, basket) < bw * .8; if (there !== (a.where === 'basket')) pick(i, there ? 'basket' : 'tree') }}><Apple c={HUES[a.c]!} /></Carry> })}
      <Tap at={basket} size={bw} high={bw * .8} kind={`act-front ${ready && enough && easy ? 'calls' : ''}`} label={t.basket} off={!ready} onTap={give}><svg viewBox="0 0 120 100" aria-hidden="true"><path d="M8 48h104l-11 46a7 7 0 0 1-7 5H26a7 7 0 0 1-7-5z" fill="#d98a3d" /><path d="M14 64h92M18 79h84" stroke="#a8621f" stroke-width="3.500" /><rect x="2" y="42" width="116" height="11" rx="5.500" fill="#a8621f" /></svg></Tap>
      {ready && <b class="act-number basket" key={inside.length} style={{ left: `${basket.x}px`, top: `${basket.y - bw * .66}px` }}>{inside.length}</b>}
      {ready && <button type="button" class="act-bring" aria-label={t.bring} data-calls={(easy ? enough : idle) ? '' : undefined} style={at(between, arrow)} onClick={give}><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M18 50h56M52 24l28 26-28 26" fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" /></svg></button>}
      {waits && ((ready && enough && (easy || hint || idle)) ? <Hand from={{ x: basket.x, y: basket.y - bw * .02 }} /> : hint && (over ? <Hand from={rack.at(inside.findIndex(a => has(a.c) > want[a.c]! - eaten[a.c]!))} /> : free >= 0 && <Hand from={lay.at(free)} to={{ x: basket.x, y: basket.y }} />))}
    </div>
  )
}
export const counting: Game<Counting> = { id: 'counting', make, task: (r, w) => r.asks[0]!.how === 'both' ? w.counting.two : w.counting.ask, end: w => w.thanks, back: ['#8edcff', '#8edcff'], Play }
