import { effect } from '@preact/signals'
import { useEffect, useLayoutEffect, useState } from 'preact/hooks'
import { me } from '../data/me'
import { settings } from '../data/library'
import { ios, upright } from '../lib/screen'
import { forChild, outlines, painted } from '../theme/theme'
import '../door/door.css'
import { Ask } from './Ask'
import { Hill } from './Hill'
import './kids.css'
import { Leave } from './Leave'
import { Me } from './Me'
import { Later } from '../shell/Later'
import { Roof } from '../shell/Roof'
import { Night } from './Night'
import { Opening } from './Opening'
import { Older } from './Older'
import { Land } from './Sky'
import { loadVoice, speaks, wake } from './sound'
import { ask, away, film, hill, lost, opening, skyNow, startKids, words } from './state'
import { findVoices } from './voice'
import { Watch } from './Watch'

/** Playing is fetched when it is needed, or when there is nothing else to do. */
const loadGames = () => import('../games/Games').then(m => m.Games)
const TOUCHES = ['pointerdown', 'keydown', 'input'], IDLE = 60_000, PLAYS = 3 * 60_000

/** The look belongs to the device, and a child has its own. What the device keeps stays as it is. */
const wear = () => effect(() => {
  void painted.value
  const root = document.documentElement, sky = skyNow()
  Object.assign(root.dataset, { skin: 'expressive', theme: 'light', accent: 'blue' })
  // What an iPad paints behind the clock when there is nothing else (lib/roof.ts).
  root.style.background = ios && film.value && !upright.value ? '#000' : sky
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', sky)
  outlines.value = null
})

/** The games could not be fetched. */
const NoGames = ({ onBack }: { onBack: () => void }) => { const w = words.value; return <div class="own-page"><p class="so" role="alert">{w.down}</p><button type="button" class="big" onClick={onBack}>{w.return}</button></div> }

/** All of UnTube, for a child: choosing on the hill, watching, and the night. */
export function Kids() {
  const who = me.value!, there = hill.value, plays = film.value, [at, setAt] = useState<'' | 'me' | 'ask' | 'leave' | 'games'>(''), [own, setOwn] = useState(''), w = words.value
  useLayoutEffect(wear, [])
  useLayoutEffect(() => { forChild.value = true; return () => { forChild.value = false } }, [])
  useEffect(() => {
    document.title = 'UnTube'
    settings.value = { ...settings.peek(), sponsorblock_enabled: true } // for a child always
    const stops = [startKids(), findVoices()]
    return () => stops.forEach(stop => stop())
  }, [])
  // Nobody stays before the door for grown-ups.
  useEffect(() => {
    if (!at) return undefined
    let t: ReturnType<typeof setTimeout>
    const again = () => { clearTimeout(t); t = setTimeout(() => setAt(''), at === 'games' ? PLAYS : IDLE) }
    again(); for (const e of TOUCHES) addEventListener(e, again)
    return () => { clearTimeout(t); for (const e of TOUCHES) removeEventListener(e, again) }
  }, [at])

  const part = there?.time.part ?? 'day', sky = skyNow(), games = !!there?.games, onGames = () => { wake(); setAt('games') }
  useEffect(() => { if (!games) return undefined; const t = setTimeout(() => { void loadGames().catch(() => {}); if (speaks.peek()) void loadVoice().catch(() => {}) }, 4000); return () => clearTimeout(t) }, [games])
  return (
    <main class="kids" lang={there?.language ?? 'en'} data-part={part} onContextMenu={e => { if (!(e.target as Element).closest('input')) e.preventDefault() }}>
      <Roof of={sky} />
      {!there ? <><Land /><i hidden data-wait={!lost.value || undefined} />{lost.value && <div class="nothing" role="alert"><p>{w.down}</p><button type="button" class="big" onClick={() => { void ask() }}>{w.again}</button></div>}</>
        : plays ? <Watch key={plays.id} film={plays} who={who} />
        : away.value ? <Land />
        : at === 'leave' ? <Leave onBack={() => setAt(part === 'night' ? '' : 'me')} />
        : at === 'games' && games ? <Later from={loadGames} or={NoGames} onBack={() => setAt('')} />
        : part === 'night' ? <Night who={who} onLeave={() => setAt('leave')} onGames={onGames} />
        : at === 'me' ? <Me who={who} onBack={() => setAt('')} onLeave={() => setAt('leave')} />
        : at === 'ask' ? <Ask who={who} own={own} onBack={() => setAt('')} />
        : there.look === 'older' ? <Older who={who} onMe={() => setAt('me')} onAsk={(what = '') => { setOwn(what); setAt('ask') }} onGames={onGames} />
        : <Hill who={who} onMe={() => setAt('me')} onAsk={() => setAt('ask')} onGames={onGames} />}
      {opening.value && !plays && !away.value && !at && part !== 'night' && <Opening older={there?.look === 'older'} sky={sky} />}
    </main>
  )
}
