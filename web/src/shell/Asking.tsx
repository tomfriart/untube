/** A child waits for an answer about its time: that comes up on whatever page one is. Something to see can wait. */
import { signal } from '@preact/signals'
import { useGet, useNews } from '../data/get'
import type { Wish } from '../data/wishes'
import { OneWish } from '../pages/child/Wishes'
import { route } from './router'

/** Put off, until the app is opened again. */
const later = signal<number[]>([])

export function Asking() {
  const got = useGet<{ waiting: Wish[] }>('/api/children/wishes'), at = route.value
  useNews(got, 'asked')
  // Where it stands already.
  const there = (w: Wish) => at.page === 'child' ? at.id === String(w.who.id) : at.page === 'admin' && at.tab === 'requests'
  const w = got.data.value?.waiting.find(w => w.kind === 'time' && !later.value.includes(w.id) && !there(w))
  return w ? <div class="asks-now"><OneWish key={w.id} w={w} after={got.reload} later={() => { later.value = [...later.value, w.id as number] }} /></div> : null
}
