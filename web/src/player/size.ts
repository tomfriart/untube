/** In which quality a video, film or episode begins: what somebody chose in the player since UnTube was opened, or else the most that the settings give for Wi-Fi or for mobile data. */
import { signal, untracked } from '@preact/signals'
import { settings } from '../data/library'
import { me } from '../data/me'
import { mobile } from '../lib/network'
import { read, write } from '../lib/storage'

const KEY = 'untube_quality'
interface Choice { /** Whose it is. */ of: number; q: string; /** Where: what is fine at home may be too much on the way. */ mobile: boolean }
const isChoice = (v: unknown): v is Choice => !!v && typeof (v as Choice).q === 'string' && typeof (v as Choice).of === 'number'
/** This tab or app keeps it until it is closed, also when the page is loaded anew. */
const kept = (): Choice | null => { try { const c: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); return isChoice(c) ? c : null } catch { return null } }
const now = signal(kept()), /** For who chooses everything by hand: it stays when UnTube is closed. */ last = signal(read<Choice | null>(KEY, null, isChoice))
const person = () => me.value?.id ?? 0

/** Whether the settings say anything about it. */
export const auto = () => settings.value.auto_quality !== false
/** What was chosen by hand and still counts. */
export const chosen = () => { const c = auto() ? now.value : last.value; return c?.of === person() && (!auto() || c.mobile === mobile()) ? c.q : null }
export const wanted = () => chosen() ?? (auto() && ((mobile() && settings.value.playback_quality_mobile) || settings.value.playback_quality) || 'original')
/** For what begins now: a later change does not touch it. */
export const begins = () => untracked(wanted)

/** null: as the settings say. */
export function choose(q: string | null) {
  now.value = q === null ? null : { of: untracked(person), q, mobile: untracked(mobile) }
  try { sessionStorage.setItem(KEY, JSON.stringify(now.value)) } catch { /* until the page is loaded anew */ }
  if (now.value) { last.value = now.value; write(KEY, now.value) }
}
