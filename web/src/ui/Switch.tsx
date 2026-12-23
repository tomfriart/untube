import { Icon } from './Icon'

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return <button type="button" class="tg" role="switch" aria-label={label} aria-checked={checked} onClick={() => onChange(!checked)}><i><Icon name="check" size={18} /></i></button>
}
