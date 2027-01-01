import { Fragment, type ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { over } from '../lib/roof'
import { Icon, type IconSource } from './Icon'

export interface MenuItem {
  label: string; icon?: IconSource; /** A picture instead of an icon. */ face?: ComponentChildren; danger?: boolean; onSelect: () => void
  /** One of several choices: chosen or not. */
  checked?: boolean
  /** Each can be on or off, whatever the others are. */
  each?: boolean
  /** Shown above this item. */
  heading?: string
  /** What is chosen now, at the end of the line. */
  value?: string
  /** How many wait there. */
  waiting?: number
  /** Leads to other items in the same menu, which stays open. */
  stays?: boolean
}
/** Without the Popover API the menu is an ordinary fixed box. */
const POPOVER = 'showPopover' in HTMLElement.prototype ? 'manual' as const : undefined
interface TriggerProps { onClick: () => void; 'aria-haspopup': 'menu' | 'listbox'; 'aria-expanded': boolean }
interface Props { label: string; items: MenuItem[]; /** Whose menu it is, above the items. */ head?: ComponentChildren; trigger: (p: TriggerProps) => ComponentChildren; onClose?: () => void; /** A list to choose from, at least as wide as its button. */ pick?: boolean }

export function Menu({ label, items, head, trigger, onClose, pick }: Props) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLSpanElement>(null), menu = useRef<HTMLDivElement>(null)
  const opener = () => wrap.current?.firstElementChild as HTMLElement | null
  const close = (refocus = true) => { setOpen(false); onClose?.(); if (refocus) opener()?.focus() }

  // Shown above everything by the browser, next to its button and on screen.
  useLayoutEffect(() => {
    const m = menu.current, o = opener()
    if (!open || !m || !o) return
    if (POPOVER && !m.matches(':popover-open')) over(() => m.showPopover())
    const b = o.getBoundingClientRect()
    if (pick) m.style.minWidth = `${b.width}px`
    const { offsetWidth: w, offsetHeight: h } = m, up = b.bottom + h + 8 > innerHeight && b.top > h + 8
    m.style.left = `${Math.max(8, Math.min(b.right - w, innerWidth - w - 8))}px`
    // Where neither side has room for all of it, it lies over its button.
    m.style.top = `${Math.max(8, Math.min(up ? b.top - h - 4 : b.bottom + 4, innerHeight - h - 8))}px`
    m.style.transformOrigin = up ? 'bottom right' : 'top right'
    ;(m.querySelector<HTMLElement>('[aria-checked=true], [aria-selected=true]') ?? m.querySelector('button'))?.focus()
  }, [open, items[0]?.label])

  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => { if (!wrap.current?.contains(e.target as Node)) close(false) }
    const scrolled = (e: Event) => { if (!menu.current?.contains(e.target as Node)) close(false) }, turned = () => close(false)
    document.addEventListener('pointerdown', outside)
    addEventListener('scroll', scrolled, true); addEventListener('resize', turned)
    return () => { document.removeEventListener('pointerdown', outside); removeEventListener('scroll', scrolled, true); removeEventListener('resize', turned) }
  }, [open])

  const keys = (e: KeyboardEvent) => {
    const all = [...menu.current!.querySelectorAll('button')], at = all.indexOf(document.activeElement as HTMLButtonElement)
    const to = { ArrowDown: (at + 1) % all.length, ArrowUp: (at - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[e.key]
    if (to !== undefined) { e.preventDefault(); all[to]!.focus() }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
    else if (e.key === 'Tab') close(false)
    else if (pick && /^\S$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // As in any list: a letter goes to the next choice that starts with it.
      const next = [...all.slice(at + 1), ...all.slice(0, at + 1)].find(b => b.textContent!.trim().toLowerCase().startsWith(e.key.toLowerCase()))
      e.stopPropagation(); next?.focus()
    }
  }
  return (
    <span ref={wrap} style={{ display: 'contents' }}>
      {trigger({ onClick: () => open ? close() : setOpen(true), 'aria-haspopup': pick ? 'listbox' : 'menu', 'aria-expanded': open })}
      {open && (
        <div ref={menu} class="menu" role={pick ? 'listbox' : 'menu'} aria-label={label} popover={POPOVER} onKeyDown={keys}>
          {head && <div class="menu-me" role="presentation">{head}</div>}
          {items.map(i => <Fragment key={(i.heading ?? '') + i.label}>
            {i.heading && <span class="menu-head" role="presentation">{i.heading}</span>}
            <button type="button" role={pick ? 'option' : i.checked === undefined ? 'menuitem' : i.each ? 'menuitemcheckbox' : 'menuitemradio'} {...{ [pick ? 'aria-selected' : 'aria-checked']: i.checked }} tabIndex={-1} class={i.danger ? 'danger' : ''} onClick={() => { if (!i.stays) close(); i.onSelect() }}>
              {i.checked !== undefined ? <span class="dot">{i.checked && <Icon name="check" size={20} />}</span> : i.face ?? (i.icon && <Icon name={i.icon} size={20} />)}{i.label}{i.value && <span class="val">{i.value}</span>}{!!i.waiting && <> <span class="val num">{i.waiting}</span></>}
            </button>
          </Fragment>)}
        </div>
      )}
    </span>
  )
}
