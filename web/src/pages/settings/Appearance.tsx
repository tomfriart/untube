import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { saveSettings, settings } from '../../data/library'
import type { Settings } from '../../data/types'
import { ACCENTS, type Accent, type AccentChoice } from '../../theme/accents'
import { SWATCHES } from '../../theme/swatches.generated'
import { accent, accentSetting, adoptSettings, customColour, glassColours, setAccent, skin, stopTrying, theme, tryColour } from '../../theme/theme'
import { Button } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { Icon } from '../../ui/Icon'
import { radioKeys } from '../../ui/radio'
import { ColourDialog } from './Colour'
import { Choice, DAYS, Num, Toggle } from './fields'
import { Preview } from './Preview'
import { Section, Setting } from './Row'
import { Pictures, Skins, Strength, Tint } from './Skins'

const save = (patch: Partial<Settings>) => void saveSettings(patch)

function Colours() {
  // The whole app shows a colour while it is picked; without saving it goes back.
  const [open, setOpen] = useState(false), before = useRef<{ accent: AccentChoice; hex: string } | null>(null)
  const start = () => { before.current = { accent: accent.value, hex: customColour.value }; setOpen(true) }
  const undo = () => { const b = before.current; before.current = null; setOpen(false); if (!b) return; stopTrying(); customColour.value = b.hex; void setAccent(b.accent, b.hex).then(() => adoptSettings(settings.peek())) }
  const keep = (hex: string) => { before.current = null; setOpen(false); stopTrying(); void setAccent('custom', hex); save({ [accentSetting()]: 'custom', accent_custom: hex }) }
  useLayoutEffect(() => undo, [])

  const own = accent.value === 'custom', radio = radioKeys<Accent>(ACCENTS, accent.value, a => { void setAccent(a); save({ [accentSetting()]: a }) })
  return (
    <>
      <Button kind={own ? 'fill' : 'tonal'} icon={own ? 'check' : 'tune'} aria-haspopup="dialog" onClick={start}>Custom colour</Button>
      {open && <ColourDialog title="Custom colour" value={customColour.value || SWATCHES[own ? 'blue' : accent.value as Accent].main} onShow={hex => { void tryColour(hex) }} onClose={undo} onPick={keep} />}
      <div class="swatches" role="radiogroup" aria-label="Colour">{ACCENTS.map((a, i) => {
        const s = SWATCHES[a]
        return <button key={a} {...radio(a, i)}><i style={{ background: `linear-gradient(135deg, ${s.main} 62%, ${s.second} 62%)`, color: s.mark }}><Icon name="check" size={28} /></i>{a[0]!.toUpperCase() + a.slice(1)}</button>
      })}</div>
    </>
  )
}

export const Appearance = () => (
  <div class="two">
    <div class="two-main">
      <Section name="look">
        <Setting is="skin" wide><Skins /></Setting>
        {skin.value === 'glass' && <>
          <Setting is="glass_tint" wide><Tint /></Setting>
          <Toggle is="glass_colours" />
          {glassColours.value && <Setting is="glass_strength" wide><Strength /></Setting>}
        </>}
        {skin.value === 'dot' && <Setting is="dot_mono"><Pictures /></Setting>}
        <Setting is="theme"><ButtonGroup label="Light or dark" value={theme.value} options={[['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]} onChange={v => save({ theme: v })} /></Setting>
        <Setting is="accent"><Colours /></Setting>
      </Section>
      <Section name="cards">
        <Choice is="view_mode" otherwise="grid" options={[['grid', 'Grid'], ['list', 'List']]} />
        <Choice is="card_density" otherwise="comfortable" options={[['compact', 'Compact'], ['comfortable', 'Comfortable'], ['spacious', 'Spacious']]} />
        <Choice is="thumbnail_size" otherwise="medium" options={[['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]} />
        <Choice is="watched_style" otherwise="dim" options={[['dim', 'Dim'], ['strikethrough', 'Strike out'], ['normal', 'Normal']]} />
        <Num is="new_badge_days" max={30} unit={DAYS} none="Off" />
      </Section>
      <Section name="on_phone"><Toggle is="feed_add_button" /></Section>
      <Section name="privacy"><Toggle is="incognito" /></Section>
    </div>
    <Preview />
  </div>
)
