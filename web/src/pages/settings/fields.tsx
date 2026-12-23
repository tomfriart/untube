/** Controls that show one setting and save it when it is changed. */
import type { ComponentChildren } from 'preact'
import { saveSettings, settings } from '../../data/library'
import { Amount } from '../../ui/Amount'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { Select } from '../../ui/Select'
import { Switch } from '../../ui/Switch'
import { TextField } from '../../ui/TextField'
import { ITEMS, type ItemName } from './catalog'
import { TimeField } from './Clock'
import { Setting } from './Row'

const save = (is: ItemName, value: unknown) => { void saveSettings({ [is]: value }) }
const title = (is: ItemName) => ITEMS[is].title

export const Toggle = ({ is }: { is: ItemName }) => <Setting is={is}><Switch label={title(is)} checked={!!settings.value[is]} onChange={on => save(is, on)} /></Setting>

interface NumProps { is: ItemName; min?: number; max: number; step?: number; unit: [string, string]; none?: string; warn?: (n: number) => string | false }
export function Num({ is, warn, ...amount }: NumProps) {
  const n = Number(settings.value[is]) || 0, careful = warn?.(n)
  return <Setting is={is} {...(careful && { warn: careful })}><Amount label={title(is)} value={n} {...amount} onChange={v => save(is, v)} /></Setting>
}

interface ChoiceProps { is: ItemName; options: readonly (readonly [string, string])[]; /** While nothing was ever chosen. */ otherwise?: string }
const chosen = ({ is, otherwise }: ChoiceProps) => String(settings.value[is] ?? otherwise ?? '')
/** A few choices side by side. */
export const Choice = (p: ChoiceProps) => <Setting is={p.is}><ButtonGroup label={title(p.is)} value={chosen(p)} options={p.options} onChange={v => save(p.is, v)} /></Setting>
/** Many choices in a list. */
export const Pick = (p: ChoiceProps) => <Setting is={p.is}><Select label={title(p.is)} value={chosen(p)} options={p.options} onChange={v => save(p.is, v)} /></Setting>

export const Text = ({ is, children, ...field }: { is: ItemName; type?: 'text' | 'url'; placeholder?: string; children?: ComponentChildren }) => (
  <Setting is={is} wide><TextField label={title(is)} value={String(settings.value[is] ?? '')} onChange={v => save(is, v)} {...field} />{children}</Setting>
)
export const Time = ({ is }: { is: ItemName }) => <Setting is={is}><TimeField label={title(is)} value={String(settings.value[is] ?? '')} onChange={v => save(is, v)} /></Setting>

/** Qualities as they are downloaded. */
export const QUALITIES = [['360', '360p'], ['480', '480p'], ['720', '720p'], ['1080', '1080p'], ['1440', '1440p'], ['2160', '4K'], ['best', 'Best']] as const
export const DAYS: [string, string] = ['day', 'days'], MINUTES: [string, string] = ['minute', 'minutes'], KBPS: [string, string] = ['KB/s', 'KB/s'], GB: [string, string] = ['GB', 'GB']
