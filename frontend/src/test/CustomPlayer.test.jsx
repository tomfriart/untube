import { useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { CustomPlayer } from '../components/CustomPlayer'

// jsdom has no media playback: give <video> a writable clock and play state.
beforeAll(() => {
  // jsdom has no PointerEvent; without it fireEvent drops clientX/pointerType.
  if (!window.PointerEvent) {
    window.PointerEvent = class PointerEvent extends MouseEvent {
      constructor(type, init = {}) {
        super(type, init)
        this.pointerId = init.pointerId ?? 1
        this.pointerType = init.pointerType ?? "mouse"
      }
    }
  }
  const proto = window.HTMLMediaElement.prototype
  Object.defineProperty(proto, 'currentTime', {
    configurable: true,
    get() { return this._t || 0 },
    set(v) { this._t = v; this.seeks = (this.seeks || 0) + 1 },
  })
  Object.defineProperty(proto, 'duration', { configurable: true, get() { return 200 } })
  Object.defineProperty(proto, 'paused', { configurable: true, get() { return this._paused !== false } })
  proto.play = function () { this._paused = false; this.dispatchEvent(new Event('play')); return Promise.resolve() }
  proto.pause = function () { this._paused = true; this.dispatchEvent(new Event('pause')) }
  proto.load = () => {}
})

beforeEach(() => {
  // The seek bar is 100px wide starting at x=0, so clientX equals percent.
  vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect')
    .mockReturnValue({ left: 0, top: 0, width: 100, height: 10, right: 100, bottom: 10 })
})
afterEach(() => vi.restoreAllMocks())

const CUR = { id: 'vid1', duration: 200, file_path: 'a/b.mp4' }
const QUALITY = [{ v: 'original', l: 'Original' }, { v: '720', l: '720p' }]

function Harness({ playbackQ = 'original', ...props }) {
  const [video, setVideo] = useState(null)
  return (
    <CustomPlayer
      video={video} videoRef={setVideo} cur={CUR} chapters={[]} sponsorSegs={[]}
      settings={{}} playbackQ={playbackQ} qualityOpts={QUALITY} changeQuality={() => {}}
      isBuffering={false} pipSupported={false}
      {...props}
    />
  )
}

const getVideo = container => container.querySelector('video')
const seekBar = () => screen.getByRole('slider', { name: 'Seek' })
const pointer = (type, x) => fireEvent[type](seekBar(), { clientX: x, pointerId: 1, pointerType: 'touch', button: 0 })

describe('CustomPlayer', () => {
  it('seeks only once, on release, while playing a transcoded stream', () => {
    const { container } = render(<Harness playbackQ="720" />)
    const v = getVideo(container)
    fireEvent(v, new Event('durationchange'))
    v.seeks = 0
    pointer('pointerDown', 10)
    pointer('pointerMove', 30)
    pointer('pointerMove', 50)
    pointer('pointerMove', 70)
    expect(v.seeks).toBe(0)
    pointer('pointerUp', 70)
    expect(v.seeks).toBe(1)
    expect(v.currentTime).toBeCloseTo(140)
  })

  it('shows the time preview while dragging on touch', () => {
    const { container } = render(<Harness playbackQ="720" />)
    fireEvent(getVideo(container), new Event('durationchange'))
    pointer('pointerDown', 25)
    expect(container.querySelector('.cp-seek-tooltip')).toHaveTextContent('0:50')
    pointer('pointerUp', 25)
    expect(container.querySelector('.cp-seek-tooltip')).toBeNull()
  })

  it('throttles live seeking while dragging the original file', () => {
    const now = vi.spyOn(performance, 'now')
    const { container } = render(<Harness />)
    const v = getVideo(container)
    fireEvent(v, new Event('durationchange'))
    v.seeks = 0
    pointer('pointerDown', 10)
    now.mockReturnValue(1000); pointer('pointerMove', 20)
    now.mockReturnValue(1100); pointer('pointerMove', 30)
    now.mockReturnValue(1300); pointer('pointerMove', 40)
    expect(v.seeks).toBe(2)
    pointer('pointerUp', 40)
    expect(v.currentTime).toBeCloseTo(80)
  })

  it('supports keyboard seeking on the focused seek bar', () => {
    const { container } = render(<Harness />)
    const v = getVideo(container)
    fireEvent(v, new Event('durationchange'))
    fireEvent.keyDown(seekBar(), { key: 'End' })
    expect(v.currentTime).toBe(200)
    fireEvent.keyDown(seekBar(), { key: 'Home' })
    expect(v.currentTime).toBe(0)
    fireEvent.keyDown(seekBar(), { key: 'PageUp' })
    expect(v.currentTime).toBe(20)
    expect(seekBar()).toHaveAttribute('aria-valuetext', expect.stringContaining('of 3 minutes 20 seconds'))
  })

  it('toggles play when the video area is clicked', () => {
    const { container } = render(<Harness />)
    const v = getVideo(container)
    fireEvent.click(container.querySelector('.custom-player'))
    expect(v.paused).toBe(false)
    fireEvent.click(container.querySelector('.custom-player'))
    expect(v.paused).toBe(true)
  })

  it('mutes when the volume icon is clicked', () => {
    const { container } = render(<Harness />)
    const v = getVideo(container)
    fireEvent.click(screen.getByRole('button', { name: 'Mute' }))
    expect(v.muted).toBe(true)
    fireEvent(v, new Event('volumechange'))
    fireEvent.click(screen.getByRole('button', { name: 'Unmute' }))
    expect(v.muted).toBe(false)
  })

  it('renders chapters as buttons that seek', () => {
    const chapters = [
      { time: 0, label: 'Intro', display: '0:00' },
      { time: 90, label: 'Main part', display: '1:30' },
    ]
    const { container } = render(<Harness chapters={chapters} />)
    const v = getVideo(container)
    fireEvent(v, new Event('durationchange'))
    fireEvent.click(screen.getByRole('button', { name: 'Chapters' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Main part/ }))
    expect(v.currentTime).toBe(90)
  })

  it('lists subtitle languages and reports the chosen one', () => {
    const onLang = vi.fn()
    const onToggle = vi.fn()
    render(<Harness
      subtitleTracks={[{ lang: 'en', default: true, url: '/s/en' }, { lang: 'nl', url: '/s/nl' }]}
      onSubtitleLang={onLang} onSubsToggle={onToggle} />)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Subtitles/ }))
    expect(screen.getByRole('menuitemradio', { name: 'Off' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Dutch' }))
    expect(onLang).toHaveBeenCalledWith('nl')
    expect(onToggle).toHaveBeenCalledWith(true)
  })

  it('shows the SponsorBlock skip notice with Undo', () => {
    const onUndo = vi.fn()
    render(<Harness skipNotice={{ category: 'sponsor', start: 30, end: 60, at: 1 }}
      onUndoSkip={onUndo} onDismissSkip={() => {}} />)
    expect(screen.getByRole('status')).toHaveTextContent('Skipped sponsor')
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(onUndo).toHaveBeenCalled()
  })

  it('counts down to the next video and can be cancelled', () => {
    vi.useFakeTimers()
    try {
      const onNext = vi.fn()
      const { container } = render(<Harness onPlayNext={onNext} settings={{ playlist_countdown: 2 }} />)
      fireEvent(getVideo(container), new Event('ended'))
      expect(screen.getByText('Next video')).toBeInTheDocument()
      // One act() per tick so React re-renders and schedules the next one.
      for (let i = 0; i < 3; i++) act(() => { vi.advanceTimersByTime(1000) })
      expect(onNext).toHaveBeenCalledTimes(1)

      fireEvent(getVideo(container), new Event('ended'))
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      act(() => { vi.advanceTimersByTime(5000) })
      expect(onNext).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
