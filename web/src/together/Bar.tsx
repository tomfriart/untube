/** The others wait while whoever shares is on another page. Above the short messages, until there is a player again. */
import { useEffect, useState } from 'preact/hooks'
import { msg } from '../lib/words'
import { go, parse } from '../shell/router'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { MORE } from '../ui/more'
import { party } from './now'
import './together.css'

/** From one video to the next there is no player for a moment, in ms. */
const LATE = 1500

export function Bar() {
  const s = party.value, away = !!s && !s.tied, [late, setLate] = useState(false)
  useEffect(() => { const t = away && setTimeout(() => setLate(true), LATE); return () => { if (t) clearTimeout(t); setLate(false) } }, [away])
  if (!s || !late) return null
  return (
    <div class="tog-bar"><Icon name={MORE.group} />
      <p role="status"><strong>{msg`Watching together goes on`}</strong><span class="mut">{msg`Open another video, and the others come along.`}</span></p>
      <div class="tog-acts">{s.place && <Button kind="tonal" onClick={() => go(parse(s.place))}>{msg`Back to the video`}</Button>}<Button onClick={s.leave}>{msg`Stop`}</Button></div>
    </div>
  )
}
