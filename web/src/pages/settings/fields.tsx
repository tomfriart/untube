/** Controls that show one setting and save it when it is changed. */
import type { ReadonlySignal } from '@preact/signals'
import { createContext } from 'preact'
import { useContext } from 'preact/hooks'
import { channels, saveSettings, settings } from '../../data/library'
import { rights } from '../../data/me'
import type { Settings } from '../../data/types'
import { Amount } from '../../ui/Amount'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { Select } from '../../ui/Select'
import { Switch } from '../../ui/Switch'
import { TextField } from '../../ui/TextField'
import { ITEMS, said, type ItemName } from './catalog'
import { TimeField } from './Clock'
import { Setting } from './Row'
import { msg } from '../../lib/words'

type Some = Partial<Settings>
export interface Kept { values: ReadonlySignal<Some>; save: (patch: Some) => Promise<boolean> }
/** One's own settings. While nobody signs in the server's are among them. */
export const OWN: Kept = { values: settings, save: patch => saveSettings(patch) }
/** The settings that the controls on a page show and change. */
export const Book = createContext<Kept>(OWN)
function useField(is: ItemName) {
  const { values, save } = useContext(Book)
  return { value: values.value[is], save: (value: unknown) => { void save({ [is]: value }) } }
}
export const title = (is: ItemName) => said(ITEMS[is], rights().several).title

export function Toggle({ is, warn }: { is: ItemName; warn?: string | undefined }) {
  const { value, save } = useField(is)
  return <Setting is={is} {...(warn && { warn })}><Switch label={title(is)} checked={!!value} onChange={save} /></Setting>
}

interface NumProps { is: ItemName; min?: number; max: number; step?: number; unit: [string, string]; none?: string; warn?: (n: number) => string | false }
export function Num({ is, warn, ...amount }: NumProps) {
  const { value, save } = useField(is), n = Number(value) || 0, careful = warn?.(n)
  return <Setting is={is} {...(careful && { warn: careful })}><Amount label={title(is)} value={n} {...amount} onChange={save} /></Setting>
}

interface ChoiceProps { is: ItemName; options: readonly (readonly [string, string])[]; /** While nothing was ever chosen. */ otherwise?: string }
/** A few choices side by side. */
export function Choice({ is, options, otherwise = '' }: ChoiceProps) {
  const { value, save } = useField(is)
  return <Setting is={is}><ButtonGroup label={title(is)} value={String(value ?? otherwise)} options={options} onChange={save} /></Setting>
}
/** Many choices in a list. */
export function Pick({ is, options, otherwise = '' }: ChoiceProps) {
  const { value, save } = useField(is)
  return <Setting is={is}><Select label={title(is)} value={String(value ?? otherwise)} options={options} onChange={save} /></Setting>
}

export function Text({ is, ...field }: { is: ItemName; type?: 'text' | 'url'; placeholder?: string }) {
  const { value, save } = useField(is)
  return <Setting is={is} wide><TextField label={title(is)} value={String(value ?? '')} onChange={save} {...field} /></Setting>
}
export function Time({ is }: { is: ItemName }) {
  const { value, save } = useField(is)
  return <Setting is={is}><TimeField label={title(is)} value={String(value ?? '')} onChange={save} /></Setting>
}

/** Qualities as they are downloaded. */
export const QUALITIES = [['360', '360p'], ['480', '480p'], ['720', '720p'], ['1080', '1080p'], ['1440', '1440p'], ['2160', '4K'], ['best', msg`Best`]] as const
/** Those somebody can choose from: up to the highest there is for them. */
export function qualities(): readonly (readonly [string, string])[] {
  const last = QUALITIES.findIndex(([q]) => q === settings.value.highest_quality)
  return last < 0 ? QUALITIES : QUALITIES.slice(0, last + 1)
}
/** What a choice comes down to: a better one that was chosen before is not given. */
export const within = (quality: unknown) => { const all = qualities(); return all.some(([q]) => q === quality) || !quality ? String(quality ?? '') : all.at(-1)![0] }
export const Quality = () => { const value = within(settings.value.quality); return <Setting is="quality"><Select label={title('quality')} value={value} options={qualities()} onChange={quality => { void saveSettings({ quality }) }} /></Setting> }
/** What a video can be played in: nothing better than the best that is downloaded for this person, also of one channel. */
export function playable(all: readonly (readonly [string, string])[]) {
  const height = (q: unknown) => Number(within(q)) || Infinity, best = Math.max(height(settings.value.quality || '720'), ...channels.value.filter(c => c.quality).map(c => height(c.quality)))
  return all.filter(([q]) => q === 'original' || Number(q) <= best)
}
export const DAYS: [string, string] = [msg`day`, msg`days`], MINUTES: [string, string] = [msg`minute`, msg`minutes`], KBPS: [string, string] = ['KB/s', 'KB/s'], GB: [string, string] = ['GB', 'GB']
