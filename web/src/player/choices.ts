/** What can be chosen for a video, for the menus in both players. */
import type { MenuItem } from '../ui/Menu'
import { languageName, qualitiesFor, speedLabel, SPEEDS } from './logic'
import type { Playback } from './playback'

export const speeds = (p: Playback): MenuItem[] => SPEEDS.map(r => ({ label: speedLabel(r), checked: r === p.rate.value, onSelect: () => p.setRate(r) }))
export const qualities = (p: Playback): MenuItem[] => qualitiesFor(p.height.value).map(([q, label]) => ({ label, checked: q === p.quality.value, onSelect: () => p.setQuality(q) }))
export const qualityLabel = (p: Playback) => p.quality.value !== 'original' ? `${p.quality.value}p` : p.height.value ? `${p.height.value}p` : 'Original'
export const languages = (p: Playback): MenuItem[] => [
  { label: 'Off', checked: !p.track.value, onSelect: () => p.setSubtitles(false) },
  ...p.tracks.value.map(t => ({ label: languageName(t.lang), checked: p.track.value?.lang === t.lang, onSelect: () => p.setSubtitles(t.lang) })),
]
