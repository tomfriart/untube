// Pure helpers for the video player. No React, no DOM globals: easy to test.

export const SPEED_OPTS = [0.75, 1, 1.25, 1.5, 1.75, 2]

export const SPONSOR_COLORS = {
  sponsor: '#3fb950',
  selfpromo: '#ffd93d',
  interaction: '#58b0ff',
  intro: '#6e7dff',
  outro: '#a371f7',
  music_offtopic: '#ff9a3c',
}

export const SPONSOR_LABELS = {
  sponsor: 'sponsor',
  selfpromo: 'self-promotion',
  interaction: 'interaction reminder',
  intro: 'intro',
  outro: 'outro',
  music_offtopic: 'non-music section',
}

export function fmtTime(t) {
  if (!t || isNaN(t) || !isFinite(t) || t < 0) return '0:00'
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const s = Math.floor(t % 60)
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

/** Spoken form for screen readers, e.g. "1 minute 5 seconds". */
export function fmtTimeSpoken(t) {
  const total = Math.max(0, Math.floor(Number(t) || 0))
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60
  const part = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`
  const parts = []
  if (h) parts.push(part(h, 'hour'))
  if (m) parts.push(part(m, 'minute'))
  if (s || parts.length === 0) parts.push(part(s, 'second'))
  return parts.join(' ')
}

/** Next speed step up (dir=1) or down (dir=-1) from the current rate. */
export function nextSpeed(current, dir) {
  const eps = 1e-9
  if (dir > 0) return SPEED_OPTS.find(s => s > current + eps) ?? SPEED_OPTS[SPEED_OPTS.length - 1]
  return [...SPEED_OPTS].reverse().find(s => s < current - eps) ?? SPEED_OPTS[0]
}

/** Strip WebVTT markup (voice/class/timestamp tags) and decode basic entities. */
export function cleanCueText(text) {
  return String(text ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/**
 * Lines to display for the currently active cues.
 *
 * Every line of every active cue is kept, in time order. YouTube's automatic
 * captions "roll up": each cue repeats the previous cue's last line, and cues
 * overlap, so repeated lines are dropped and at most `maxLines` (the newest)
 * are shown. A normal two-line SRT cue keeps both lines.
 */
export function cueLines(cues, maxLines = 3) {
  const sorted = Array.from(cues || []).sort((a, b) => a.startTime - b.startTime)
  const lines = []
  for (const cue of sorted) {
    for (const raw of cleanCueText(cue.text).split('\n')) {
      const line = raw.trim()
      if (line && !lines.includes(line)) lines.push(line)
    }
  }
  return lines.slice(-maxLines)
}

/**
 * End of the buffered range that contains time `t` (or `t` itself when the
 * playhead is not in a buffered range). `ranges` is a TimeRanges-like object.
 */
export function bufferedEnd(ranges, t) {
  if (!ranges) return 0
  for (let i = 0; i < ranges.length; i++) {
    const start = ranges.start(i), end = ranges.end(i)
    // Small tolerance: right after a seek the playhead can sit just before
    // the start of the range that is being filled.
    if (t >= start - 0.5 && t <= end) return end
  }
  return t
}

/** Index of the chapter that contains time `t`, or -1. Chapters are sorted by time. */
export function chapterIndexAt(chapters, t) {
  if (!chapters || chapters.length === 0) return -1
  for (let i = chapters.length - 1; i >= 0; i--) {
    if (t >= chapters[i].time) return i
  }
  return -1
}

/**
 * SponsorBlock segment to skip when the playhead moves from `prev` to `t`.
 *
 * A segment is skipped only when normal playback enters it (prev was before
 * the start, or the video just started inside it). Seeking straight into a
 * segment, or undoing a skip, means the viewer wants to watch it.
 */
export function segmentToSkip(segments, prev, t, allowed = new Set()) {
  for (const seg of segments || []) {
    const [start, end] = seg.segment || []
    if (start == null || end == null || end <= start) continue
    if (allowed.has(start)) continue
    const inside = t >= start && t < end - 0.5
    if (!inside) continue
    const enteredByPlayback = prev < start || (prev <= 0.5 && start <= 0.5)
    if (enteredByPlayback) return seg
  }
  return null
}

let _langNames = null
/** Human-readable name for a subtitle language code ("en" → "English"). */
export function langLabel(code) {
  const raw = String(code || '')
  if (!raw || raw === 'und') return 'Unknown language'
  const base = raw.replace(/-orig$/, '')
  let name = base
  try {
    _langNames = _langNames || new Intl.DisplayNames(['en'], { type: 'language' })
    name = _langNames.of(base.replace(/_/g, '-')) || base
  } catch (_) {
    name = base
  }
  return raw.endsWith('-orig') ? `${name} (original)` : name
}

/** Pick the subtitle track to use: the preferred language, else the default track. */
export function pickSubtitleTrack(tracks, preferredLang) {
  if (!tracks || tracks.length === 0) return null
  return tracks.find(t => t.lang === preferredLang)
    || tracks.find(t => t.default)
    || tracks[0]
}

/**
 * Should a global keyboard shortcut be handled for this key event?
 *
 * Shortcuts apply when focus is on the page itself or inside the player.
 * Text fields always win, and so does any focused control outside the
 * player (a button, link or menu), so keys go to what the user is using.
 * Space/Enter on a button inside the player activate that button instead.
 */
export function shouldHandlePlayerKey(e, container, activeElement) {
  if (e.metaKey || e.ctrlKey || e.altKey) return false
  const t = e.target
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return false
  const active = activeElement
  const onPage = !active || active.tagName === 'BODY' || active.tagName === 'HTML'
  const inPlayer = !!(container && active && container.contains(active))
  if (!onPage && !inPlayer) return false
  if (inPlayer && (e.key === ' ' || e.key === 'Enter') && active?.tagName === 'BUTTON') return false
  return true
}
