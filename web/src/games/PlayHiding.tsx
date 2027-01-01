/** Hide and seek: they really hide, and one really has to look. */
import type { ComponentChildren } from 'preact'
import { useEffect } from 'preact/hooks'
import { COLOURS } from '../kids/looks'
import type { Game, Playing } from './game'
import { make, placesOf, type Hiding, type Kind } from './hiding'
import type { Point } from './lay'
import { at, Hand, useLater } from './parts'
import { sound } from './sounds'
import { Friend, hold, Meadow, Sun, useClicks, useEvery, useGoesOn, useNow } from './scene'
import { Thing } from './Thing'

interface Drawn { /** How wide a friend is in it, of 200, and how far from its foot. */ size: number; low: number; /** So far it comes up when found, of its own height. */ rise: number; back?: ComponentChildren; front: ComponentChildren }
const G = ({ c, children }: { c: string; children: ComponentChildren }) => <g class="act-part" data-goes={c}>{children}</g>
const crate = (light: string, dark: string, sign: ComponentChildren): Drawn => ({ size: 84, low: 14, rise: .62, back: <path d="M30 92h140v50H30z" fill="#4a2408" />,
  front: <><rect x="24" y="102" width="152" height="88" rx="10" fill={light} /><path d="M24 146h152" stroke={dark} stroke-width="5" />{sign}<G c="lid"><rect x="15" y="80" width="170" height="27" rx="10" fill={dark} /></G></> })
const DRAWN: Record<Kind, Drawn> = {
  bush: { size: 84, low: 6, rise: .3, back: <path d="M20 190C2 150 26 112 58 116c4-36 52-48 70-26 30-14 60 8 56 38 18 12 16 44 2 62z" fill="#157a45" />,
    front: <><G c="left"><path d="M112 190V70c-28-16-66 0-66 36-34 2-50 38-38 84z" fill="#27a864" /><circle cx="52" cy="140" r="8" fill="#ff8ccb" /><circle cx="86" cy="104" r="7" fill="#fff" /></G><G c="right"><path d="M88 190V70c28-16 66 0 66 36 34 2 50 38 38 84z" fill="#1f9a59" /><circle cx="150" cy="136" r="8" fill="#ffcb2e" /><circle cx="118" cy="168" r="7" fill="#ff8ccb" /></G></> },
  crate: crate('#e09a4b', '#b8702c', <path d="M100 116l7 14 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z" fill="#fff" opacity=".8" />),
  chest: crate('#b394ff', '#7a55e6', <circle cx="100" cy="146" r="17" fill="#ffcb2e" />),
  barrel: { size: 76, low: 16, rise: .66, back: <ellipse cx="100" cy="90" rx="54" ry="14" fill="#4a2408" />, front: <><path d="M44 88q56 20 112 0 18 52 0 102H44q-18-50 0-102z" fill="#c97a35" /><path d="M37 118q63 20 126 0M37 160q63 20 126 0" fill="none" stroke="#7a4a20" stroke-width="8" /><G c="lid"><ellipse cx="100" cy="86" rx="62" ry="16" fill="#a8621f" /><circle cx="100" cy="76" r="8" fill="#7a4a20" /></G></> },
  tent: { size: 74, low: 2, rise: .1, back: <><path d="M100 14 198 190H2z" fill="#ff8a6b" /><path d="M100 40 174 190H26z" fill="#5a2210" /></>, front: <><G c="flap-left"><path d="M100 38 24 190h78z" fill="#ffc4ad" /></G><G c="flap-right"><path d="M100 38l76 152H98z" fill="#ffb095" /></G><path d="M100 14V2l22 7-22 8" fill="#ffcb2e" stroke="#ffcb2e" stroke-width="3" /></> },
  tree: { size: 56, low: 5, rise: .08, back: <><path d="M56 192c12-30 8-70 0-104h88c-8 34-12 74 0 104z" fill="#8a5426" /><g fill="#1f9a59"><circle cx="44" cy="66" r="42" /><circle cx="156" cy="66" r="42" /><circle cx="100" cy="42" r="50" /></g><g fill="#33bd74"><circle cx="58" cy="56" r="28" /><circle cx="112" cy="36" r="32" /><circle cx="150" cy="72" r="24" /></g><path d="M68 188v-58a32 32 0 0 1 64 0v58z" fill="#3a1c06" /></>, front: <G c="door"><path d="M68 188v-58a32 32 0 0 1 64 0v58z" fill="#d98a3d" /><path d="M84 106v82M100 98v90M116 106v82" stroke="#b8702c" stroke-width="3" /><circle cx="121" cy="148" r="6" fill="#ffcb2e" /></G> },
  washing: { size: 82, low: 4, rise: .1, back: <path d="M14 190V26M186 190V26M14 34q86 18 172 0" fill="none" stroke="#7a4a20" stroke-width="7" stroke-linecap="round" />, front: <><G c="slide"><path d="M34 40q62 9 122 2v144H34z" fill="#fff" /><path d="M34 70h122M34 104h122M34 138h122M34 170h122" stroke="#8edcff" stroke-width="13" /></G><path d="M52 34v16M100 38v16M142 36v16" stroke="#ff9d42" stroke-width="7" stroke-linecap="round" /></> },
  curtain: { size: 82, low: 2, rise: .1, back: <><rect x="36" y="18" width="128" height="112" rx="8" fill="#fff" /><rect x="44" y="26" width="112" height="96" fill="#aee6ff" /><circle cx="128" cy="52" r="15" fill="#ffcb2e" /></>, front: <><G c="flap-left"><path d="M12 12h92v176H12z" fill="#ff8a6b" /><path d="M34 12v176M58 12v176M82 12v176" stroke="#e8694a" stroke-width="6" /></G><G c="flap-right"><path d="M96 12h92v176H96z" fill="#ff8a6b" /><path d="M118 12v176M142 12v176M166 12v176" stroke="#e8694a" stroke-width="6" /></G><path d="M4 11h192" stroke="#7a4a20" stroke-width="9" stroke-linecap="round" /></> },
  wardrobe: { size: 80, low: 12, rise: .08, back: <><rect x="20" y="4" width="160" height="182" rx="10" fill="#b8702c" /><rect x="31" y="15" width="138" height="158" fill="#4a2408" /><path d="M31 34h138" stroke="#d9b38c" stroke-width="5" /></>, front: <><G c="flap-left"><rect x="29" y="13" width="72" height="162" rx="5" fill="#e0a35e" /><rect x="39" y="26" width="50" height="58" rx="6" fill="#c98a45" /><circle cx="90" cy="100" r="6" fill="#5a3413" /></G><G c="flap-right"><rect x="99" y="13" width="72" height="162" rx="5" fill="#e0a35e" /><rect x="111" y="26" width="50" height="58" rx="6" fill="#c98a45" /><circle cx="110" cy="100" r="6" fill="#5a3413" /></G></> },
  bed: { size: 74, low: 34, rise: .16, back: <><path d="M8 60h18v130H8zM176 92h16v98h-16z" fill="#8a5426" /><rect x="16" y="134" width="168" height="40" rx="8" fill="#fff" /><rect x="26" y="112" width="52" height="28" rx="13" fill="#fff" /></>, front: <G c="blanket"><path d="M40 172c-8-50 16-98 62-98 40 0 56 40 82 60v38z" fill="#5b9dff" /><path d="M70 168c-4-34 10-70 34-88M110 168c0-30 4-54 12-88M150 168c0-16 0-30 6-48" fill="none" stroke="#fff" stroke-width="7" opacity=".6" /></G> },
  table: { size: 82, low: 2, rise: .06, back: <path d="M30 80v110M170 80v110" stroke="#7a4a20" stroke-width="10" />, front: <><G c="cloth"><path d="M14 76h172l6 108q-12 10-24 0t-24 0-24 0-24 0-24 0-24 0-24 0-12-4z" fill="#ffcb2e" /><path d="M12 112h176M10 148h180" stroke="#fff" stroke-width="9" opacity=".7" /></G><rect x="6" y="68" width="188" height="17" rx="8" fill="#b8702c" /><path d="M84 68h32l5-26H79z" fill="#5b9dff" /><path d="M100 44V20" stroke="#1f9a59" stroke-width="5" /><circle cx="100" cy="17" r="12" fill="#ff8ccb" /></> },
  chair: { size: 80, low: 2, rise: .3, back: null, front: <G c="aside"><path d="M36 190V86q0-26 26-26h76q26 0 26 26v104z" fill="#35d6c7" /><path d="M16 190v-52q0-20 18-20t18 20v14h96v-14q0-20 18-20t18 20v52z" fill="#1fae9f" /><path d="M26 190h16M158 190h16" stroke="#00302c" stroke-width="8" /></G> },
}

/** Behind the garden and the wood, and the room itself. */
const PINES = [4, 13, 22, 31, 42, 52, 61, 71, 80, 90, 98]
const Behind = ({ scene, sun }: { scene: Hiding['scene']; sun: number }) => scene === 'room'
  ? <><svg class="act-land" viewBox="0 0 1180 700" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0h1180v400H0z" fill="#ffe3b0" />{Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${i * 100 + 30} 0h34v400h-34z`} fill="#ffd894" />)}<path d="M0 400h1180v300H0z" fill="#e8b27a" /><path d="M0 392h1180v18H0z" fill="#fff" /></svg><i class="act-rug" /></>
  : <><Sun size={sun} />{scene === 'wood' && <svg class="act-land" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{PINES.map((x, i) => <path key={x} d={`M${x - 5} 48L${x} ${18 + i * 7 % 12}L${x + 5} 48z`} fill={i % 2 ? '#1f8a5a' : '#2a9d68'} />)}</svg>}<Meadow from={.43} colours={scene === 'wood' ? ['#27a864', '#46c47d'] : ['#33bd74', '#5dd88b']} /></>
const PAINT = { garden: '#8edcff', wood: '#c4ebff', room: '#ffe3b0' }, NIGHT = '#101640'
/** Before they go; a run to a place; how long one looks at who is found; so far one pulls a place open until it stays open. */
const FIRST = 1500, RUN = 950, FOUND = 1050, ENOUGH = .45

type Where = 'line' | 'runs' | 'in' | 'home'
interface One { look: number; where: Where; spot: number }
function Play({ round, box, look, w, hint, idle, onGood, onMiss, onDone, onSay, onPaint, onEarn }: Playing<Hiding>) {
  const { scene, spots, friends, others, closed, order, sneaks, night, upTo, signs } = round, later = useLater(), clicks = useClicks(), t = w.hiding, wide = box.w > box.h, many = friends.length, unit = wide ? Math.min(box.w * .2, box.h * .34) : Math.min(box.w * .43, box.h * .205)
  // Not one that looks like the child itself.
  const looks = COLOURS.map((_, i) => i).filter(i => COLOURS[i]![0] !== look.colour), top = Math.min(104, Math.max(62, box.h * .15)), slot = Math.min(top * .72, box.w / (many + 1.5))
  const place = placesOf(box, spots).map((p, i) => ({ ...p, ...DRAWN[spots[i]!.kind] , S: p.size, wide: DRAWN[spots[i]!.kind].size }))
  const goesOn = useGoesOn(), [all, now, setAll] = useNow<One[]>(() => friends.map(f => ({ look: looks[f.look % looks.length]!, spot: f.spot, where: 'line' })), 'all')
  const [open, opens, setOpen] = useNow<Record<number, number>>({}), [seen, seenNow, setSeen] = useNow<number[]>([], 'seen'), [sign, , setSign] = useNow(-1), [no, , setNo] = useNow(-1), [phase, phaseNow, setPhase] = useNow<'line' | 'count' | 'seek' | 'end'>('line', 'phase'), [count, countNow, setCount] = useNow(0, 'count'), [lit, , setLit] = useNow<Point>({ x: box.w / 2, y: box.h * .6 })
  const line = (i: number): Point => ({ x: box.w / 2 + (i - (many - 1) / 2) * Math.min(box.w / (many + .6), unit * .95), y: box.h * (wide ? .56 : .5) }), home = (i: number): Point => ({ x: box.w / 2 + (i - (many - 1) / 2) * slot * 1.24, y: top * .52 })
  const change = (who: number, to: Partial<One>) => setAll(now.current.map(f => f.look === who ? { ...f, ...to } : f)), openTo = (i: number, o: number) => setOpen({ ...opens.current, [i]: o }), asked = all.find(f => f.where !== 'home'), where = order ? t.first : night ? t.torch : t.where
  useEffect(() => { if (goesOn) return; onPaint(PAINT[scene]); onSay(t.off); later.after(FIRST, () => { setPhase('count'); onSay(closed ? t.closed : t.watch) }) }, [])

  const run = (who: number, spot: number) => { change(who, { where: 'runs', spot }); openTo(spot, .85); later.after(RUN, () => { change(who, { where: 'in' }); openTo(spot, 0) }) }
  const tell = () => {
    const c = countNow.current + 1
    if (c > upTo) return
    setCount(c); onGood()
    if (!closed) { const f = now.current[c - 1]!; run(f.look, f.spot) } else if (c === 1) now.current.forEach((f, i) => later.after(150 + i * 120, () => run(f.look, f.spot)))
    if (c === upTo) later.after(closed ? 1100 : 1300, () => { setPhase('seek'); if (night) onPaint(NIGHT); onSay(where) })
  }
  // Now and then somebody can not keep still: it rustles, and one sees two eyes.
  useEvery(signs, () => { const those = now.current.filter(f => f.where === 'in' && !opens.current[f.spot]), f = those[Math.floor(Math.random() * those.length)]; if (!f) return; setSign(f.spot); sound('hehe', { loud: .8, pan: (place[f.spot]!.x / box.w * 2 - 1) * .7 }); later.after(900, () => setSign(-1), true) }, phase === 'seek')
  const sneak = () => {
    const f = now.current.filter(f => f.where === 'in' && !opens.current[f.spot]).at(-1), free = spots.map((_, i) => i).filter(i => !now.current.some(q => q.spot === i && q.where !== 'home') && !opens.current[i]), to = free[Math.floor(Math.random() * free.length)]
    if (!f || to === undefined) return
    const was = f.spot; openTo(was, .8); onSay(t.moves); later.after(420, () => { run(f.look, to); later.after(300, () => openTo(was, 0)) })
  }
  const search = (i: number) => {
    if (phaseNow.current !== 'seek' || opens.current[i] === 1) return
    openTo(i, 1); setSign(-1); setSeen([...new Set([...seenNow.current, i])])
    const f = now.current.find(q => q.where === 'in' && q.spot === i)
    if (!f) { onMiss(); later.after(closed ? 1500 : 2600, () => openTo(i, 0), true); return }
    if (order && f.look !== now.current.find(q => q.where !== 'home')?.look) { onMiss(); setNo(i); onSay(t.notMe); later.after(1500, () => { setNo(-1); openTo(i, 0); onSay(where) }, true); return }
    onGood()
    later.after(FOUND, () => {
      change(f.look, { where: 'home' }); later.after(350, () => openTo(i, 0)); const left = now.current.filter(q => q.where !== 'home').length
      if (left) { onSay(order ? where : t.left(left)); if (sneaks) later.after(900, sneak); return }
      onEarn(); later.after(800, () => { setPhase('end'); onPaint(PAINT[scene]); onSay(t.all) }); later.after(3400, () => onDone())
    })
  }
  const pull = (e: PointerEvent, i: number) => {
    const el = e.currentTarget as HTMLElement
    if (phase !== 'seek' || opens.current[i] === 1) return
    if (night) { hold(e, { up: (_, moved) => { clicks.mark(el); if (!moved) search(i) } }); return }
    const far = place[i]!.S * .62; let o = 0
    hold(e, { move: (_, by) => { o = Math.min(1, Math.hypot(by.x, by.y) / far); el.dataset.pulled = ''; el.style.setProperty('--o', `${o}`) }, up: (_, moved) => { clicks.mark(el); delete el.dataset.pulled; el.style.removeProperty('--o'); if (!moved || o > ENOUGH) search(i) } })
  }
  const shine = (e: PointerEvent) => { if (!night) return; const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); setLit({ x: e.clientX - r.left, y: e.clientY - r.top }) }
  const found = all.filter(f => f.where === 'home').length, next = all.find(f => f.where === 'in' && (!order || f.look === asked?.look)), big = Math.min(150, box.h * .24), button = { x: box.w / 2, y: closed ? box.h * .5 : box.h - big * .62 }
  return (
    <div class="act-all" onPointerMove={shine} onPointerDown={shine}>
      <Behind scene={scene} sun={unit * .5} />
      {place.map(({ x, y, S, wide: part, low, rise, back, front }, i) => { const f = all.find(q => q.where === 'in' && q.spot === i), size = S * part / 200, o = open[i] ?? 0; return (
        <button type="button" key={i} class={`act-spot ${sign === i ? 'act-rustles' : ''}`} aria-label={t.place(i + 1)} data-friend={f ? '' : undefined} style={{ left: `${x - S / 2}px`, top: `${y - S * .95}px`, width: `${S}px`, height: `${S}px`, zIndex: Math.round(y), '--o': o || (sign === i ? .24 : 0) }} onPointerDown={e => pull(e, i)} onClick={e => { if (clicks.free(e.currentTarget)) search(i) }}>
          <svg viewBox="0 0 200 200" aria-hidden="true">{back}</svg>
          <span class={`act-in ${no === i ? 'g-no' : ''}`} style={{ bottom: `${low / 2 + 5}%`, '--rise': `${-rise * size * 1.1}px` }}>{f ? <Friend n={f.look} size={size} glad={o === 1 && no !== i} /> : seen.includes(i) && o ? <span class="act-other" style={{ width: `${size * .8}px` }}><Thing name={others[i]!} /></span> : null}</span>
          <svg viewBox="0 0 200 200" aria-hidden="true">{front}</svg>
        </button>
      ) })}
      {night && phase === 'seek' && <><div class="act-dark" style={{ '--x': `${lit.x}px`, '--y': `${lit.y}px`, '--r': `${unit * (.85 + found * .22)}px` }} />{sign >= 0 && all.some(f => f.where === 'in' && f.spot === sign) && <span class="act-eyes" style={at({ x: place[sign]!.x, y: place[sign]!.y - place[sign]!.S * .42 }, unit * .3, unit * .15)}><i /><i /></span>}</>}
      {(phase === 'seek' || phase === 'end') && all.map((f, i) => f.where !== 'home' && <span key={`s${f.look}`} class="act-shade" data-asked={order && f.look === asked?.look ? '' : undefined} style={at(home(i), slot)}><Friend n={f.look} size={slot * (order && f.look === asked?.look ? .8 : .72)} mood="asleep" /></span>)}
      {all.map((f, i) => { const s = place[f.spot]!, there = f.where === 'line' ? line(i) : f.where === 'home' ? phase === 'end' ? line(i) : home(i) : { x: s.x, y: s.y - s.S * .3 }, size = f.where === 'line' || phase === 'end' ? unit * .62 : f.where === 'home' ? slot * .8 : s.S * s.wide / 200; return <span key={f.look} class={`act-runs ${f.where === 'runs' ? 'hops' : phase === 'end' || f.where === 'line' ? 'dances' : ''}`} data-gone={f.where === 'in' ? '' : undefined} style={{ left: `${there.x}px`, top: `${there.y}px`, scale: String(size / 100), zIndex: f.where === 'runs' ? 1400 : 1500, animationDelay: `${i * 90}ms` }}><span><Friend n={f.look} size={100} glad={f.where !== 'in'} /></span></span> })}
      {closed && <div class="act-lids" data-shut={phase === 'count' ? '' : undefined} style={{ '--c': look.colour, '--ink': look.ink }}><i>{[-3, -2, -1, 0, 1, 2, 3].map(k => <b key={k} style={{ left: `${50 + k * 11}%`, bottom: `${-34 + Math.abs(k) ** 2 * 1.9}px`, rotate: `${k * -9}deg` }} />)}</i><i /></div>}
      {phase === 'count' && <button type="button" class="act-count" aria-label={t.count} onPointerDown={e => { if (e.button) return; clicks.mark(e.currentTarget); tell() }} onClick={e => { if (clicks.free(e.currentTarget)) tell() }} style={at(button, big)}><b key={count}>{count || 1}</b>{!count && <i />}</button>}
      {phase === 'count' && (hint || idle) && <Hand from={button} />}
      {phase === 'end' && <span class="act-runs dances" style={{ left: `${box.w / 2}px`, top: `${line(0).y + unit * .75}px`, scale: String(unit * .72 / 100), zIndex: 1500 }}><span><Friend look={look} size={100} glad /></span></span>}
      {phase === 'seek' && hint && next && <Hand from={{ x: place[next.spot]!.x, y: place[next.spot]!.y - place[next.spot]!.S * .4 }} />}
    </div>
  )
}
export const hiding: Game<Hiding> = { id: 'hiding', make, task: (_, w) => w.hiding.off, end: w => w.hiding.done, back: ['#8edcff', '#8edcff'], Play }
