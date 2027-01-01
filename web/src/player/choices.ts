/** What can be chosen for a video, for the menus in both players. */
import type { MenuItem } from '../ui/Menu'
import { ICONS } from './icons'
import { languageName, qualitiesFor, speedLabel, SPEEDS } from './logic'
import type { Playback } from './playback'
import { auto, chosen } from './size'
import { msg } from '../lib/words'

export const speeds = (p: Playback): MenuItem[] => SPEEDS.map(r => ({ label: speedLabel(r), checked: r === p.rate.value, onSelect: () => p.setRate(r) }))
const offered = (p: Playback) => { p.quality.value; return p.video.value?.source?.qualities() ?? qualitiesFor(p.height.value, p.made.value) }
export const qualities = (p: Playback): MenuItem[] => [
  ...(auto() ? [{ label: msg`Automatic`, checked: chosen() === null, onSelect: p.automatic, ...(chosen() === null && { value: qualityLabel(p).split(',')[0]! }) }] : []),
  ...offered(p).map(([q, label]) => ({ label, checked: q === p.quality.value && !(auto() && chosen() === null), onSelect: () => p.setQuality(q) })),
]
export const qualityLabel = (p: Playback) => p.video.value?.source ? offered(p).find(([q]) => q === p.quality.value)?.[1] ?? '' : p.quality.value !== 'original' ? `${p.quality.value}p` : p.height.value ? `${p.height.value}p` : msg`Original`
export const soundLabel = (p: Playback) => p.video.value?.source?.sounds[p.sound.value] ?? ''
/** Only for a film with several. */
export const sounds = (p: Playback): MenuItem[] => { const all = p.video.value?.source?.sounds ?? []; return all.length > 1 ? all.map((label, n) => ({ label, checked: n === p.sound.value, onSelect: () => p.setSound(n) })) : [] }
export const languages = (p: Playback): MenuItem[] => [
  { label: msg`Off`, checked: !p.track.value, onSelect: () => p.setSubtitles(false) },
  ...p.tracks.value.map(t => ({ label: languageName(t.lang), checked: p.track.value?.lang === t.lang, onSelect: () => p.setSubtitles(t.lang) })),
  ...(p.track.value?.fit && p.video.value?.source?.moved ? [{ label: msg`Timing`, icon: ICONS.speed, onSelect: () => { p.timing.value = true } }] : []),
]
