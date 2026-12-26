import { useContext, useState } from 'preact/hooks'
import { settings } from '../../data/library'
import { rights } from '../../data/me'
import { api, needsKey } from '../../lib/api'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { MORE } from '../../ui/more'
import { TextField } from '../../ui/TextField'
import { ITEMS } from './catalog'
import { Book, Text, Toggle } from './fields'
import { Section, Setting } from './Row'
import { msg } from '../../lib/words'

/** The server keeps these to itself until the key is known: they can hold a secret. */
function Secret({ is, placeholder }: { is: 'ntfy_url' | 'webhook_url'; placeholder: string }) {
  if (!settings.value.secrets_hidden) return <Text is={is} type="url" placeholder={placeholder} />
  return <Setting is={is} text={msg`What is filled in here is hidden until you enter the API key.`}><Button icon={MORE.key} onClick={() => { needsKey.value = 'missing' }}>{msg`Enter the key`}</Button></Setting>
}

export function Notify() {
  const { several } = rights(), { values, save } = useContext(Book), s = values.value, own = settings.value, here = location.origin, { act, busy } = useAct(), [result, setResult] = useState<Record<string, string> | null>(null)
  const test = () => act('test', msg`Not sent`, async () => { setResult(null); setResult(await api<Record<string, string>>('/api/notifications/test', { method: 'POST' })) })
  return (
    <Section name="notifications">
      {/* One's own phone is under You then. */}
      {several ? <Text is="ntfy_server" type="url" placeholder="https://ntfy.sh" /> : <Secret is="ntfy_url" placeholder="https://ntfy.sh/your-topic" />}
      <Secret is="webhook_url" placeholder="https://" />
      <Setting is="app_url" wide>
        <TextField type="url" label={ITEMS.app_url.title} placeholder={here} value={String(s.app_url ?? '')} onChange={v => { void save({ app_url: v }) }} />
        {s.app_url !== here && <Button icon="link" onClick={() => { void save({ app_url: here }) }}>{msg`Use this one`}</Button>}
      </Setting>
      <Toggle is="notify_failures" />
      <Toggle is="notify_disk" />
      <Toggle is="notify_channel_errors" />
      <Setting is="notify_test" {...(result && { text: <span role="status">{Object.entries(result).map(([to, r]) => <span key={to} class={r === 'ok' ? 'said' : 'said bad'}>{`${to === 'ntfy' ? 'ntfy' : msg`Webhook`}: ${r === 'ok' ? 'sent' : r}`}</span>)}</span> })}>
        <Button icon={MORE.open_in_new} busy={busy('test')} disabled={!several && !own.ntfy_url && !s.webhook_url} onClick={() => { void test() }}>{msg`Send a test`}</Button>
      </Setting>
    </Section>
  )
}
