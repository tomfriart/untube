/** What is on its way to the children one looks after. */
import type { Coming } from './types'
import { msg, NUMBERS } from '../lib/words'

const times = (n: number) => n === 1 ? msg`once` : msg`${n.toLocaleString(NUMBERS)} times`
const GOING: Partial<Record<Coming['status'], string>> = { queued: msg`Starts soon`, processing: msg`Almost there`, cancelling: msg`Stopping` }

/** How far it is, or why it waits. `name`: of the child. */
export function howFar({ status, progress, why, tries }: Coming, name: string): string {
  if (status !== 'waiting') return status === 'downloading' ? msg`Downloading, ${progress}%` : GOING[status] ?? msg`Starting`
  const waits = ({
    'Downloads paused': msg`Waits because downloads are paused`, 'Quiet hours': msg`Waits until the quiet hours are over`, 'Low disk space': msg`Waits for free space`,
    'Channel paused': msg`Waits because its channel is paused`, 'Your space is full': msg`Waits because ${name}’s space is full`, Queued: msg`Starts soon`,
  } as Record<string, string>)[why] ?? (why.startsWith('Retry at') ? msg`Tries again at${why.slice(8)}` : why)
  return tries ? msg`Did not work ${times(tries)}. ${waits}` : waits || msg`Waits`
}
