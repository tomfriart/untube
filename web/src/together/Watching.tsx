/** The player of who watches along, with what plays at the host. */
import type { ComponentChildren } from 'preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import type { VideoDetails } from '../data/types'
import { Playback } from '../player/playback'
import { Player } from '../player/Player'
import '../pages/watch/watch.css'
import type { Session } from './session'
import { shown, type OfFilm, type OfVideo } from './source'
import { Notice, Strip } from './Strip'
import { talk } from './talk'

const AGAIN = 2000
interface Got { video: VideoDetails; /** One has it too. */ mine: boolean }

/** What plays there, as the player needs it. While the next one is on its way it is the one before. */
export function useShown(s: Session | null, guest = false): Got | undefined {
  const id = s?.state.value?.video.id, [got, setGot] = useState<Got>()
  useEffect(() => {
    if (!s || !id) return undefined
    let here = true, timer: ReturnType<typeof setTimeout> | undefined
    const get = async () => {
      const { status, body } = await talk<OfFilm | OfVideo>(`${s.path}/video`)
      if (!here) return
      if (status === 200 && body?.id === id) setGot({ video: shown(body, s.path, guest, s.state.peek()?.at ?? 0), mine: body.mine && !guest })
      else timer = setTimeout(() => { void get() }, AGAIN)
    }
    void get()
    return () => { here = false; clearTimeout(timer) }
  }, [s, id])
  return got
}

export function Watching({ s, got, guest = false, leave, children }: { s: Session; got: Got | undefined; guest?: boolean; leave: () => void; /** Above the picture. */ children?: ComponentChildren }) {
  const p = useMemo(() => { const p = new Playback(!guest); p.led.value = true; return p }, []), st = s.state.value, rate = st?.rate ?? 1
  useEffect(() => { p.rate.value = rate }, [rate]) // for the screen that is locked
  if (!st) return null
  const { id, title } = st.video, of = got?.video.id === id && got.video.channel_name
  return (
    <div class="film-page tog-page">{children}
      <div class={`stage ${!s.host && !st.may && !s.blocked ? 'tog-shut' : ''}`} style={{ backgroundImage: `url("${s.path}/${encodeURIComponent(id)}/picture")` }}>
        {got && <Player p={p} video={got.video} leaving={got.video.id !== id} over={<Notice s={s} p={p} />} />}
      </div>
      <div><h1 tabIndex={-1}>{title}</h1>{of && <p class="mut">{of}</p>}</div>
      <Strip s={s} p={p} leave={leave} />
    </div>
  )
}
