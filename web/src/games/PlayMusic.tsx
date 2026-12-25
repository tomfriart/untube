import { useEffect, useState } from 'preact/hooks'
import { Figure } from '../kids/Figure'
import { COLOURS, SHAPES } from '../kids/looks'
import { Pic } from '../kids/Pic'
import type { Game, Playing } from './game'
import { grid } from './lay'
import { make, toneOf, type Music } from './music'
import { at, Hand, useLater } from './parts'

let audio: AudioContext | undefined
/** A browser only makes a sound after a tap. */
export function wake() {
  try { const A = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; audio ??= A && new A(); if (audio && audio.state !== 'running') void audio.resume() } catch { /* then without sound: one sees who sings */ }
}
function sound(tone: number, long: number) {
  if (audio?.state !== 'running') return
  const t = audio.currentTime, all = audio.createGain()
  all.gain.setValueAtTime(.0001, t); all.gain.linearRampToValueAtTime(.3, t + .025); all.gain.exponentialRampToValueAtTime(.12, t + long * .5); all.gain.exponentialRampToValueAtTime(.0001, t + long)
  all.connect(audio.destination)
  // The voice, and an octave above it a little.
  for (const [f, loud, type] of [[1, 1, 'triangle'], [2, .18, 'sine']] as const) { const o = audio.createOscillator(), g = audio.createGain(); o.type = type; o.frequency.value = tone * f; g.gain.value = loud; o.connect(g); g.connect(all); o.start(t); o.stop(t + long + .02) }
}

const EDGE = 14
function Play({ round: { voices, song, shows, pace }, box, w, hint, onGood, onMiss, onDone }: Playing<Music>) {
  const [sings, setSings] = useState(-1), [got, setGot] = useState(0), [plays, setPlays] = useState(false), [no, setNo] = useState(-1), later = useLater(), top = Math.min(72, box.h * .16), hold = Math.min(84, box.h * .2, box.w * .18)
  const wide = box.w > box.h, room = { x: EDGE + (wide ? hold + EDGE : 0), y: top + EDGE, w: box.w - 2 * EDGE - (wide ? 2 * (hold + EDGE) : 0), h: box.h - top - 2 * EDGE - (wide ? 0 : hold + EDGE) }, lay = grid(voices, room, .8), ch = Math.min(lay.size * .96, 420), cw = Math.min(ch * .8, 210), dot = Math.min(top * .62, (box.w - 2 * EDGE) / (song.length * 1.35), 54)
  const sing = (v: number, long: number) => { sound(toneOf(v, voices), long / 1000); setSings(v); later.after(long * .72, () => setSings(-1)) }
  const play = () => { later.stop(); setPlays(true); setGot(0); setSings(-1); song.forEach((v, i) => later.after(500 + i * pace, () => sing(v, pace * .96))); later.after(500 + song.length * pace, () => setPlays(false)) }
  useEffect(play, [])
  const tap = (v: number) => {
    later.stop(); setPlays(false); setNo(-1); sing(v, 480)
    if (got === song.length) return
    if (song[got] !== v) { setNo(v); later.after(480, () => setNo(-1)); onMiss(); return }
    setGot(got + 1); onGood()
    if (got + 1 === song.length) onDone()
  }
  const button = wide ? { x: EDGE + hold / 2, y: box.h - EDGE - hold / 2 } : { x: box.w / 2, y: box.h - EDGE - hold / 2 }
  return (
    <>
      <svg class="g-stage" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M20 0h16L48 100H2zM64 0h16l18 100H52z" fill="#fff" opacity=".07" /><path d="M0 84h100v16H0z" fill="#2f1a66" /></svg>
      <div class="g-tune" aria-hidden="true" style={{ height: `${top}px`, '--dot': `${dot}px` }}>{song.map((v, i) => <i key={i} data-on={i < got || undefined} style={{ '--c': shows || i < got ? COLOURS[v]![0] : '#c9b8f5' }} />)}</div>
      {Array.from({ length: voices }, (_, v) => { const p = lay.at(v), size = Math.min(cw * .94, ch * .62); return (
        <button type="button" key={v} class={`g-singer ${no === v ? 'g-no' : ''}`} data-sings={sings === v || undefined} aria-label={`${w.singer(v + 1)}, ${w.colours[v]!.toLowerCase()}`} style={{ ...at(p, cw, ch), '--c': COLOURS[v]![0], '--figure': `${size}px`, '--up': `${v / voices * ch * .1}px` }} onClick={() => tap(v)}>
          <span><Figure look={{ shape: SHAPES[v]!, colour: COLOURS[v]![0], ink: COLOURS[v]![1] }} glad={sings === v} /></span><i />
          <svg class="g-note" viewBox="0 0 40 40" aria-hidden="true"><path d="M14 30V9l18-4v20" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" /><circle cx="10" cy="31" r="5" fill="#fff" /><circle cx="28" cy="26" r="5" fill="#fff" /></svg>
        </button>
      ) })}
      <button type="button" class="g-play" aria-label={w.sing} onClick={play} style={at(button, hold)}><Pic name="play" size={hold * .6} /></button>
      {hint && !plays && got < song.length && <Hand from={lay.at(song[got]!)} />}
    </>
  )
}
export const music: Game<Music> = { id: 'music', make, task: (_, w) => w.music, end: w => w.concert, back: ['#4b2d96', '#5a3aa8'], Play }
