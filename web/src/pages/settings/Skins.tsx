/** Choosing a theme, and what only one of them has. */
import { saveSettings } from '../../data/library'
import { SHAPES } from '../../lib/shapes'
import { glassStrength, glassTint, mono, setMono, setSkin, setStrength, setTint, skin, type Skin } from '../../theme/theme'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { radioKeys } from '../../ui/radio'
import { toast } from '../../ui/Toast'
import { msg } from '../../lib/words'

const NAMES: [Skin, string][] = [['expressive', msg`Expressive`], ['glass', msg`Glass`], ['dot', msg`Dot`]]

/** Three small drawings of the app. They keep their own colours: each shows its theme, not the one in use. */
export function Skins() {
  // Saved once it is on screen, so a theme that cannot be fetched is never kept.
  const choose = async (s: Skin) => {
    const how = await setSkin(s)
    if (how === 'shown') void saveSettings({ skin: s })
    if (how === 'failed') toast(msg`This theme could not be loaded. Check the connection to UnTube.`, { kind: 'error' })
  }
  const radio = radioKeys(NAMES.map(n => n[0]), skin.value, s => { void choose(s) })
  return (
    <div class="skins" role="radiogroup" aria-label={msg`Theme`}>{NAMES.map(([s, name], i) => (
      <button key={s} {...radio(s, i)}><span class={`skin-mini of-${s}`} aria-hidden="true"><i style={s === 'expressive' ? { clipPath: SHAPES.c9 } : {}} /><i /><i /><i /></span>{name}</button>
    ))}</div>
  )
}

interface SlideProps { label: string; value: number; ends: [string, string]; onSlide: (n: number) => void; onDone: () => void }
/** From 0 to 100. The app follows the finger; what it ends on is saved. */
const Slide = ({ label, value, ends, onSlide, onDone }: SlideProps) => (
  <div class="see-through">
    <input class="tone" type="range" aria-label={label} min="0" max="100" value={value} onInput={e => onSlide(Number(e.currentTarget.value))} onChange={onDone} />
    <div class="mut" aria-hidden="true"><span>{ends[0]}</span><span>{ends[1]}</span></div>
  </div>
)
export const Tint = () => <Slide label={msg`Glass`} value={glassTint.value} ends={[msg`Clearer`, msg`More tinted`]} onSlide={setTint} onDone={() => { void saveSettings({ glass_tint: glassTint.value }) }} />
export const Strength = () => <Slide label={msg`Strength of the colours`} value={glassStrength.value} ends={[msg`Fainter`, msg`Stronger`]} onSlide={setStrength} onDone={() => { void saveSettings({ glass_strength: glassStrength.value }) }} />

export const Pictures = () => <ButtonGroup label={msg`Pictures`} value={mono.value ? 'mono' : 'colour'} options={[['colour', msg`Colour`], ['mono', msg`Black and white`]]} onChange={v => { setMono(v === 'mono'); void saveSettings({ dot_mono: v === 'mono' }) }} />
