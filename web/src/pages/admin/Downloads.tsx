/** Getting videos, for the whole server. What somebody chooses for themselves stands under Settings, Channels. */
import { checking, checkNow } from '../../data/actions'
import { Button } from '../../ui/Button'
import type { SectionName } from '../settings/catalog'
import { Contents } from '../settings/Contents'
import { Cookies } from '../settings/Cookies'
import { Checked, Checking, FileType, Longest, Pause, Shorts, Speed, Subtitles } from '../settings/Downloads'
import { Pick, QUALITIES } from '../settings/fields'
import { Notify } from '../settings/Notify'
import { Queue } from '../settings/Queue'
import { Section, Setting } from '../settings/Row'
import { Skipped } from '../settings/Skipped'
import { msg } from '../../lib/words'

/** Here no limit is a choice of its own, not the name of a quality. */
const HIGHEST = [...QUALITIES.filter(([q]) => q !== 'best'), ['', msg`No limit`]] as const
const CONTENTS: SectionName[] = ['for_all', 'queue', 'files', 'checking', 'speed', 'subtitles', 'notifications', 'refused', 'cookies']

export const Downloads = () => (
  <div class="two">
    <div class="two-main">
      <Section name="for_all">
        <Pause />
        <Setting is="check_all"><Button icon="refresh" busy={checking.value} onClick={() => { void checkNow('all') }}>{checking.value ? msg`Checking` : msg`Check all`}</Button></Setting>
      </Section>
      <Queue of="all" />
      <Section name="files"><Pick is="highest_quality" options={HIGHEST} /><FileType /><Shorts /><Longest /><Checked /></Section>
      <Checking />
      <Speed />
      <Subtitles />
      <Notify />
      <Skipped refused />
      <Cookies />
    </div>
    <Contents of={CONTENTS} />
  </div>
)
