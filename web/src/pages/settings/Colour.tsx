/** Any colour, put together from three sliders or typed as a code. */
import { useState } from 'preact/hooks'
import { Button } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { msg } from '../../lib/words'

type Hsv = [hue: number, strength: number, brightness: number]
export function toHsv(hex: string): Hsv {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), top = Math.max(r, g, b), span = top - Math.min(r, g, b)
  const h = !span ? 0 : top === r ? (g - b) / span + (g < b ? 6 : 0) : top === g ? (b - r) / span + 2 : (r - g) / span + 4
  return [h * 60, top ? span / top * 100 : 0, top * 100]
}
export function toHex([h, s, v]: Hsv): string {
  const part = (n: number) => { const k = (n + h / 60) % 6; return Math.round(255 * v / 100 * (1 - s / 100 * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, '0') }
  return `#${part(5)}${part(3)}${part(1)}`
}
/** What was typed or pasted, as #rrggbb. */
export const readCode = (text: string) => { const c = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(text.trim())?.[1]?.toLowerCase(); return c ? `#${c.length === 3 ? c.replace(/./g, '$&$&') : c}` : null }

const RAINBOW = `linear-gradient(90deg, ${[0, 60, 120, 180, 240, 300, 360].map(h => toHex([h % 360, 100, 100])).join()})`

interface Props { title: string; value: string; /** Called for every colour on the way. */ onShow?: (hex: string) => void; onClose: () => void; onPick: (hex: string) => void }
export function ColourDialog({ title, value, onShow, onClose, onPick }: Props) {
  // Kept as three numbers: grey and black have no hue to read back from the code.
  const [hsv, setHsv] = useState(() => toHsv(value)), [draft, setDraft] = useState<string | null>(null), hex = toHex(hsv), typed = draft === null ? hex : readCode(draft)
  const set = (next: Hsv) => { setHsv(next); onShow?.(toHex(next)) }
  const slide = (i: 0 | 1 | 2, label: string, max: number, back: string) => (
    <label class="stack tone-row"><span class="lbl">{label}</span><input class="tone" type="range" {...(!i && { 'data-first': true })} min="0" max={max} value={Math.round(hsv[i])} style={{ '--back': back }}
      onInput={e => { setDraft(null); set(hsv.map((x, n) => n === i ? Number(e.currentTarget.value) : x) as Hsv) }} /></label>
  )
  const save = () => { if (typed) onPick(typed) }
  return (
    <Dialog open title={title} onClose={onClose}>
      <div class="colour-now"><i style={{ background: typed ?? hex }} />
        <label class="stack"><span class="lbl">{msg`Code`}</span><input class="field" autocomplete="off" spellcheck={false} maxLength={7} value={draft ?? hex} aria-invalid={!typed}
          onInput={e => { const t = e.currentTarget.value, c = readCode(t); setDraft(t); if (c) set(toHsv(c)) }} onBlur={() => setDraft(null)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); save() } }} /></label></div>
      {slide(0, msg`Colour`, 359, RAINBOW)}
      {slide(1, msg`Strength`, 100, `linear-gradient(90deg, ${toHex([hsv[0], 0, hsv[2]])}, ${toHex([hsv[0], 100, hsv[2]])})`)}
      {slide(2, msg`Brightness`, 100, `linear-gradient(90deg, #000, ${toHex([hsv[0], hsv[1], 100])})`)}
      <div class="dlg-acts"><Button kind="text" onClick={onClose}>{msg`Cancel`}</Button><Button kind="fill" disabled={!typed} onClick={save}>{msg`Save`}</Button></div>
    </Dialog>
  )
}
