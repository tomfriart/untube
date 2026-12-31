/** Somebody asks to watch along. It is told once, on whatever page one is; on the feed it stands on top. */
import type { Invite } from '../data/types'
import { msg } from '../lib/words'
import { go, route } from '../shell/router'
import { scroller } from '../shell/scroll'
import { toast } from '../ui/Toast'

const told = new Set<string>()
export function tellAsked(all: Invite[]) {
  for (const { code, from } of all) {
    if (told.has(code)) continue
    told.add(code)
    const r = route.peek()
    if (r.page === 'feed' && !r.channel && scroller().scrollTop < 100) continue
    toast(msg`${from.name} asks you to watch along`, { action: [msg`Watch along`, () => go({ page: 'together', id: code })] })
  }
}
