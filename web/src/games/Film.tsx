/** The short film after a level: it comes, three things are told about it, each with its own picture, and then a last one. Nothing in it is for the child to do. */
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Pic } from '../kids/Pic'
import { hush } from '../kids/sound'
import { lately, longAgo, saw } from './lately'
import type { Box } from './lay'
import { useNaming } from './naming'
import { useLater } from './parts'
import type { Words } from './words'
import './film.css'

/** So long something is seen at least, and at most when the voice does not come to its end. */
const READ = 3400, LONG = 9000
/** One thing is left out each time: the one that was left out the longest ago, the last one first. */
export function toldOf<F extends string>(of: string, all: readonly F[], left: readonly string[]): { told: F[]; left: F } {
  const out = longAgo([...all].reverse().map(f => `${of}.${f}`), left, 1)[0]!.slice(of.length + 1) as F
  return { told: all.filter(f => f !== out), left: out }
}

/** Room that is kept free beside or below the picture, for the button to go on. */
const KEEP = 88, EDGE = 12
/** Where something of these proportions stands in the place of the game: as large as it can be, in the middle, and never behind the button. */
export function place({ w, h }: Box, wide: number, high: number) {
  const side = w > h, u = Math.min((w - 2 * (side ? KEEP : EDGE)) / wide, (h - 2 * (side ? EDGE : KEEP)) / high)
  return { x: (w - wide * u) / 2, y: (h - high * u) / 2, w: wide * u, h: high * u }
}
export const boxed = (r: { x: number; y: number; w: number; h: number }) => ({ left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` })

export interface Shown<F extends string> { of: string; /** The child, and the game: what it was told last. */ who: number; what: string; facts: readonly F[]
  /** What stands at the top, and is read aloud unless `mute`; it is seen for so long at least. */
  first: { text: string; ms: number; mute?: boolean }; line: (fact: F) => string; last: { text: string; ms: number; mute?: boolean; begins?: () => void }
  shot: (shot: F | 'comes' | 'calls') => ComponentChildren; w: Words; onSay: (text: string) => void; onDone: () => void }
export function Film<F extends string>({ of, who, what, facts, first, line, last, shot, w, onSay, onDone }: Shown<F>) {
  const [told] = useState(() => { const { told, left } = toldOf(of, facts, lately(who, `${what}.left`)); saw(who, `${what}.left`, [`${of}.${left}`]); return told }), [at, setAt] = useState(-1), naming = useNaming(), later = useLater(), over = useRef(false), now = told[at] ?? (at < 0 ? 'comes' : 'calls')
  const end = () => { if (over.current) return; over.current = true; onDone() }
  const says = (text: string, ms: number, mute: boolean | undefined, then: () => void) => { onSay(text); if (mute) later.after(ms, then); else { naming.name(text); naming.then(ms, then, LONG) } }
  const show = (n: number) => {
    if (over.current) return
    setAt(n); const next = told[n]
    if (next) { says(line(next), READ, false, () => show(n + 1)); return }
    last.begins?.(); says(last.text, last.ms, last.mute, end)
  }
  useEffect(() => { says(first.text, first.ms, first.mute, () => show(0)) }, [])
  return (
    <div class="g-film" data-of={of} data-shot={now} data-asleep="">
      <div class="film-shot" key={at}>{shot(now)}</div>
      <button type="button" class="g-round film-on" aria-label={w.on} onClick={() => { hush(); end() }}><Pic name="play" size={30} /></button>
    </div>
  )
}
