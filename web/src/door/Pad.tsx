import type { ComponentChildren } from 'preact'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../ui/Icon'
import { MORE } from '../ui/more'
import { msg } from '../lib/words'

interface Typing {
  most: number
  /** Nothing is accepted now. */
  off?: boolean
  onType: () => void
  /** The last digit is there. From then on nothing more is accepted, until `clear`. */
  onFull?: (digits: string) => void
  /** Any other key of a keyboard. */
  onKey: (key: string) => void
}

/** Digits from the pad on the screen or a keyboard. */
export function useDigits(typing: Typing) {
  // Digits can come faster than the screen is drawn.
  const [digits, show] = useState(''), typed = useRef(''), now = useRef(typing), set = (text: string) => { typed.current = text; show(text) }
  now.current = typing
  const add = (digit: string) => {
    const { most, off, onType, onFull } = now.current
    if (off || typed.current.length >= most) return
    onType()
    set(typed.current + digit)
    if (typed.current.length === most) onFull?.(typed.current)
  }
  const back = () => { if (!now.current.onFull || typed.current.length < now.current.most) set(typed.current.slice(0, -1)) }
  // From the first moment on: who knows the PIN by heart types it at once.
  useLayoutEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as Element).closest?.('input')) return
      if (/^\d$/.test(e.key)) add(e.key); else if (e.key === 'Backspace') back(); else now.current.onKey(e.key)
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  return { digits, typed, add, back, clear: () => set('') }
}

export const Dots = ({ n, of, bad, label = msg`${n} of ${of} digits` }: { n: number; of: number; bad: boolean; label?: string }) => <div class={`pin-dots ${bad ? 'bad' : ''}`} role="img" aria-label={label}>{Array.from({ length: of }, (_, i) => <i key={i} class={i < n ? 'on' : ''} />)}</div>

/** The keys; `children` is the one at the bottom left. */
export const Keys = ({ add, back, off = false, erase = msg`Delete the last digit`, children }: { add: (digit: string) => void; back: () => void; off?: boolean; erase?: string; children: ComponentChildren }) => (
  <div class="keys">
    {[...'123456789'].map(k => <button type="button" key={k} disabled={off} onClick={() => add(k)}>{k}</button>)}
    {children}
    <button type="button" disabled={off} onClick={() => add('0')}>0</button>
    <button type="button" class="plain" aria-label={erase} onClick={back}><Icon name={MORE.backspace} size={28} /></button>
  </div>
)
