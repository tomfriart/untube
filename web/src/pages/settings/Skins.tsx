/** Choosing a theme, and what only one of them has. */
import { saveSettings } from '../../data/library'
import { SHAPES } from '../../lib/shapes'
import { glassTint, mono, setMono, setSkin, setTint, skin, type Skin } from '../../theme/theme'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { radioKeys } from '../../ui/radio'
import { toast } from '../../ui/Toast'

const NAMES: [Skin, string][] = [['expressive', 'Expressive'], ['glass', 'Glass'], ['dot', 'Dot']]

/** Three small drawings of the app. They keep their own colours: each shows its theme, not the one in use. */
export function Skins() {
  // Saved once it is on screen, so a theme that cannot be fetched is never kept.
  const choose = async (s: Skin) => {
    const how = await setSkin(s)
    if (how === 'shown') void saveSettings({ skin: s })
    if (how === 'failed') toast('This theme could not be loaded. Check the connection to UnTube.', { kind: 'error' })
  }
  const radio = radioKeys(NAMES.map(n => n[0]), skin.value, s => { void choose(s) })
  return (
    <div class="skins" role="radiogroup" aria-label="Theme">{NAMES.map(([s, name], i) => (
      <button key={s} {...radio(s, i)}><span class={`skin-mini of-${s}`} aria-hidden="true"><i style={s === 'expressive' ? { clipPath: SHAPES.c9 } : {}} /><i /><i /><i /></span>{name}</button>
    ))}</div>
  )
}

export function Glass() {
  return (
    <div class="see-through">
      <input class="tone" type="range" aria-label="Glass" min="0" max="100" value={glassTint.value} onInput={e => setTint(Number(e.currentTarget.value))} onChange={() => { void saveSettings({ glass_tint: glassTint.value }) }} />
      <div class="mut" aria-hidden="true"><span>Clearer</span><span>More tinted</span></div>
    </div>
  )
}

export const Pictures = () => <ButtonGroup label="Pictures" value={mono.value ? 'mono' : 'colour'} options={[['colour', 'Colour'], ['mono', 'Black and white']]} onChange={v => { setMono(v === 'mono'); void saveSettings({ dot_mono: v === 'mono' }) }} />
