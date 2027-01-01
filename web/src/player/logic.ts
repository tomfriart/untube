/** The player's arithmetic: no elements and no requests, so easy to test. */
import type { Settings } from '../data/types'
import { count } from '../lib/format'
import type { Fit } from './shift'
import { msg, NUMBERS } from '../lib/words'

export const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2]
export const speedLabel = (r: number) => r === 1 ? msg`Normal` : `${r}×`
/** The next step up (1) or down (-1), also from a speed between two steps. */
export const nextSpeed = (now: number, way: 1 | -1) => (way > 0 ? SPEEDS.find(s => s > now + 1e-9) : SPEEDS.findLast(s => s < now - 1e-9)) ?? (way > 0 ? SPEEDS.at(-1)! : SPEEDS[0]!)

const two = (n: number) => String(n).padStart(2, '0')
export function clock(t: number): string {
  if (!Number.isFinite(t) || t < 0) t = 0
  const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = Math.floor(t % 60)
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}
/** For screen readers: "1 minute 5 seconds". */
export function spoken(t: number): string {
  const all = Math.max(0, Math.floor(t || 0)), h = Math.floor(all / 3600), m = Math.floor(all % 3600 / 60), s = all % 60
  return [h && count(h, msg`hour`, msg`hours`), m && count(m, msg`minute`, msg`minutes`), s && count(s, msg`second`, msg`seconds`)].filter(Boolean).join(' ') || count(0, '', msg`seconds`)
}
/** Short: "3 min 9 s". */
export function span(t: number): string {
  const all = Math.round(t), h = Math.floor(all / 3600), m = Math.floor(all % 3600 / 60), s = all % 60
  return [h && msg`${h} h`, m && msg`${m} min`, !h && s && `${s} s`].filter(Boolean).join(' ') || '0 s'
}

/** Where to continue: not for the first moments, and not for the end. */
export const resumeAt = (saved: number, duration: number) => saved > 2 && duration > 0 && saved / duration < 0.95 ? saved : 0

export interface Chapter { time: number; label: string }
const CHAPTER = /^[ \t]*(?:[-•*►▶][ \t]*)?[[(]?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[\])]?(?:[ \t]+[-–—:|]?[ \t]*|[-–—:|][ \t]*)(\S.*)$/gm
const seconds = (h: string | undefined, m: string, s: string) => Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s)
/** Lines of a description that start with a time. */
export function chaptersOf(text: string | null | undefined, duration = 0): Chapter[] {
  const all = [...(text ?? '').matchAll(CHAPTER)].map(([, h, m, s, label]) => ({ time: seconds(h, m!, s!), label: label!.trim() }))
  const inside = all.filter(c => !duration || c.time < duration).sort((a, b) => a.time - b.time)
  return inside.length > 1 ? inside.filter((c, i) => c.time !== inside[i - 1]?.time) : []
}
export const chapterAt = (chapters: Chapter[], t: number) => chapters.findLastIndex(c => t >= c.time)

export type Piece = string | { url: string } | { time: number; text: string }
const LINK = /https?:\/\/[^\s<>"]+|(?<![\d:.])(?:(\d{1,2}):)?(\d{1,2}):([0-5]\d)(?![\d:])/g
/** A description as plain text, web addresses and times in the video. */
export function piecesOf(text: string, duration = 0): Piece[] {
  const out: Piece[] = []
  let at = 0
  for (const m of text.matchAll(LINK)) {
    let found = m[0], piece: Piece
    if (m[2] === undefined) {
      found = found.replace(/[.,;:!?'*]+$/, '')
      if (found.endsWith(')') && !found.includes('(')) found = found.slice(0, -1)
      piece = { url: found }
    } else {
      const time = seconds(m[1], m[2], m[3]!)
      if (duration && time >= duration) continue
      piece = { time, text: found }
    }
    if (m.index > at) out.push(text.slice(at, m.index))
    out.push(piece)
    at = m.index + found.length
  }
  if (at < text.length) out.push(text.slice(at))
  return out
}

export const QUALITIES: [string, string][] = [['original', msg`Original`], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p']]
const SIZES = QUALITIES.slice(1)
/** Only what is smaller than the file: more would add nothing. 0 means not known. `made`: the file itself does not play here, so the first is its own size, or the largest there is. */
export const qualitiesFor = (height: number, made = false) => made ? SIZES.filter(([q], i) => !height || Number(q) < height || !(Number(SIZES[i + 1]?.[0]) >= height)) : QUALITIES.filter(([q]) => q === 'original' || !height || Number(q) < height)
/** The best of `all`, which begins with the best, that is not more than `wanted`. A picture that is not more itself comes as it is. */
export const atMost = (all: readonly (readonly [string, string])[], wanted: string | undefined, height: number) => { const most = Number(wanted); return (!(most > 0) || (height && height <= most) ? all[0]! : all.find(([q]) => Number(q) <= most) ?? all.at(-1)!)[0] }
export const qualityFor = (wanted: string | undefined, height: number, made = false) => atMost(qualitiesFor(height, made), wanted, height)

/** Pictures that not every device shows, as one asks a browser for them. An iPad has AV1 only with a recent chip. */
const ASKS: Record<string, string> = { av1: 'av01.0.08M.08', vp9: 'vp09.00.40.08', hevc: 'hvc1.1.6.L120.90' }
/** Whether this device says that it shows a file. */
export const shows = (codec = '') => !ASKS[codec] || document.createElement('video').canPlayType(`video/mp4; codecs="${ASKS[codec]}"`) !== ''
/** Whether it does not after all: only the sound came. */
export const unseen = (el: HTMLVideoElement, codec = '') => !!ASKS[codec] && !el.videoWidth
/** Whether a file that failed may still do converted: not when it was the network. */
export const mayDo = (el: HTMLVideoElement) => el.error?.code !== 2 // MEDIA_ERR_NETWORK
/** The size of what is converted where nobody chooses one. */
export const MADE = '720'

interface Ranges { length: number; start(i: number): number; end(i: number): number }
/** End of the loaded part around `t`; right after a jump that part can start a little later. */
export function bufferedEnd(ranges: Ranges | undefined, t: number): number {
  for (let i = 0; i < (ranges?.length ?? 0); i++) if (t >= ranges!.start(i) - 0.5 && t <= ranges!.end(i)) return ranges!.end(i)
  return t
}

/** Per kind of segment: its name and its colour in the seek bar, as SponsorBlock users know them. */
export const SPONSORS: Record<string, [string, string]> = {
  sponsor: [msg`Sponsor`, '#3fb950'], selfpromo: [msg`Self-promotion`, '#ffd93d'], interaction: [msg`Interaction reminder`, '#58b0ff'],
  intro: [msg`Intro`, '#6e7dff'], outro: [msg`Outro`, '#a371f7'], music_offtopic: [msg`Non-music section`, '#ff9a3c'],
}
export interface Segment { category: string; segment: [number, number]; actionType?: string }
export function skippedKinds(s: Partial<Settings>): string[] {
  const raw = s.sponsorblock_categories, kinds = (Array.isArray(raw) ? raw : String(raw ?? '').split(',')).map(k => String(k).trim()).filter(Boolean)
  return kinds.length ? [...new Set(kinds)] : Object.keys(SPONSORS)
}
/** The segment to skip when playing goes from `before` to `t`. Whoever jumps into
    a segment, or undid the skip (`allowed`), wants to see it. */
export function segmentToSkip(segments: Segment[], before: number, t: number, allowed: ReadonlySet<number> = new Set()): Segment | undefined {
  return segments.find(({ segment: [start, end] }) => end > start && !allowed.has(start) && t >= start && t < end - 0.5 && (before < start || (before <= 0.5 && start <= 0.5)))
}

export interface Track { lang: string; url: string; default?: boolean; /** The server may need a while for these. */ later?: boolean; /** Which of the subtitles of a film, and how far somebody moved them. */ key?: string; fit?: Fit }
export const pickTrack = (tracks: Track[], lang: string | undefined) => tracks.find(t => t.lang === lang) ?? tracks.find(t => t.default) ?? tracks[0]
export function languageName(code: string): string {
  if (!code || code === 'und') return msg`Unknown language`
  const plain = code.replace(/-orig$/, '')
  let name = plain
  try { name = new Intl.DisplayNames([NUMBERS], { type: 'language' }).of(plain.replace(/_/g, '-')) ?? plain } catch { /* not a real code */ }
  return plain === code ? name : msg`${name} (original)`
}
const plain = (text: string) => text.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
/** The lines to show. Automatic subtitles roll: every cue repeats the last line
    of the one before, and they overlap; so no line twice, and only the newest. */
export function cueLines(cues: ArrayLike<{ startTime: number; text: string }> | null | undefined, most = 3): string[] {
  const lines = Array.from(cues ?? []).sort((a, b) => a.startTime - b.startTime).flatMap(c => plain(c.text).split('\n')).map(l => l.trim()).filter(Boolean)
  return [...new Set(lines)].slice(-most)
}

/** Keys belong to the player while nothing else on the page has the focus. */
export function isForPlayer(e: KeyboardEvent, player: Element | null, focused: Element | null): boolean {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return false
  const t = e.target instanceof HTMLElement ? e.target : null
  if (t && (t.matches('input:not([type=range]), textarea, select') || t.isContentEditable)) return false
  if (t?.matches('input') && /^(Arrow|Page|Home|End)/.test(e.key)) return false // moves that slider
  const inside = !!focused && !!player?.contains(focused)
  // A heading that was given the focus after a page change does nothing with keys.
  const free = !focused || focused.matches('body, html, h1')
  if (!inside && !free) return false
  return !(inside && (e.key === ' ' || e.key === 'Enter') && focused!.matches('button'))
}
