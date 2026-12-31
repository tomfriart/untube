/** On top of the feed of whoever was asked, for as long as it lasts. */
import { invites } from '../data/library'
import type { Invite } from '../data/types'
import { api } from '../lib/api'
import { since } from '../lib/format'
import { CARD, sized } from '../lib/images'
import { msg } from '../lib/words'
import { go } from '../shell/router'
import { Button } from '../ui/Button'
import { Face } from '../ui/Face'
import { Length } from '../video/Card'
import './together.css'

export const Invites = () => <>{invites.value.map(i => <One key={i.code} i={i} />)}</>

function One({ i: { code, from, video, since: seconds } }: { i: Invite }) {
  const no = () => { invites.value = invites.value.filter(i => i.code !== code); void api(`/api/together/${encodeURIComponent(code)}`, { method: 'DELETE', quiet: true }).catch(() => { /* it was over already */ }) }
  return (
    <section class="tog-ask" aria-label={msg`${from.name} asks you to watch along`}>
      <span class="th"><img src={sized(`/api/together/${encodeURIComponent(code)}/picture`, CARD)} alt="" onError={e => { e.currentTarget.style.visibility = 'hidden' }} /><Length s={video.duration} /></span>
      <div class="tog-text"><h2>{msg`${from.name} asks you to watch along`}</h2><p>{video.title}</p><p class="mut with"><Face who={from} size={24} /><span>{msg`Started ${since(new Date(Date.now() - seconds * 1000).toISOString())}`}</span></p></div>
      <div class="tog-acts"><Button kind="fill" icon="play_arrow" onClick={() => go({ page: 'together', id: code })}>{msg`Watch along`}</Button><Button kind="text" onClick={no}>{msg`Not now`}</Button></div>
    </section>
  )
}
