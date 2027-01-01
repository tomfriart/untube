/** Messages on one's own phone, through ntfy: a topic nobody guesses, or an address an admin chose. */
import { useRef, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { saveSettings, settings } from '../../data/library'
import { rights } from '../../data/me'
import { api } from '../../lib/api'
import { copy } from '../../lib/copy'
import { moment } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { Loaded } from '../../ui/Loaded'
import { MORE } from '../../ui/more'
import { Switch } from '../../ui/Switch'
import { TextField } from '../../ui/TextField'
import { ITEMS } from './catalog'
import { title } from './fields'
import { Row, Section, Setting } from './Row'
import { msg, said } from '../../lib/words'

interface Phone { on: boolean; /** Through an address of their own. */ own: boolean; topic: string; server: string; address: string; /** The server has a lock. */ login: boolean; /** What did not arrive last. */ missed?: { at: string; why: string } | null }
const PUBLIC = 'https://ntfy.sh', PATH = '/api/me/messages'

function Topic({ phone, trying, onTry }: { phone: Phone; trying: boolean; onTry: () => void }) {
  const [copied, setCopied] = useState<{ topic: string; ok: boolean }>(), at = useRef<HTMLDivElement>(null), done = copied?.topic === phone.topic ? copied.ok : undefined
  return (
    <Row at="topic" wide title={msg`Your topic`} text={msg`Install the app ntfy and add this topic there${phone.server === PUBLIC ? '' : msg`, with the server ${phone.server}`}. Keep it to yourself: whoever knows it can read your messages.${phone.login && msg` This server asks for a login: add your own for it in the settings of the ntfy app.`}`}>
      <div class="topic" ref={at}>{phone.topic}</div>
      <div class="opt-acts">
        <Button icon={done ? 'check' : MORE.copy} onClick={() => { void copy(phone.topic, at.current!).then(ok => setCopied({ topic: phone.topic, ok })) }}>{done ? msg`Copied` : msg`Copy`}</Button>
        <a class="btn soft" href={phone.address} target="_blank" rel="noreferrer noopener"><Icon name={MORE.open_in_new} size={20} /><span>{msg`Open in ntfy`}</span></a>
        <Button busy={trying} onClick={onTry}>{msg`Try it`}</Button>
      </div>
      {done === false && <p class="bad" role="alert">{msg`This browser does not let UnTube copy. Select the topic above.`}</p>}
    </Row>
  )
}

export function Messages() {
  const got = useGet<Phone>(PATH), { act, busy } = useAct(got.reload), { admin } = rights()
  const turn = (on: boolean) => act('turn', msg`Not saved`, async () => { got.data.value = await api<Phone>(PATH, { method: 'PUT', json: { on } }) })
  const test = () => { void act('try', msg`Not sent`, () => api(PATH, { method: 'POST' }), msg`Sent. It should be on your phone now.`) }
  const what = admin ? ITEMS.my_phone.text.replace(/\.$/, msg`, questions, and what goes wrong on the server.`) : ITEMS.my_phone.text
  return (
    <Section name="my_messages">
      <Loaded got={got} what={msg`Your messages`}>{phone => <>
        <Setting is="my_phone" text={phone.own ? msg`Through your own address below.` : phone.server ? what : msg`An admin has to choose a server for messages first.`} warn={phone.missed ? msg`The last message did not arrive (${moment(phone.missed.at)}): ${said(phone.missed.why)}` : undefined}>
          {phone.own ? <div class="opt-acts"><Button busy={busy('try')} onClick={test}>{msg`Try it`}</Button></div> : <Switch label={ITEMS.my_phone.title} checked={phone.on} disabled={!phone.server} onChange={on => { void turn(on) }} />}
        </Setting>
        {phone.topic && <Topic phone={phone} trying={busy('try')} onTry={test} />}
      </>}</Loaded>
      {admin && <Setting is="ntfy_url" wide >
        <TextField type="url" label={title('ntfy_url')} placeholder={`${PUBLIC}/your-topic`} value={String(settings.value.ntfy_url ?? '')} onChange={ntfy_url => { void saveSettings({ ntfy_url }).then(() => got.reload()) }} />
      </Setting>}
    </Section>
  )
}
