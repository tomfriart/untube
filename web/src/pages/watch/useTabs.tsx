import { useState } from 'preact/hooks'
import { phone } from '../../lib/screen'
import { ButtonGroup } from '../../ui/ButtonGroup'
import { msg } from '../../lib/words'

export type Tab = 'next' | 'chapters' | 'about'
/** What stands beside or below a video. On a phone one part at a time, with the buttons to choose it. */
export function useTabs(chapters: boolean) {
  const [tab, setTab] = useState<Tab>('next'), now = tab === 'chapters' && !chapters ? 'next' : tab
  return {
    shown: (t: Tab) => !phone.value || now === t,
    tabs: phone.value && <ButtonGroup label={msg`Below the video`} value={now} options={[['next', msg`Up next`], ...(chapters ? [['chapters', msg`Chapters`] as [Tab, string]] : []), ['about', msg`About`]]} onChange={setTab} />,
  }
}
