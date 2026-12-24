import { useSignal, type Signal } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { thumbFor, titleFor } from '../data/dearrow'
import { settings } from '../data/library'
import type { Video, VideoDetails } from '../data/types'
import { Button } from '../ui/Button'
import { Icon, type IconSource } from '../ui/Icon'
import { Menu, type MenuItem } from '../ui/Menu'
import { languages, qualities, qualityLabel, speeds } from './choices'
import { canSetVolume } from './device'
import { Fullscreen } from './fullscreen'
import { ICONS } from './icons'
import { clock, isForPlayer, languageName, nextSpeed, QUALITIES, qualitiesFor, speedLabel, SPONSORS } from './logic'
import type { Playback } from './playback'
import { SeekBar } from './SeekBar'
import { mediaSession } from './session'
import './player.css'

const HIDE_AFTER = 3000, NOTICE_FOR = 6000, DOUBLE_TAP = 300
interface Neighbours { next?: Video | undefined; onNext?: (() => void) | undefined; onPrev?: (() => void) | undefined }
interface Props extends Neighbours { p: Playback; video: VideoDetails; /** Another video is on its way. */ leaving?: boolean }

export function Player({ p, video, leaving, next, onNext, onPrev }: Props) {
  const own = settings.value.player_mode !== 'default'
  const root = useRef<HTMLDivElement>(null), el = useRef<HTMLVideoElement>(null), full = useMemo(() => new Fullscreen(), [])
  useLayoutEffect(() => p.attach(el.current!), [])
  useLayoutEffect(() => p.open(video), [video])
  useEffect(() => { if (leaving) p.pause() }, [leaving])
  useEffect(() => full.attach(own ? root.current! : el.current!, el.current!), [own])
  useEffect(() => mediaSession(p, { next: onNext, prev: onPrev }), [onNext, onPrev])
  const tracks = p.tracks.value, track = p.track.value
  useEffect(() => p.followSubtitles(own), [own, tracks, track])
  const s = settings.value
  const video_ = (
    <video ref={el} playsInline controls={!own} loop={s.loop_video === true} poster={thumbFor(video)} aria-label={titleFor(video)} {...{ 'webkit-playsinline': 'true', 'x-webkit-airplay': 'allow' }}>
      {tracks.map(t => <track key={`${video.id} ${t.lang}`} kind="subtitles" src={t.url} srcLang={t.lang} label={languageName(t.lang)} />)}
    </video>
  )
  return (
    <Frame p={p} own={own} full={full} root={root} picture={video_} next={next} onNext={onNext} onPrev={onPrev} />
  )
}

function Frame({ p, own, full, root, picture, next, onNext, onPrev }: Neighbours & { p: Playback; own: boolean; full: Fullscreen; root: { current: HTMLDivElement | null }; picture: ComponentChildren }) {
  const [idle, setIdle] = useState(false), scrub = useSignal<number | null>(null), taps = useRef({ at: 0, x: 0, sum: 0 }), [tapped, setTapped] = useState(0)
  const hide = useRef<ReturnType<typeof setTimeout>>(undefined), menuWasOpen = useRef(false), s = settings.value
  const menuOpen = () => !!root.current?.querySelector('[aria-expanded=true]')
  /** Shows the controls, and hides them again once nothing happens. */
  const wake = () => {
    clearTimeout(hide.current)
    setIdle(false)
    hide.current = setTimeout(() => { if (p.playing.peek() && scrub.peek() === null && !menuOpen()) setIdle(true); else if (p.playing.peek()) wake() }, HIDE_AFTER)
  }
  const playing = p.playing.value
  useEffect(() => { wake(); return () => clearTimeout(hide.current) }, [playing])
  useEffect(() => { if (!tapped) return; const t = setTimeout(() => setTapped(0), 600); return () => clearTimeout(t) }, [tapped, taps.current.at])

  useEffect(() => {
    if (!own) return
    const keys = (e: KeyboardEvent) => {
      if (!isForPlayer(e, root.current, document.activeElement)) return
      const does: Record<string, (() => void) | false | undefined> = {
        ' ': p.toggle, k: p.toggle, j: () => p.skip(-10), l: () => p.skip(10), m: p.toggleMute, f: full.toggle,
        ArrowLeft: () => p.skip(-5), ArrowRight: e.shiftKey && onNext ? onNext : () => p.skip(5),
        ArrowUp: canSetVolume && (() => p.setVolume(p.volume.peek() + 0.05)), ArrowDown: canSetVolume && (() => p.setVolume(p.volume.peek() - 0.05)),
        c: p.tracks.peek().length > 0 && (() => toggleSubtitles(p)), '<': () => p.setRate(nextSpeed(p.rate.peek(), -1)), '>': () => p.setRate(nextSpeed(p.rate.peek(), 1)),
      }
      const act = /^\d$/.test(e.key) ? () => p.seek(Number(e.key) / 10 * p.duration.peek()) : does[e.key.length === 1 ? e.key.toLowerCase() : e.key]
      if (!act) return
      e.preventDefault()
      act()
      wake()
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  }, [own, onNext])

  const onControls = (e: Event) => !!(e.target as Element).closest('.pc')
  const click = (e: MouseEvent) => { if (!onControls(e) && !menuWasOpen.current) { p.toggle(); wake() } }
  // A tap shows or hides the controls; two on a side jump, and more taps jump on.
  const touch = (e: TouchEvent) => {
    if (onControls(e)) return
    e.preventDefault() // no click after it
    if (menuWasOpen.current) return
    const x = e.changedTouches[0]?.clientX ?? 0, r = root.current!.getBoundingClientRect(), way = x < r.left + r.width / 3 ? -10 : x > r.right - r.width / 3 ? 10 : 0
    const last = taps.current, again = Date.now() - last.at < DOUBLE_TAP && Math.abs(x - last.x) < 60 && way !== 0
    const sum = again ? (Math.sign(last.sum) === Math.sign(way) ? last.sum : 0) + way : 0
    taps.current = { at: Date.now(), x, sum }
    if (again) { p.skip(way); setTapped(sum); wake() } else if (idle || !p.playing.peek()) wake(); else { clearTimeout(hide.current); setIdle(true) }
  }
  const mine = own ? { onPointerDownCapture: () => { menuWasOpen.current = menuOpen() }, onPointerMove: (e: PointerEvent) => { if (e.pointerType === 'mouse') wake() }, onFocusIn: wake, onClick: click, onDblClick: (e: MouseEvent) => { if (!onControls(e)) full.toggle() }, onTouchEnd: touch } : {}
  return (
    <div ref={root} class={`player ${own ? '' : 'native'} ${idle && playing ? 'idle' : ''} ${full.pseudo.value ? 'pseudo' : ''} sub-${s.subtitle_size ?? 'medium'} sub-bg-${s.subtitle_bg ?? 'semi'}`} style={{ '--above': `${full.above.value}px` }} {...mine}>
      {picture}
      {own && p.lines.value.length > 0 && <div class="subs">{p.lines.value.map(l => <span key={l}>{l}</span>)}</div>}
      {p.waiting.value && <div class="busy-at" role="status"><span class="sr">Loading the video</span><i /></div>}
      {tapped !== 0 && <div class={`tapped ${tapped < 0 ? 'back' : 'on'}`} aria-hidden="true"><Icon name={tapped < 0 ? ICONS.replay_10 : ICONS.forward_10} size={36} />{Math.abs(tapped)} s</div>}
      {own && <div class="edge" />}
      {own && <Middle p={p} />}
      {own && <Controls p={p} full={full} scrub={scrub} wake={wake} onNext={onNext} onPrev={onPrev} />}
      <Skipped p={p} />
      {p.broken.value && <Broken p={p} />}
      {p.ended.value && onNext && <Countdown key={p.id.value} next={next} go={onNext} onCancel={() => { p.ended.value = false }} />}
    </div>
  )
}

const toggleSubtitles = (p: Playback) => { const t = p.track.peek(); p.setSubtitles(t ? false : settings.peek().subtitle_lang || p.tracks.peek()[0]!.lang) }

function Control({ icon, label, keys, ...rest }: { icon: IconSource; label: string; keys?: string; class?: string; onClick?: () => void; 'aria-pressed'?: boolean; 'aria-haspopup'?: 'menu' | 'listbox'; 'aria-expanded'?: boolean }) {
  return <button {...rest} type="button" class={`pb ${rest.class ?? ''}`} aria-label={label} title={keys ? `${label} (${keys})` : label}><Icon name={icon} /></button>
}
const Clock = ({ p, scrub }: { p: Playback; scrub: { value: number | null } }) => <span class="clock">{clock(scrub.value ?? p.time.value)} <span>/ {clock(p.duration.value)}</span></span>

/** For fingers: large, in the middle of the picture. */
function Middle({ p }: { p: Playback }) {
  const playing = p.playing.value
  return (
    <div class="pc middle">
      <Control icon={ICONS.replay_10} label="Back 10 seconds" onClick={() => p.skip(-10)} />
      <Control class={`main-pb ${playing ? 'on' : ''}`} icon={playing ? ICONS.pause : 'play_arrow'} label={playing ? 'Pause' : 'Play'} onClick={p.toggle} />
      <Control icon={ICONS.forward_10} label="Forward 10 seconds" onClick={() => p.skip(10)} />
    </div>
  )
}

function Controls({ p, full, scrub, wake, onNext, onPrev }: Neighbours & { p: Playback; full: Fullscreen; scrub: Signal<number | null>; wake: () => void }) {
  const playing = p.playing.value, silent = p.muted.value || p.volume.value === 0, subs = p.tracks.value.length > 0
  return (
    <div class="pc controls">
      <SeekBar p={p} scrub={scrub} onUse={wake} />
      <div class="line">
        <Control class="main-pb" icon={playing ? ICONS.pause : 'play_arrow'} label={playing ? 'Pause' : 'Play'} keys="k" onClick={p.toggle} />
        {onPrev && <Control icon={ICONS.skip_previous} label="Previous video" onClick={onPrev} />}
        <Control class="wide jump" icon={ICONS.replay_10} label="Back 10 seconds" keys="j" onClick={() => p.skip(-10)} />
        <Control class="wide jump" icon={ICONS.forward_10} label="Forward 10 seconds" keys="l" onClick={() => p.skip(10)} />
        {onNext && <Control icon={ICONS.skip_next} label="Next video" keys="Shift+→" onClick={onNext} />}
        {canSetVolume && <span class="vol">
          <Control icon={silent ? ICONS.volume_off : ICONS.volume_up} label={silent ? 'Unmute' : 'Mute'} keys="m" onClick={p.toggleMute} />
          <input type="range" min="0" max="1" step="0.05" aria-label="Volume" value={silent ? 0 : p.volume.value} style={{ '--at': `${(silent ? 0 : p.volume.value) * 100}%` }} onInput={e => p.setVolume(Number(e.currentTarget.value))} />
        </span>}
        <Clock p={p} scrub={scrub} />
        <span class="gap" />
        {subs && (p.tracks.value.length > 1
          ? <Menu label="Subtitles" items={languages(p)} trigger={t => <Control {...t} class="wide" icon={ICONS.closed_caption} label="Subtitles" keys="c" aria-pressed={!!p.track.value} />} />
          : <Control class="wide" icon={ICONS.closed_caption} label="Subtitles" keys="c" aria-pressed={!!p.track.value} onClick={() => toggleSubtitles(p)} />)}
        <Menu label="Speed" items={speeds(p)} trigger={t => <button {...t} type="button" class="pb pill wide" aria-label={`Speed: ${speedLabel(p.rate.value)}`} title="Speed (< and >)">{p.rate.value}×</button>} />
        <Menu label="Quality" items={qualities(p)} trigger={t => <button {...t} type="button" class="pb pill wide" aria-label={`Quality: ${qualityLabel(p)}`} title="Quality">{qualityLabel(p)}</button>} />
        <Chapters p={p} />
        {p.canPip.value && <Control class="wide" icon={ICONS.picture_in_picture_alt} label="Picture in picture" onClick={p.pictureInPicture} />}
        <All p={p} />
        <Control icon={full.on.value ? ICONS.fullscreen_exit : ICONS.fullscreen} label={full.on.value ? 'Leave fullscreen' : 'Fullscreen'} keys="f" onClick={full.toggle} />
      </div>
    </div>
  )
}

const chapterItems = (p: Playback): MenuItem[] => p.chapters.value.map((c, i) => ({ label: `${clock(c.time)}  ${c.label}`, checked: i === p.chapter.value, onSelect: () => p.playFrom(c.time) }))
const Chapters = ({ p }: { p: Playback }) => p.chapters.value.length ? <Menu label="Chapters" items={chapterItems(p)} trigger={t => <Control {...t} class="wide" icon={ICONS.toc} label="Chapters" />} /> : null

/** Where the player is small, everything else is in one menu. */
function All({ p }: { p: Playback }) {
  const [view, setView] = useState<'' | 'Subtitles' | 'Speed' | 'Quality' | 'Chapters'>('')
  const lists = { Subtitles: languages, Speed: speeds, Quality: qualities, Chapters: chapterItems }
  const open = (name: keyof typeof lists, icon: IconSource, value = ''): MenuItem => ({ label: name, icon, value, stays: true, onSelect: () => setView(name) })
  const track = p.track.value
  const items: MenuItem[] = view ? [{ label: `Back from ${view.toLowerCase()}`, icon: 'arrow_back', stays: true, onSelect: () => setView('') }, ...lists[view](p)] : [
    ...(p.tracks.value.length ? [open('Subtitles', ICONS.closed_caption, track ? languageName(track.lang) : 'Off')] : []),
    open('Speed', ICONS.speed, speedLabel(p.rate.value)), open('Quality', ICONS.high_quality, qualityLabel(p)),
    ...(p.chapters.value.length ? [open('Chapters', ICONS.toc)] : []),
    ...(p.canPip.value ? [{ label: 'Picture in picture', icon: ICONS.picture_in_picture_alt, onSelect: p.pictureInPicture }] : []),
  ]
  return <Menu label={view || 'Video options'} items={items} onClose={() => setView('')} trigger={t => <Control {...t} class="small" icon="settings" label="Video options" />} />
}

function Skipped({ p }: { p: Playback }) {
  const s = p.sponsor.last.value
  useEffect(() => { if (!s) return; const t = setTimeout(() => { p.sponsor.last.value = null }, NOTICE_FOR); return () => clearTimeout(t) }, [s])
  return s && <div class="pc skipped" role="status"><span>Skipped: {(SPONSORS[s.category]?.[0] ?? s.category).toLowerCase()}</span><button type="button" onClick={p.undoSkip}>Undo</button></div>
}

/** The browser cannot play the file: the server can convert it. */
function Broken({ p }: { p: Playback }) {
  const smaller = qualitiesFor(p.height.value)[1] ?? QUALITIES[2]!
  return (
    <div class="pc over-all" role="alert"><p>This video could not be played. The browser may not support this file, or it is missing.</p>
      <div class="dlg-acts"><Button onClick={p.retry}>Try again</Button><Button kind="fill" onClick={() => p.setQuality(smaller[0])}>Convert to {smaller[1]}</Button></div></div>
  )
}

function Countdown({ next, go, onCancel }: { next: Video | undefined; go: () => void; onCancel: () => void }) {
  const [left, setLeft] = useState(() => Math.max(0, settings.peek().playlist_countdown ?? 5)), first = useRef<HTMLDivElement>(null)
  useEffect(() => { if (left <= 0) { go(); return } const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t) }, [left])
  if (left <= 0) return null
  return (
    <div class="pc over-all" ref={first} role="alertdialog" aria-label="Next video" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onCancel() } }}>
      <b class="left" aria-hidden="true">{left}</b><p>Next: {next ? titleFor(next) : 'the next video'}</p>
      <div class="dlg-acts"><Button onClick={onCancel}>Cancel</Button><Button kind="fill" onClick={go}>Play now</Button></div>
    </div>
  )
}
