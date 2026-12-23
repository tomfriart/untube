import type { ComponentChildren } from 'preact'
import { Icon, type IconSource } from './Icon'
import { MORE } from './more'

interface Props { accept: string; onFile: (file: File) => void; busy?: boolean; kind?: 'soft' | 'tonal' | 'fill'; icon?: IconSource; children: ComponentChildren }
/** Looks like a button and opens the device's own way of choosing a file. */
export const FileButton = ({ accept, onFile, busy, kind = 'soft', icon = MORE.upload, children }: Props) => (
  <label class={`btn ${kind} file ${busy ? 'busy' : ''}`}>
    <Icon name={icon} size={20} /><span>{children}</span>
    <input type="file" accept={accept} disabled={busy} onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (file) onFile(file) }} />
  </label>
)
