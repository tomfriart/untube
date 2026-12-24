import { useGet } from '../../data/get'
import { channelById } from '../../data/library'
import { me } from '../../data/me'
import { api } from '../../lib/api'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { Loaded, Some } from '../../ui/Loaded'
import { Section } from './Row'

interface Skip { video_id: string; reason: string; channel_id: string; refused: boolean }

/** Videos UnTube decided not to download, and will not look at again. Once people sign in, what YouTube
    gives nobody (`refused`) stands apart from what was skipped for oneself. */
export function Skipped({ refused = false }: { refused?: boolean }) {
  const several = !!me.value, got = useGet<Skip[]>('/api/skipped/details'), { act, busy } = useAct(got.reload), all = (got.data.value ?? []).filter(s => !several || s.refused === refused)
  const send = (path: string) => api(path, { method: 'POST', ...(several && { json: { of: refused ? 'nobody' : 'me' } }) })
  const everything = async () => {
    if (await confirm(refused ? { title: 'Try all of these again?', text: 'The next check asks YouTube for them once more.', action: 'Try all again' } : { title: 'Allow all skipped videos?', text: 'The next check may download them after all.', action: 'Allow all' })) void act('all', 'Not changed', () => send('/api/skipped/clear'), refused ? 'They are tried again with the next check' : 'All skipped videos are allowed again')
  }
  const long = () => { void act('long', 'Not changed', () => send('/api/skipped/unskip-duration'), 'Videos that were too long are looked at again with the next check') }
  return (
    <Section name={refused ? 'refused' : 'skipped'} {...(all.length > 0 && { note: all.length.toLocaleString('en') })} acts={all.length > 0 && <>{!refused && <Button busy={busy('long')} onClick={long}>Allow the long ones</Button>}<Button busy={busy('all')} onClick={() => { void everything() }}>{refused ? 'Try all again' : 'Allow all'}</Button></>}>
      <Loaded got={got} what="The list">{() => !all.length ? <div class="opt"><p class="opt-text mut">{refused ? 'Nothing. Videos for members only, or that were taken down, come here.' : 'No videos were skipped.'}</p></div> : (
        <Some all={all} first={10}>{s => (
          <div class="opt" key={s.video_id}>
            <div class="opt-text"><strong>{s.reason ? s.reason[0]!.toUpperCase() + s.reason.slice(1) : 'No reason known'}</strong><p class="mut">{[channelById.value.get(s.channel_id)?.name, s.video_id].filter(Boolean).join(', ')}</p></div>
            <Button busy={busy(s.video_id)} aria-label={`Allow ${s.video_id}`} onClick={() => { void act(s.video_id, 'Not changed', () => api(`/api/skipped/${encodeURIComponent(s.video_id)}`, { method: 'DELETE' }), 'Allowed again') }}>Allow</Button>
          </div>)}</Some>)}</Loaded>
    </Section>
  )
}
