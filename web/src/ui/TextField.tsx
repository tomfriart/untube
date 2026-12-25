import { useDraft } from './draft'

interface Props { label: string; value: string; onChange: (text: string) => void; type?: 'text' | 'url' | 'password'; placeholder?: string; describedBy?: string }
/** A line of text that is saved when one is done with it. */
export function TextField({ label, value, onChange, type = 'text', placeholder, describedBy }: Props) {
  const { draft, set, commit } = useDraft(text => { if (text.trim() !== value) onChange(text.trim()) })
  const keys = (e: KeyboardEvent) => { if (e.key === 'Enter') commit(); else if (e.key === 'Escape' && draft !== null) { e.stopPropagation(); set(null) } }
  return <input type={type as 'text'} placeholder={placeholder} aria-describedby={describedBy} class="field" aria-label={label} autocomplete={type === 'password' ? 'new-password' : 'off'} spellcheck={false} value={draft ?? value} onInput={e => set(e.currentTarget.value)} onBlur={commit} onKeyDown={keys} />
}
