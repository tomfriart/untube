import type { ComponentChildren } from 'preact'
import { Icon, type IconSource } from './Icon'

/** Something to know before one goes on, inside a dialog. */
export const Told = ({ icon, title, children }: { icon: IconSource; title: string; children: ComponentChildren }) => <div class="told"><Icon name={icon} /><p><strong>{title}</strong><span class="mut">{children}</span></p></div>
