import { useRef, useState } from 'preact/hooks'
import { count } from '../lib/format'
import { IconButton } from './Button'
import { useDraft } from './draft'
import { msg } from '../lib/words'

interface Props {
  label: string; value: number; min?: number; max: number; step?: number
  unit: [one: string, many: string]
  /** What 0 stands for, such as "Off". */
  none?: string
  onChange: (n: number) => void
}

/** A number that can be typed, or changed step by step. */
export function Amount({ label, value, min = 0, max, step = 1, unit, none, onChange }: Props) {
  // Clicks can come faster than the page is drawn, so they count from here.
  const now = useRef(value), top = Math.max(max, value), field = useRef<HTMLInputElement>(null)
  const [, again] = useState(0)
  now.current = value
  const save = (n: number) => { if (n !== now.current) { now.current = n; onChange(n); again(x => x + 1) } } // drawn again also when it is refused
  const { draft, set, commit } = useDraft(text => {
    const n = parseFloat(text.trim().replace(',', '.'))
    if (Number.isFinite(n)) save(Math.min(top, Math.max(min, step < 1 ? Math.round(n * 100) / 100 : Math.round(n))))
  })
  const move = (way: 1 | -1) => {
    commit()
    const n = now.current, to = way > 0 ? Math.floor(n / step + 1e-9) * step + step : Math.ceil(n / step - 1e-9) * step - step
    if (way > 0 ? n < max : n > min) save(way > 0 ? Math.min(max, to) : Math.max(min, to))
  }
  const text = value === 0 && none ? none : count(value, ...unit)
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Enter') { commit(); field.current?.select() }
    else if (e.key === 'Escape' && draft !== null) { e.stopPropagation(); set(null) }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); move(e.key === 'ArrowUp' ? 1 : -1) }
  }
  // aria-disabled keeps the focus on the button when the end is reached.
  return (
    <div class="step" role="group" aria-label={label}>
      <IconButton icon="remove" label={msg`${label}: less`} aria-disabled={value <= min} onClick={() => move(-1)} />
      <input ref={field} type="text" inputMode={step < 1 ? 'decimal' : 'numeric'} role="spinbutton" autocomplete="off" aria-label={label}
        aria-valuenow={value} aria-valuemin={min} aria-valuemax={top} aria-valuetext={text} value={draft ?? text} style={{ width: `${Math.max(14, text.length + 3)}ch` }}
        onFocus={e => { set(String(value)); const el = e.currentTarget; el.value = String(value); el.select() }} onInput={e => set(e.currentTarget.value)} onBlur={commit} onKeyDown={keys} />
      <IconButton icon="add" label={msg`${label}: more`} aria-disabled={value >= max} onClick={() => move(1)} />
    </div>
  )
}
