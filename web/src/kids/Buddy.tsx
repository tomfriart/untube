/** The child's own figure, large: a tap makes it do something else each time, and holding it or two quick taps tickle it. */
import { useEffect, useRef, useState } from 'preact/hooks'
import { Figure } from './Figure'
import type { Look } from './looks'
import { hears, wake } from './sound'
import './buddy.css'

const TRICKS = ['jumps', 'dances', 'laughs', 'spins', 'waves'] as const
type Trick = typeof TRICKS[number] | 'tickled'
/** How long each takes, as in buddy.css, and what one hears. */
const LASTS: Record<Trick, number> = { jumps: 1100, dances: 2100, laughs: 1300, spins: 1100, waves: 1500, tickled: 1300 }, SAYS = { jumps: 'woohoo', dances: 'wow', laughs: 'haha', spins: 'ooh', waves: 'yay', tickled: 'hehe' } as const
/** After so long it is held, and two taps within so long are one. */
const HELD = 450, TWICE = 320
const sounds = () => import('../games/sounds')

export function Buddy({ look, label }: { look: Look; label: string }) {
  const [now, setNow] = useState<{ trick: Trick; n: number } | null>(null), last = useRef<{ trick: Trick; at: number } | null>(null), over = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), held = useRef(false), n = useRef(0)
  // They are there by the time of the first tap.
  useEffect(() => { if (hears.peek()) void sounds().then(m => m.loadSounds()).catch(() => {}); return () => { clearTimeout(over.current); clearTimeout(hold.current) } }, [])
  const does = (trick: Trick) => {
    wake(); clearTimeout(over.current); last.current = { trick, at: Date.now() }; setNow({ trick, n: ++n.current }); over.current = setTimeout(() => setNow(null), LASTS[trick])
    if (hears.peek()) void sounds().then(m => m.sound(SAYS[trick])).catch(() => {})
  }
  const tap = () => {
    if (held.current) { held.current = false; return }
    const was = last.current, others = TRICKS.filter(t => t !== was?.trick)
    does(was && was.trick !== 'tickled' && Date.now() - was.at < TWICE ? 'tickled' : others[Math.floor(Math.random() * others.length)]!)
  }
  const off = () => clearTimeout(hold.current)
  return (
    <button type="button" class="big-me buddy" aria-label={label} data-trick={now?.trick} onClick={tap} onPointerDown={e => { if (e.button) return; held.current = false; off(); hold.current = setTimeout(() => { held.current = true; does('tickled') }, HELD) }} onPointerUp={off} onPointerLeave={off} onPointerCancel={off} onContextMenu={e => e.preventDefault()}>
      <i aria-hidden="true" /><span key={now?.n ?? 0} class="does">
        <Figure look={now?.trick === 'laughs' || now?.trick === 'tickled' ? { ...look, mouth: '' } : look} glad />
      </span>
    </button>
  )
}
