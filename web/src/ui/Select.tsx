import { Icon } from './Icon'
import { Menu } from './Menu'
import { MORE } from './more'

interface Props<T extends string> { label: string; value: T | string; options: readonly (readonly [T, string])[]; onChange: (value: T) => void; disabled?: boolean }

/** One choice out of many, in a menu of the app itself. */
export function Select<T extends string>({ label, value, options, onChange, disabled }: Props<T>) {
  const now = options.find(([v]) => v === value)?.[1] ?? (value || 'Choose')
  return (
    <Menu pick label={label} items={options.map(([v, text]) => ({ label: text, checked: v === value, onSelect: () => { if (v !== value) onChange(v) } }))}
      trigger={t => (
        <button {...t} type="button" role="combobox" class="sel" aria-label={label} disabled={disabled}
          onKeyDown={e => { if (!t['aria-expanded'] && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); t.onClick() } }}>
          <span class="t1">{now}</span><Icon name={MORE.expand_more} size={20} />
        </button>
      )} />
  )
}
