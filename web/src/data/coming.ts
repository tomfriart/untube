/** What is on its way to the children one looks after. */
import type { Coming } from './types'

const times = (n: number) => n === 1 ? 'once' : `${n.toLocaleString('en')} times`
const GOING: Partial<Record<Coming['status'], string>> = { queued: 'Starts soon', processing: 'Almost there', cancelling: 'Stopping' }

/** How far it is, or why it waits. `name`: of the child. */
export function howFar({ status, progress, why, tries }: Coming, name: string): string {
  if (status !== 'waiting') return status === 'downloading' ? `Downloading, ${progress}%` : GOING[status] ?? 'Starting'
  const waits = ({
    'Downloads paused': 'Waits because downloads are paused', 'Quiet hours': 'Waits until the quiet hours are over', 'Low disk space': 'Waits for free space',
    'Channel paused': 'Waits because its channel is paused', 'Your space is full': `Waits because ${name}’s space is full`, Queued: 'Starts soon',
  } as Record<string, string>)[why] ?? why.replace(/^Retry at/, 'Tries again at')
  return tries ? `Did not work ${times(tries)}. ${waits}` : waits || 'Waits'
}
