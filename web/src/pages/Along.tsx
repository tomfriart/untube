/** What somebody shares, for who was asked and uses UnTube too. */
import { useEffect, useState } from 'preact/hooks'
import { invites } from '../data/library'
import { api, type ApiError } from '../lib/api'
import { msg } from '../lib/words'
import { PageHead } from '../shell/PageHead'
import type { Page } from '../shell/pages'
import { href, up } from '../shell/router'
import { party } from '../together/now'
import { ended, host } from '../together/says'
import { Session } from '../together/session'
import { useShown, Watching } from '../together/Watching'
import { Button } from '../ui/Button'
import { Empty } from '../ui/Empty'
import { MORE } from '../ui/more'

export const Along: Page = ({ route }) => {
  const code = route.page === 'together' ? route.id : '', [s, setS] = useState<Session | null>(null), [no, setNo] = useState<ApiError | null>(null), [turn, setTurn] = useState(0), got = useShown(s), st = s?.state.value
  useEffect(() => {
    let mine: Session | undefined, here = true
    party.peek()?.leave()
    setS(null); setNo(null)
    api<{ seat: string }>(`/api/together/${encodeURIComponent(code)}/in`, { method: 'POST' }).then(({ seat }) => {
      const s = new Session({ code, seat, how: 'member', link: '' })
      if (!here) { s.leave(); return }
      mine = s
      setS(s)
      invites.value = invites.peek().filter(i => i.code !== code)
    }, e => { if (here) setNo(e as ApiError) })
    return () => { here = false; mine?.leave() }
  }, [code, turn])

  const why = no?.status === 404 ? 'over' : s?.end.value, head = <PageHead title={msg`Watching together`} />, again = <Button kind="fill" onClick={() => setTurn(turn + 1)}>{msg`Try again`}</Button>
  if (no && !why) return <>{head}<Empty icon={MORE.group} title={msg`You can not watch along now`} text={no.message}>{again}</Empty></>
  if (why === 'over' || why === 'out' || why === 'full') {
    const { title, text } = ended(why, st ? host(st)?.name : undefined), film = st?.video.kind === 'film'
    return <>{head}<Empty icon={MORE.group} title={title} text={text}>
      {why === 'full' ? again : <Button kind="fill" href="#feed">{msg`Go to the feed`}</Button>}
      {got?.mine && why === 'over' && <Button href={href(film ? { page: 'films', id: got.video.id } : { page: 'watch', id: got.video.id })}>{msg`Watch the rest alone`}</Button>}
    </Empty></>
  }
  return s && st ? <Watching key={s.at.seat} s={s} got={got} leave={() => { s.leave(); up() }} /> : <>{head}<p class="wait mut" role="status">{msg`Loading`}</p></>
}
