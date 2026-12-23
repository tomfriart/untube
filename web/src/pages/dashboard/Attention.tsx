import type { ComponentChildren } from 'preact'
import { setPaused, settings } from '../../data/library'
import { count } from '../../lib/format'
import { href, type Route } from '../../shell/router'
import { Button } from '../../ui/Button'
import { Icon } from '../../ui/Icon'
import { MORE } from '../../ui/more'
import { gb, type Status } from './Figures'

const FEW = 4
const Line = ({ title, text, to, children }: { title: string; text: string; to?: Route; children?: ComponentChildren }) => {
  const inside = <><Icon name={MORE.warning} /><span class="opt-text"><strong>{title}</strong><span class="mut">{text}</span></span>{children ?? <Icon name={MORE.chevron_right} />}</>
  return to ? <a class="opt" href={href(to)}>{inside}</a> : <div class="opt">{inside}</div>
}

/** Only there when something is wrong, with the way to solve it. */
export function Attention({ s }: { s: Status }) {
  const { errors, with_errors: failing } = s.channels, { free_gb: free, min_free_gb: least } = s.storage, { installed, loaded, restart_required: restart } = s.ytdlp
  const lines = [
    least > 0 && free < least && <Line key="space" title="Little space left" text={`${gb(free)} free, while ${gb(least)} must stay free. New downloads wait.`} to={{ page: 'settings', tab: 'downloads', at: 'storage' }} />,
    settings.value.downloads_paused && <Line key="paused" title="Downloads are paused" text="New videos wait until you resume."><Button icon="play_arrow" onClick={() => { void setPaused(false) }}>Resume</Button></Line>,
    (restart || installed !== loaded) && <Line key="ytdlp" title={`yt-dlp ${installed} needs a restart`} text={`UnTube still uses ${loaded}.`} to={{ page: 'settings', tab: 'system', at: 'ytdlp' }} />,
    ...errors.slice(0, FEW).map(c => <Line key={c.id} title={c.name || c.id} text={`Failed ${count(c.error_count, 'time', 'times')}: ${c.last_error}`} to={{ page: 'settings', tab: 'channels', at: c.id }} />),
    failing > FEW && <a key="all" class="opt" href={href({ page: 'settings', tab: 'channels' })}><strong>All {failing} failing channels</strong></a>,
  ].filter(Boolean)
  return lines.length ? <section class="attention" aria-label="Needs attention"><h2>Needs attention</h2><div class="opts">{lines}</div></section> : null
}
