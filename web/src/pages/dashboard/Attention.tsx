import type { ComponentChildren } from 'preact'
import { setPaused, settings } from '../../data/library'
import { rights } from '../../data/me'
import { count } from '../../lib/format'
import { href, type Route } from '../../shell/router'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { MORE } from '../../ui/more'
import { gb, way, type Status } from './Figures'
import { msg, said } from '../../lib/words'

const FEW = 4
const Line = ({ title, text, to, children }: { title: string; text: string; to?: Route; children?: ComponentChildren }) => {
  const inside = <><Icon name={MORE.warning} /><span class="opt-text"><strong>{title}</strong><span class="mut">{text}</span></span>{children ?? <Icon name={MORE.chevron_right} />}</>
  return to ? <a class="opt" href={href(to)}>{inside}</a> : <div class="opt">{inside}</div>
}

/** Only there when something is wrong, with the way to solve it. */
export function Attention({ s }: { s: Status }) {
  const { errors, with_errors: failing } = s.channels, { several, admin } = rights(), disk = s.storage, tool = s.ytdlp, missed = s.messages
  const lines = [
    disk && disk.min_free_gb > 0 && disk.free_gb < disk.min_free_gb && <Line key="space" title={msg`Little space left`} text={msg`${gb(disk.free_gb)} free, while ${gb(disk.min_free_gb)} must stay free. New downloads wait.`} to={way('storage')} />,
    s.space?.full && <Line key="full" title={msg`Your space is full`} text={msg`New downloads wait until there is room.`} to={way('biggest')} />,
    settings.value.downloads_paused && (several && !admin ? <Line key="paused" title={msg`Downloads are paused`} text={msg`New videos wait until an admin resumes.`}><></></Line> : <Line key="paused" title={msg`Downloads are paused`} text={msg`New videos wait until you resume.`}><Button icon="play_arrow" onClick={() => { void setPaused(false) }}>{msg`Resume`}</Button></Line>),
    missed && <Line key="messages" title={missed.to === 'phone' ? msg`Messages do not arrive` : msg`The webhook does not work`} text={said(missed.why)} to={way(admin ? 'notifications' : 'my_phone')} />,
    tool && (tool.restart_required || tool.installed !== tool.loaded) && <Line key="ytdlp" title={msg`yt-dlp ${tool.installed} needs a restart`} text={msg`UnTube still uses ${tool.loaded}.`} to={way('ytdlp')} />,
    ...errors.slice(0, FEW).map(c => <Line key={c.id} title={c.name || c.id} text={msg`Failed ${count(c.error_count, msg`time`, msg`times`)}: ${said(c.last_error)}`} to={{ page: 'settings', tab: 'channels', at: c.id }} />),
    failing > FEW && <a key="all" class="opt" href={href({ page: 'settings', tab: 'channels' })}><strong>{msg`All ${failing} failing channels`}</strong></a>,
  ].filter(Boolean)
  return lines.length ? <section class="attention" aria-label={msg`Needs attention`}><h2>{msg`Needs attention`}</h2><div class="opts">{lines}</div></section> : null
}
