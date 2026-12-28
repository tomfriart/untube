import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { saveSettings, settings } from '../../data/library'
import type { Settings } from '../../data/types'
import { alone, known, me } from '../../data/me'
import { fits, setWhole, whole } from '../../shell/whole'
import { calm, setCalm } from '../../theme/calm'
import type { Accent, AccentChoice } from '../../theme/accents'
import { SWATCHES } from '../../theme/swatches.generated'
import { accent, accentSetting, adoptSettings, coloured, customColour, setAccent, skin, stopTrying, theme, tryColour } from '../../theme/theme'
import { Button } from '../../ui/Button'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { MORE } from '../../ui/more'
import { Select } from '../../ui/Select'
import { Switch } from '../../ui/Switch'
import { ColourDialog } from './Colour'
import { Choice, DAYS, Num, Toggle } from './fields'
import { Preview } from './Preview'
import { Section, Setting } from './Row'
import { Pictures, Skins, Strength, Tint } from './Skins'
import { Swatches } from './Swatches'
import { msg } from '../../lib/words'

const save = (patch: Partial<Settings>) => void saveSettings(patch)

function Colours() {
  // The whole app shows a colour while it is picked; without saving it goes back.
  const [open, setOpen] = useState(false), before = useRef<{ accent: AccentChoice; hex: string } | null>(null)
  const start = () => { before.current = { accent: accent.value, hex: customColour.value }; setOpen(true) }
  const undo = () => { const b = before.current; before.current = null; setOpen(false); if (!b) return; stopTrying(); customColour.value = b.hex; void setAccent(b.accent, b.hex).then(() => adoptSettings(settings.peek())) }
  const keep = (hex: string) => { before.current = null; setOpen(false); stopTrying(); void setAccent('custom', hex); save({ [accentSetting()]: 'custom', accent_custom: hex }) }
  useLayoutEffect(() => undo, [])

  const own = accent.value === 'custom'
  return (
    <>
      <Button kind={own ? 'fill' : 'tonal'} icon={own ? 'check' : MORE.tune} aria-haspopup="dialog" onClick={start}>{msg`Custom colour`}</Button>
      {open && <ColourDialog title={msg`Custom colour`} value={customColour.value || SWATCHES[own ? 'blue' : accent.value as Accent].main} onShow={hex => { void tryColour(hex) }} onClose={undo} onPick={keep} />}
      <Swatches label={msg`Colour`} value={accent.value} onPick={a => { void setAccent(a); save({ [accentSetting()]: a }) }} />
    </>
  )
}

/** The page is loaded anew in it, once the server knows. */
const speak = async (language: Settings['language']) => { if (!await saveSettings({ language })) return; if (me.peek()) known({ ...me.peek()!, language }); else alone(language) }

export const Appearance = () => (
  <div class="two">
    <div class="two-main">
      <Section name="speech">
        <Setting is="language"><Select label={msg`Language of UnTube`} value={settings.value.language ?? 'auto'} options={[['auto', msg`As this device`], ['en', msg`English`], ['nl', msg`Nederlands`]]} onChange={v => void speak(v)} /></Setting>
      </Section>
      <Section name="look">
        <Setting is="skin" wide><Skins /></Setting>
        {skin.value === 'glass' && <Setting is="glass_tint" wide><Tint /></Setting>}
        <Toggle key={skin.value} is={`${skin.value}_colours`} />
        {coloured[skin.value].value && <Setting is="glass_strength" wide><Strength /></Setting>}
        {skin.value === 'dot' && <Setting is="dot_mono"><Pictures /></Setting>}
        <Setting is="theme"><ButtonGroup label={msg`Light or dark`} value={theme.value} options={[['auto', msg`Auto`], ['light', msg`Light`], ['dark', msg`Dark`]]} onChange={v => save({ theme: v })} /></Setting>
        <Setting is="accent"><Colours /></Setting>
        {me.value && <Setting is="door_calm"><Switch label={msg`Reduce login screen motion`} checked={calm.value} onChange={setCalm} /></Setting>}
      </Section>
      <Section name="cards">
        <Choice is="view_mode" otherwise="grid" options={[['grid', msg`Grid`], ['list', msg`List`]]} />
        <Choice is="card_density" otherwise="comfortable" options={[['compact', msg`Compact`], ['comfortable', msg`Comfortable`], ['spacious', msg`Spacious`]]} />
        <Choice is="thumbnail_size" otherwise="medium" options={[['small', msg`Small`], ['medium', msg`Medium`], ['large', msg`Large`]]} />
        <Choice is="watched_style" otherwise="dim" options={[['dim', msg`Dim`], ['strikethrough', msg`Strike out`], ['normal', msg`Normal`]]} />
        <Num is="new_badge_days" max={30} unit={DAYS} none={msg`Off`} />
      </Section>
      <Section name="on_phone">
        {fits && <Setting is="whole_screen"><Switch label={msg`Fullscreen`} checked={whole.value} onChange={setWhole} /></Setting>}
        <Toggle is="feed_add_button" />
      </Section>
      {!me.value && <Section name="privacy"><Toggle is="incognito" /></Section>}
    </div>
    <Preview />
  </div>
)
