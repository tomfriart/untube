import type { ComponentChildren } from 'preact'
import { Icon, type IconSource } from './Icon'

/** A page without content says what to do next. */
export const Empty = ({ icon, title, text, children }: { icon: IconSource; title: string; text: string; children?: ComponentChildren }) => (
  <div class="empty"><span class="blob"><Icon name={icon} size={36} /></span><h2>{title}</h2><p class="mut">{text}</p>{children}</div>
)
export const Failed = ({ what, retry }: { what: string; retry: ComponentChildren }) => <Empty icon="cloud_off" title={`${what} could not be loaded`} text="Check the connection to UnTube. It also tries again by itself.">{retry}</Empty>
