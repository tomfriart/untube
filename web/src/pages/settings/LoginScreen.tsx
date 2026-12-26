import { useContext } from 'preact/hooks'
import type { Settings } from '../../data/types'
import { ACCENTS, type Accent } from '../../theme/accents'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { Book, Choice, title } from './fields'
import { Section, Setting } from './Row'
import { Swatches } from './Swatches'
import { msg } from '../../lib/words'

type Look = Settings['door_skin']
/** The coloured page of Expressive comes in these (door/coat.ts). */
const PAGES: readonly Accent[] = ['violet', 'blue', 'teal', 'green']

/** For admins: how the page on which one signs in looks, on every device. */
export function LoginScreen() {
  const { values, save } = useContext(Book), s = values.value, look = s.door_skin || '', of = look === 'expressive' ? PAGES : ACCENTS
  const choose = (door_skin: Look) => {
    const was = (s.door_accent ?? 'violet') as Accent, fits = door_skin === 'dot' ? 'none' : door_skin === 'expressive' ? PAGES.includes(was) ? was : 'violet' : was === 'none' ? 'violet' : was
    void save({ door_skin, ...(door_skin && { door_accent: fits }) })
  }
  return (
    <Section name="login_screen">
      <Setting is="door_skin"><ButtonGroup label={title('door_skin')} value={look} options={[['', msg`As on the device`], ['expressive', msg`Expressive`], ['glass', msg`Glass`], ['dot', msg`Dot`]] as const} onChange={choose} /></Setting>
      {look && <>
        <Choice is="door_theme" otherwise="auto" options={[['auto', msg`Auto`], ['light', msg`Light`], ['dark', msg`Dark`]]} />
        <Setting is="door_accent" wide><Swatches label={title('door_accent')} value={s.door_accent ?? 'violet'} of={of} onPick={door_accent => { void save({ door_accent }) }} /></Setting>
      </>}
    </Section>
  )
}
