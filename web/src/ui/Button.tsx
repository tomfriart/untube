import type { ComponentChildren, JSX } from 'preact'
import { Icon, type IconSource } from './Icon'

type Kind = 'fill' | 'tonal' | 'soft' | 'text' | 'danger'
type Native = Omit<JSX.IntrinsicElements['button'], 'icon' | 'label' | 'class' | 'type'>

interface ButtonProps extends Native {
  kind?: Kind; icon?: IconSource; href?: string; busy?: boolean; type?: 'button' | 'submit'; class?: string; children: ComponentChildren
}
export function Button({ kind = 'soft', icon, href, busy, type = 'button', class: extra = '', children, disabled, ...rest }: ButtonProps) {
  const inside = <>{icon && <Icon name={icon} size={20} />}<span>{children}</span></>
  const look = `btn ${kind} ${busy ? 'busy' : ''} ${extra}`
  if (href !== undefined) return <a class={look} href={href}>{inside}</a>
  return <button {...rest} type={type} class={look} disabled={disabled || busy} aria-busy={busy ? 'true' : undefined}>{inside}</button>
}

interface IconButtonProps extends Native { icon: IconSource; label: string; kind?: 'plain' | 'soft' | 'fill'; class?: string }
export function IconButton({ icon, label, kind = 'plain', class: extra = '', ...rest }: IconButtonProps) {
  return <button {...rest} type="button" class={`ib ${kind} ${extra}`} aria-label={label} title={label}><Icon name={icon} /></button>
}
