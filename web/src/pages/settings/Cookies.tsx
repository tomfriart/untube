import { useGet } from '../../data/get'
import { api } from '../../lib/api'
import { bytes, moment } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { FileButton } from '../../ui/FileButton'
import { Section, Setting } from './Row'
import { msg } from '../../lib/words'

export function Cookies() {
  const got = useGet<{ present: boolean; size: number; updated_at: string }>('/api/settings/cookies'), { act, busy } = useAct(got.reload), c = got.data.value
  const upload = (file: File) => { const form = new FormData(); form.append('file', file); void act('file', msg`Not saved`, () => api<{ size: number }>('/api/settings/cookies', { method: 'POST', form }), msg`cookies.txt saved`) }
  const remove = async () => { if (await confirm({ title: msg`Remove cookies.txt?`, text: msg`UnTube then downloads without your YouTube account.`, action: msg`Remove`, danger: true })) void act('file', msg`Not removed`, () => api('/api/settings/cookies', { method: 'DELETE' }), msg`cookies.txt removed`) }
  return (
    <Section name="cookies">
      <Setting is="cookies_file" text={<>{c?.present ? msg`In use since ${moment(c.updated_at)}, ${bytes(c.size)}.` : msg`Only needed for videos with an age limit or for members.`}{' '}{msg`Export it from your browser in the Netscape format. It stays in UnTube's data folder and is never shown again.`}</>}>
        <div class="opt-acts">{c?.present && <Button busy={busy('file')} onClick={() => { void remove() }}>{msg`Remove`}</Button>}<FileButton accept=".txt" busy={busy('file')} onFile={upload}>{msg`Upload cookies.txt`}</FileButton></div>
      </Setting>
    </Section>
  )
}
