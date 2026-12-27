import { useEffect, useRef } from 'preact/hooks'
import { Icon, type IconSource } from '../ui/Icon'
import { Menu } from '../ui/Menu'
import { decimal } from '../lib/format'
import { ICONS } from './icons'
import type { Playback } from './playback'
import { AS_IT_CAME, HOLD, isMoved, TAP, type Fit } from './shift'
import { msg } from '../lib/words'

const HELD = 400, BEAT = 120

/** A tap moves a little, holding goes on in larger steps. */
function Nudge({ label, icon, keys, way, p }: { label: string; icon: IconSource; keys: string; way: 1 | -1; p: Playback }) {
  const t = useRef<ReturnType<typeof setTimeout>>(undefined), held = useRef(false), stop = () => clearTimeout(t.current)
  useEffect(() => stop, [])
  const beat = () => { held.current = true; p.nudge(way * HOLD); t.current = setTimeout(beat, BEAT) }
  return (
    <button type="button" class="pb" aria-label={label} title={`${label} (${keys})`} onContextMenu={e => e.preventDefault()}
      onPointerDown={() => { stop(); held.current = false; t.current = setTimeout(beat, HELD) }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onClick={() => { if (!held.current) p.nudge(way * TAP); held.current = false }}><Icon name={icon} /></button>
  )
}

const far = ({ by, speed }: Fit) => by > 0 ? msg`${decimal(by)} s later` : by < 0 ? msg`${decimal(-by)} s earlier` : speed ? '0 s' : msg`As they came`

/** Moves the subtitles while the film plays on. What one does here is kept for this film. */
export function Timing({ p }: { p: Playback }) {
  const fit = p.track.value?.fit
  if (!p.timing.value || !fit) return null
  const speeds: [Fit['speed'], string][] = [['', msg`Normal`], ['slower', msg`4% slower`], ['faster', msg`4% faster`]], name = speeds.find(([s]) => s === fit.speed)![1]
  const close = () => { p.timing.value = false }
  return (
    <div class="pc timing" role="group" aria-label={msg`Timing of the subtitles`} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}>
      <Nudge p={p} way={-1} label={msg`Earlier`} keys="[" icon="remove" />
      <output>{far(fit)}</output>
      <Nudge p={p} way={1} label={msg`Later`} keys="]" icon="add" />
      <Menu label={msg`Speed of the subtitles`} items={speeds.map(([speed, label]) => ({ label, checked: speed === fit.speed, onSelect: () => p.moveSubtitles({ ...fit, speed }) }))}
        trigger={t => <button {...t} type="button" class="pb" aria-label={msg`Speed of the subtitles: ${name.toLowerCase()}`} title={msg`Speed of the subtitles`} aria-pressed={fit.speed !== ''}><Icon name={ICONS.speed} /></button>} />
      <button type="button" class="pb" aria-label={msg`As they came`} title={msg`As they came`} disabled={!isMoved(fit)} onClick={() => p.moveSubtitles(AS_IT_CAME)}><Icon name="undo" /></button>
      <button type="button" class="pb" aria-label={msg`Done`} title={msg`Done`} onClick={close}><Icon name="check" /></button>
    </div>
  )
}
