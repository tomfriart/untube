import { useGet } from '../../data/get'
import { api } from '../../lib/api'
import { bytes, moment } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { confirm } from '../../ui/Confirm'
import { FileButton } from '../../ui/FileButton'
import { Section, Setting } from './Row'

export function Cookies() {
  const got = useGet<{ present: boolean; size: number; updated_at: string }>('/api/settings/cookies'), { act, busy } = useAct(got.reload), c = got.data.value
  const upload = (file: File) => { const form = new FormData(); form.append('file', file); void act('file', 'Not saved', () => api<{ size: number }>('/api/settings/cookies', { method: 'POST', form }), 'cookies.txt saved') }
  const remove = async () => { if (await confirm({ title: 'Remove cookies.txt?', text: 'UnTube then downloads without your YouTube account.', action: 'Remove', danger: true })) void act('file', 'Not removed', () => api('/api/settings/cookies', { method: 'DELETE' }), 'cookies.txt removed') }
  return (
    <Section name="cookies">
      <Setting is="cookies_file" text={<>{c?.present ? `In use since ${moment(c.updated_at)}, ${bytes(c.size)}.` : 'Only needed for videos with an age limit or for members.'} Export it from your browser in the Netscape format. It stays in UnTube's data folder and is never shown again.</>}>
        <div class="opt-acts">{c?.present && <Button busy={busy('file')} onClick={() => { void remove() }}>Remove</Button>}<FileButton accept=".txt" busy={busy('file')} onFile={upload}>Upload cookies.txt</FileButton></div>
      </Setting>
    </Section>
  )
}
