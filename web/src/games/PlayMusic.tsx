/** Music: listen, sing it back, and then conduct a concert: every tap is the next note. */
import { useEffect, useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { COLOURS, SHAPES } from '../kids/looks'
import { Pic } from '../kids/Pic'
import { place } from '../kids/sound'
import type { Game, Playing } from './game'
import { grid } from './lay'
import { make, toneOf, TONES, type Music } from './music'
import { at, Hand, useLater } from './parts'
import { useClicks, useKept, useNow } from './scene'

/** Which tones sound together, how loud, and of what kind. */
const KINDS = { voice: [[1, 1, 'triangle'], [2, .18, 'sine']], bells: [[1, .7, 'sine'], [3, .35, 'sine'], [5.400, .12, 'sine']], horn: [[1, .3, 'sawtooth'], [2, .12, 'square']] } as const
type Kind = keyof typeof KINDS
const PICS: Record<Kind, preact.JSX.Element> = { voice: <path d="M50 8a18 18 0 0 1 18 18v22a18 18 0 0 1-36 0V26A18 18 0 0 1 50 8zM22 48a28 28 0 0 0 56 0M50 76v16M34 92h32" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" />, bells: <path d="M50 10c22 0 26 20 26 36 0 14 6 20 12 26H12c6-6 12-12 12-26 0-16 4-36 26-36zM42 84a9 9 0 0 0 16 0z" />, horn: <path d="M8 42h38L90 16v68L46 58H8zM22 60v22h16V60z" /> }
function sound(tone: number, long: number, kind: Kind) {
  const audio = place()
  if (!audio) return
  const t = audio.currentTime, all = audio.createGain()
  all.gain.setValueAtTime(.0001, t); all.gain.linearRampToValueAtTime(.3, t + (kind === 'bells' ? .005 : .025)); all.gain.exponentialRampToValueAtTime(.12, t + long * .5); all.gain.exponentialRampToValueAtTime(.0001, t + long)
  all.connect(audio.destination)
  for (const [f, loud, type] of KINDS[kind]) { const o = audio.createOscillator(), g = audio.createGain(); o.type = type; o.frequency.value = tone * f; g.gain.value = loud; o.connect(g); g.connect(all); o.start(t); o.stop(t + long + .02) }
}

/** From the last note of the tune to the curtain, and from the last one of the concert to the end. */
const EDGE = 14, OPENS = 900, BOWS = 1700
function Play({ round: { voices, song, shows, pace, concert }, box, w, hint, idle, onGood, onMiss, onDone, onSay, onEarn }: Playing<Music>) {
  const t = w.stage, clicks = useClicks(), [open, openNow, setOpen] = useNow(false), [beat, beats, setBeat] = useNow(0), [kind, kindNow, setKind] = useNow<Kind>('voice'), [bits, bitsNow, setBits] = useNow<{ x: number; y: number; k: number }[]>([])
  const [sings, setSings] = useState(-1), [got, setGot] = useKept(0, 'got'), [plays, setPlays] = useState(false), [no, setNo] = useState(-1), later = useLater(), top = Math.min(72, box.h * .16), hold = Math.min(84, box.h * .2, box.w * .18)
  const wide = box.w > box.h, room = { x: EDGE + (wide ? hold + EDGE : 0), y: top + EDGE, w: box.w - 2 * EDGE - (wide ? 2 * (hold + EDGE) : 0), h: box.h - top - 2 * EDGE - (wide ? 0 : hold + EDGE) }, lay = grid(voices, room, .8), ch = Math.min(lay.size * .96, 420), cw = Math.min(ch * .8, 210), dot = Math.min(top * .62, (box.w - 2 * EDGE) / (song.length * 1.35), 54)
  const sing = (v: number, long: number, tone = toneOf(v, voices)) => { sound(tone, long / 1000, kindNow.current); setSings(v); later.after(long * .72, () => setSings(-1), true) }
  const hear = () => { later.stop(); setPlays(true); setSings(-1); onSay(t.listen); song.forEach((v, i) => later.after(500 + i * pace, () => sing(v, pace * .96), true)); later.after(500 + song.length * pace, () => { setPlays(false); onSay(t.you) }, true) }, play = () => { setGot(0); hear() }
  useEffect(hear, [])
  const tap = (v: number) => {
    if (openNow.current || got === song.length) return
    later.stop(); onSay(t.you); setPlays(false); setNo(-1); sing(v, 480)
    if (song[got] !== v) { setNo(v); later.after(480, () => setNo(-1), true); onMiss(); return }
    setGot(got + 1); onGood()
    if (got + 1 === song.length) { onEarn(); later.after(OPENS, () => { setOpen(true); onSay(t.yours) }) }
  }
  const conduct = (p: { x: number; y: number }) => {
    const k = beats.current, v = concert[k]
    if (!openNow.current || v === undefined) return
    sing(v, 520, TONES[v]!); setBeat(k + 1); onGood(); setBits([...bitsNow.current.slice(-7), { ...p, k }])
    if (k + 1 === concert.length) { onSay(t.bravo); later.after(BOWS, () => onDone()) }
  }
  const other = (e: Event) => !!(e.target as HTMLElement).closest('.act-kinds')
  const button = wide ? { x: EDGE + hold / 2, y: box.h - EDGE - hold / 2 } : { x: box.w / 2, y: box.h - EDGE - hold / 2 }
  return (
    <div class="act-all act-stage" data-concert={open ? '' : undefined} onPointerDown={e => { if (!open || e.button || other(e)) return; const r = e.currentTarget.getBoundingClientRect(); clicks.mark(e.currentTarget); conduct({ x: e.clientX - r.left, y: e.clientY - r.top }) }} onClick={e => { if (open && !other(e) && clicks.free(e.currentTarget)) conduct({ x: box.w / 2, y: box.h * .4 }) }}>
      <svg class="g-stage" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="act-beam" d="M20 0h16L48 100H2zM64 0h16l18 100H52z" fill="#fff" /><path d="M0 84h100v16H0z" fill="#2f1a66" /></svg>
      <i class="act-velvet" /><i class="act-velvet right" />
      {open ? <div class="act-along" style={{ height: `${top}px` }}><i style={{ '--far': beat / concert.length }} /></div> : <div class="g-tune" aria-hidden="true" style={{ height: `${top}px`, '--dot': `${dot}px` }}>{song.map((v, i) => <i key={i} data-on={i < got || undefined} style={{ '--c': shows || i < got ? COLOURS[v]![0] : '#c9b8f5' }} />)}</div>}
      {Array.from({ length: voices }, (_, v) => { const p = lay.at(v), size = Math.min(cw * .94, ch * .62); return (
        <button type="button" key={v} class={`g-singer ${no === v ? 'g-no' : ''} ${open ? 'act-sings' : ''}`} data-sings={sings === v || undefined} aria-label={`${w.singer(v + 1)}, ${w.colours[v]!.toLowerCase()}`} style={{ ...at(p, cw, ch), '--c': COLOURS[v]![0], '--figure': `${size}px`, '--up': `${v / voices * ch * .1}px`, animationDelay: `${v * -.3}s` }} onClick={() => tap(v)}>
          <span><Figure look={{ shape: SHAPES[v]!, colour: COLOURS[v]![0], ink: COLOURS[v]![1] }} glad={sings === v || beat === concert.length} /></span><i />
          <svg class="g-note" viewBox="0 0 40 40" aria-hidden="true"><path d="M14 30V9l18-4v20" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" /><circle cx="10" cy="31" r="5" fill="#fff" /><circle cx="28" cy="26" r="5" fill="#fff" /></svg>
        </button>
      ) })}
      {bits.map(b => <i key={b.k} class="act-bit" style={{ left: `${b.x}px`, top: `${b.y}px`, '--c': COLOURS[b.k % 8]![0] }} />)}
      {!open && <button type="button" class="g-play" aria-label={w.sing} onClick={play} style={at(button, hold)}><Pic name="play" size={hold * .6} /></button>}
      {open && beat < concert.length && <div class="act-kinds" data-low={wide ? undefined : ''} style={{ '--s': `${hold * .92}px` }}>{(Object.keys(KINDS) as Kind[]).map(k => <button type="button" key={k} aria-pressed={kind === k} aria-label={t[k]} onClick={() => setKind(k)}><svg viewBox="0 0 100 100" fill="currentColor" aria-hidden="true">{PICS[k]}</svg></button>)}</div>}
      {hint && !open && !plays && got < song.length && <Hand from={lay.at(song[got]!)} />}
      {idle && open && beat < concert.length && <Hand from={{ x: box.w / 2, y: box.h * .55 }} />}
    </div>
  )
}
export const music: Game<Music> = { id: 'music', make, task: (_, w) => w.music, end: w => w.concert, back: ['#4b2d96', '#5a3aa8'], Play }
