import { radioKeys } from './radio'

interface Props<T extends string> { label: string; value: T | string; options: readonly (readonly [T, string])[]; onChange: (value: T) => void }

/** One choice out of a few, shown as connected buttons. */
export function ButtonGroup<T extends string>({ label, value, options, onChange }: Props<T>) {
  const radio = radioKeys(options.map(o => o[0]), value, onChange)
  return <div class="grp" role="radiogroup" aria-label={label}>{options.map(([v, text], i) => <button key={v} {...radio(v, i)}>{text}</button>)}</div>
}
