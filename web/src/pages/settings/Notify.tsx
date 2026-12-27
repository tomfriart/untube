import { useContext, useEffect, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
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
import { msg, said } from '../../lib/words'

/** The server keeps these to itself until the key is known: they can hold a secret. */
const Hidden = ({ is }: { is: 'ntfy_url' | 'webhook_url' | 'ntfy_token' }) => <Setting is={is} text={msg`What is filled in here is hidden until you enter the API key.`}><Button icon={MORE.key} onClick={() => { needsKey.value = 'missing' }}>{msg`Enter the key`}</Button></Setting>
const Secret = ({ is, placeholder }: { is: 'ntfy_url' | 'webhook_url'; placeholder: string }) => settings.value.secrets_hidden ? <Hidden is={is} /> : <Text is={is} type="url" placeholder={placeholder} />

/** What opens a server with a lock. The server of UnTube keeps it to itself, and sends it nowhere else. */
function Token({ address }: { address: unknown }) {
  const got = useGet<{ /** Where messages go now. */ server: string; /** Where the token is for. */ at: string; set: boolean }>('/api/admin/ntfy'), [why, setWhy] = useState(''), t = got.data.value
  useEffect(() => { void got.reload() }, [address, got])
  const keep = async (token: string) => { setWhy(''); try { got.data.value = await api('/api/admin/ntfy', { method: 'PUT', json: { token } }) } catch (e) { setWhy((e as Error).message) } }
  if (!t) return null
  return (
    <Setting is="ntfy_token" wide warn={why || (t.set && t.server && t.at !== t.server ? msg`This token is for ${t.at}. UnTube does not send it to ${t.server}: fill in the one for that server.` : undefined)}>
      <TextField type="password" label={ITEMS.ntfy_token.title} placeholder={t.set ? msg`Saved. Type a new one to change it` : 'tk_'} value="" onChange={token => { if (token) void keep(token) }} />
      {t.set && <Button onClick={() => { void keep('') }}>{msg`Remove`}</Button>}
    </Setting>
  )
}

/** A page to sign in before UnTube tells a phone that all is well, while no answer came in. */
function useKeptOut(address: unknown) {
  const got = useGet<{ answers: 'fine' | 'kept out' | 'unknown' | 'no address' }>(rights().several ? '/api/admin/answers' : null)
  useEffect(() => { void got.reload() }, [address, got])
  return got.data.value?.answers === 'kept out' ? msg`A page to sign in stands before UnTube at this address and keeps the answers out. Messages have no buttons until it lets everything under ${'/api/answer/'} through. In Pangolin that is the path ${'/api/answer/*'}.` : undefined
}

export function Notify() {
  const { several } = rights(), { values, save } = useContext(Book), s = values.value, own = settings.value, here = location.origin, keptOut = useKeptOut(s.app_url), { act, busy } = useAct(), [result, setResult] = useState<Record<string, string> | null>(null)
  const test = () => act('test', msg`Not sent`, async () => { setResult(null); setResult(await api<Record<string, string>>('/api/notifications/test', { method: 'POST' })) })
  return (
    <Section name="notifications">
      {/* One's own phone is under You then. */}
      {several ? <Text is="ntfy_server" type="url" placeholder="https://ntfy.sh" /> : <Secret is="ntfy_url" placeholder="https://ntfy.sh/your-topic" />}
      {own.secrets_hidden ? <Hidden is="ntfy_token" /> : <Token address={several ? s.ntfy_server : s.ntfy_url} />}
      <Secret is="webhook_url" placeholder="https://" />
      <Setting is="app_url" wide warn={keptOut}>
        <TextField type="url" label={ITEMS.app_url.title} placeholder={here} value={String(s.app_url ?? '')} onChange={v => { void save({ app_url: v }) }} />
        {s.app_url !== here && <Button icon="link" onClick={() => { void save({ app_url: here }) }}>{msg`Use this one`}</Button>}
      </Setting>
      <Toggle is="notify_failures" />
      <Toggle is="notify_disk" />
      <Toggle is="notify_channel_errors" />
      <Setting is="notify_test" {...(result && { text: <span role="status">{Object.entries(result).map(([to, r]) => <span key={to} class={r === 'ok' ? 'said' : 'said bad'}>{`${to === 'ntfy' ? 'ntfy' : msg`Webhook`}: ${r === 'ok' ? msg`sent` : said(r)}`}</span>)}</span> })}>
        <Button icon={MORE.open_in_new} busy={busy('test')} disabled={!several && !own.ntfy_url && !s.webhook_url} onClick={() => { void test() }}>{msg`Send a test`}</Button>
      </Setting>
    </Section>
  )
}
