import { useSignalEffect } from '@preact/signals'
import { useEffect, useState } from 'preact/hooks'
import { adding } from '../../add/AddButton'
import { checking, checkNow } from '../../data/actions'
import { useGet } from '../../data/get'
import { downloads } from '../../data/library'
import { firstTab, mayCheck, me, rights } from '../../data/me'
import { useVideos } from '../../data/list'
import { phone } from '../../lib/screen'
import type { Page } from '../../shell/pages'
import { PageHead } from '../../shell/PageHead'
import { href, recall } from '../../shell/router'
import { Button, IconButton } from '../../ui/Button'
import { Card } from '../../video/Card'
import { Continue } from '../../video/Continue'
import { Grid, Waiting } from '../../video/Grid'
import { ComingTo } from '../child/Coming'
import { jump } from '../settings/find'
import { Queue } from '../settings/Queue'
import { Activity } from './Activity'
import { Attention } from './Attention'
import { Figures, type Status } from './Figures'
import { Now } from './Now'
import { WatchTime } from './WatchTime'
import './dashboard.css'
import { msg, NUMBERS } from '../../lib/words'

/** On a phone each one takes a third of the screen. */
const SHOWN = 8, SHOWN_ON_PHONES = 4

function Unopened() {
  const { videos, total, state } = useVideos({ filter: 'Unseen', ghosts: false }), some = videos.value.slice(0, phone.value ? SHOWN_ON_PHONES : SHOWN)
  if (state.value === 'failed') return null
  return (
    <section aria-label={msg`Not opened yet`}>
      <div class="dash-head"><h2>{msg`Not opened yet`}</h2>{total.value > 0 && <span class="mut">{total.value.toLocaleString(NUMBERS)}</span>}<Button kind="text" href={href({ page: 'feed' })}>{msg`Open the feed`}</Button></div>
      {state.value === 'loading' && !some.length ? <Waiting n={4} /> : some.length ? <Grid label={msg`Not opened yet`}>{some.map(v => <Card key={v.id} v={v} />)}</Grid> : <p class="mut">{msg`You have seen everything. New downloads show up here.`}</p>}
    </section>
  )
}

export const Dashboard: Page = ({ route }) => {
  const at = route.page === 'dashboard' ? route.at : undefined
  const status = useGet<Status>('/api/status', { every: 15_000 }), s = status.data.value, [again, setAgain] = useState(0)
  // A download that starts or ends changes the figures at once.
  useSignalEffect(() => { downloads.value.map(d => d.id).join(); void status.reload() })
  useEffect(() => at && recall('jumped') !== at ? jump(at) : undefined, [route])
  return (
    <div class="dash">
      <PageHead title={msg`Dashboard`}>
        <IconButton icon="refresh" label={msg`Refresh`} onClick={() => { void status.reload(); setAgain(again + 1) }} />
        {mayCheck() && <Button kind="fill" icon="search" busy={checking.value} onClick={() => { void checkNow() }}>{checking.value ? msg`Checking` : msg`Check now`}</Button>}
      </PageHead>
      <nav class="scroll" aria-label={msg`Shortcuts`}><div class="ways">
        <Button icon="add" onClick={() => { adding.value = 'channel' }}>{msg`Add channel`}</Button><Button icon="link" onClick={() => { adding.value = 'video' }}>{msg`Download a video`}</Button>
        <Button icon="schedule" href={href({ page: 'later' })}>{msg`Watch Later`}</Button><Button icon="settings" href={href({ page: 'settings', tab: firstTab() })}>{msg`Settings`}</Button>
      </div></nav>
      <Now />
      {s && <Attention s={s} />}
      {s ? <Figures s={s} /> : status.state.value === 'failed' ? <div class="opts"><div class="opt"><p class="opt-text">{msg`The figures could not be loaded`}</p><Button onClick={() => { void status.reload() }}>{msg`Try again`}</Button></div></div> : <div class="tiles wait" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map(i => <span key={i} class={`tile ${i < 2 ? 'big' : ''}`} />)}</div>}
      {rights().several && <Queue of="own" />}
      {me.value?.children?.map(c => <ComingTo key={c.id} who={c} />)}
      <Continue />
      <Unopened />
      <WatchTime />
      <Activity again={again} />
    </div>
  )
}
