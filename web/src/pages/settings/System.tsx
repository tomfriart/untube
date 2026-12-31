import { useContext, useEffect, useRef } from 'preact/hooks'
import { useGet } from '../../data/get'
import { settings } from '../../data/library'
import { me } from '../../data/me'
import { api, hasKey, needsKey } from '../../lib/api'
import { watchTime } from '../../lib/format'
import { useAct } from '../../ui/act'
import { Button } from '../../ui/Button'
import { Loaded } from '../../ui/Loaded'
import { useStopped } from '../../together/may'
import { MORE } from '../../ui/more'
import { toast } from '../../ui/Toast'
import { Graphics } from '../admin/Graphics'
import { Backups, Transfer } from './Backups'
import { Log } from './Log'
import { restart, Restarting } from './restart'
import { Book, Toggle } from './fields'
import { Row, Section, Setting } from './Row'
import { Notify } from './Notify'
import { Several } from './Several'
import { msg } from '../../lib/words'

interface Version { app: string; schema: number; uptime_seconds: number }
interface Ytdlp { version: string; loaded: string; restart_required: boolean }

function About() {
  const v = useGet<Version>('/api/version').data.value, { act, busy } = useAct(), hidden = !!settings.value.secrets_hidden, known = hasKey()
  return (
    <Section name="about">
      <Setting is="version" text={v ? msg`UnTube ${v.app}, database ${v.schema}, running for ${watchTime(v.uptime_seconds)}` : msg`Looking`}><Button icon={MORE.restart_alt} onClick={() => { void restart() }}>{msg`Restart UnTube`}</Button></Setting>
      <Setting is="metadata_refresh"><Button icon="refresh" busy={busy('details')} onClick={() => { void act('details', msg`Not started`, () => api('/api/metadata-refresh', { method: 'POST' }), msg`Updating the details of your videos`) }}>{msg`Update`}</Button></Setting>
      <Setting is="api_key" text={me.value ? undefined : hidden ? msg`This UnTube has a key, and this device does not know it. Without it nothing can be changed here.` : known ? msg`This device knows the key and sends it along with every change.` : msg`Not in use. Set UNTube_API_KEY on the container so that only devices that know the key can change things.`}>
        {(hidden || known) && <Button icon={MORE.key} onClick={() => { needsKey.value = 'missing' }}>{hidden ? msg`Enter the key` : msg`Change the key`}</Button>}
      </Setting>
    </Section>
  )
}

function Downloader() {
  const version = useGet<Ytdlp>('/api/ytdlp/version'), latest = useGet<{ version: string; fetched: boolean }>('/api/ytdlp/latest'), { act, busy } = useAct()
  const status = useGet<{ updating: boolean; version: string }>('/api/ytdlp/update-status', { every: 2000 }), updating = !!status.data.value?.updating || busy('update')
  const was = useRef(''), newest = latest.data.value?.version
  useEffect(() => {
    if (updating) { was.current ||= status.data.peek()?.version ?? '?'; return }
    if (!was.current) return
    const now = status.data.peek()?.version ?? ''
    toast(now !== was.current ? msg`yt-dlp ${now} is installed` : msg`yt-dlp was not changed. The log below says why.`)
    was.current = ''
    void version.reload(); void latest.reload()
  }, [updating])
  const update = () => act('update', msg`Not updated`, async () => { await api('/api/ytdlp/update', { method: 'POST' }); await status.reload() })
  const state = (v: Ytdlp) => v.version !== v.loaded || v.restart_required ? msg`UnTube still uses ${v.loaded}. Restart it to use the new one.` : !latest.data.value ? msg`Looking for a newer one` : !newest ? msg`The newest version could not be looked up.` : newest === v.version ? msg`This is the newest.` : msg`${newest} is available.`
  return (
    <Section name="ytdlp">
      <Loaded got={version} what={msg`The version`}>{v => (
        <Row title={msg`Version ${v.version}`} text={state(v)}>
          <div class="opt-acts"><Button icon="download" busy={updating} onClick={() => { void update() }}>{updating ? msg`Updating` : msg`Update`}</Button>{(v.version !== v.loaded || v.restart_required) && <Button kind="fill" icon={MORE.restart_alt} onClick={() => { void restart() }}>{msg`Restart`}</Button>}</div>
        </Row>)}</Loaded>
    </Section>
  )
}

/** Links for who watches along, and what stops them on their way. */
const Together = () => <Section name="together"><Toggle is="together_links" warn={useStopped({ address: useContext(Book).values.value.app_url })} /></Section>

/** The same page under Settings while nobody signs in, and on the admin pages once people do. */
export const System = () => <div class="two"><div class="two-main">{!me.value && <Several />}<About /><Graphics /><Together />{me.value && <Notify />}<Downloader /><Backups /><Transfer /><Log /></div><Restarting /></div>
