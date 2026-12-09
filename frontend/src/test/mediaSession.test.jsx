import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useMediaSession } from '../player/useMediaSession'

// jsdom has no Media Session; this mirrors the browser API the hook uses.
let session
let handlers

beforeEach(() => {
  handlers = {}
  session = {
    metadata: null,
    playbackState: 'none',
    setActionHandler: vi.fn((action, fn) => {
      if (fn) handlers[action] = fn
      else delete handlers[action]
    }),
    setPositionState: vi.fn(),
  }
  Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: session })
  globalThis.MediaMetadata = class {
    constructor(init) { Object.assign(this, init) }
  }
})

afterEach(() => {
  delete navigator.mediaSession
  delete globalThis.MediaMetadata
})

function videoElement({ duration = 600, currentTime = 0, playbackRate = 1 } = {}) {
  const video = document.createElement('video')
  Object.defineProperty(video, 'duration', { configurable: true, writable: true, value: duration })
  Object.defineProperty(video, 'currentTime', { configurable: true, writable: true, value: currentTime })
  Object.defineProperty(video, 'playbackRate', { configurable: true, writable: true, value: playbackRate })
  video.play = vi.fn(() => Promise.resolve())
  video.pause = vi.fn()
  return video
}

const cur = {
  id: 'abc123', title: 'A video', channel_name: 'A channel',
  thumbnail: 'https://i.ytimg.com/vi/abc123/hqdefault.jpg',
}

describe('useMediaSession', () => {
  it('shows the video on the lock screen', () => {
    renderHook(() => useMediaSession({ video: videoElement(), cur }))
    expect(session.metadata.title).toBe('A video')
    expect(session.metadata.artist).toBe('A channel')
    // Through the thumbnail proxy, as an absolute URL the OS can load.
    expect(session.metadata.artwork).toEqual([
      { src: 'http://localhost:3000/api/thumb?url=https%3A%2F%2Fi.ytimg.com%2Fvi%2Fabc123%2Fhqdefault.jpg' },
    ])
  })

  it('plays and pauses from the lock screen', () => {
    const video = videoElement()
    renderHook(() => useMediaSession({ video, cur }))
    handlers.play()
    expect(video.play).toHaveBeenCalledTimes(1)
    handlers.pause()
    expect(video.pause).toHaveBeenCalledTimes(1)
  })

  it('seeks from the lock screen, staying inside the video', () => {
    const video = videoElement({ duration: 600, currentTime: 100 })
    renderHook(() => useMediaSession({ video, cur }))
    handlers.seekforward({ seekOffset: 30 })
    expect(video.currentTime).toBe(130)
    handlers.seekbackward({})
    expect(video.currentTime).toBe(120)
    handlers.seekto({ seekTime: 42 })
    expect(video.currentTime).toBe(42)
    handlers.seekbackward({ seekOffset: 100 })
    expect(video.currentTime).toBe(0)
    handlers.seekforward({ seekOffset: 10_000 })
    expect(video.currentTime).toBe(600)
  })

  it('offers next and previous only when there is a video to go to', () => {
    const onNext = vi.fn()
    renderHook(() => useMediaSession({ video: videoElement(), cur, onNext, onPrev: null }))
    expect(handlers.previoustrack).toBeUndefined()
    handlers.nexttrack()
    expect(onNext).toHaveBeenCalledTimes(1)
  })

  it('reports playing, paused and the position', () => {
    const video = videoElement({ duration: 600, currentTime: 30, playbackRate: 1.5 })
    renderHook(() => useMediaSession({ video, cur }))
    video.dispatchEvent(new Event('play'))
    expect(session.playbackState).toBe('playing')
    expect(session.setPositionState).toHaveBeenLastCalledWith({ duration: 600, playbackRate: 1.5, position: 30 })
    video.dispatchEvent(new Event('pause'))
    expect(session.playbackState).toBe('paused')
  })

  it('reports no position while the duration is unknown', () => {
    const video = videoElement({ duration: NaN })
    renderHook(() => useMediaSession({ video, cur }))
    video.dispatchEvent(new Event('loadedmetadata'))
    video.dispatchEvent(new Event('play'))
    expect(session.setPositionState).not.toHaveBeenCalled()
  })

  it('clears the lock screen when the player closes', () => {
    const { unmount } = renderHook(() => useMediaSession({ video: videoElement(), cur, onNext: vi.fn() }))
    unmount()
    expect(session.metadata).toBe(null)
    expect(session.playbackState).toBe('none')
    expect(handlers).toEqual({})
  })

  it('clears the lock screen when the video element goes away', () => {
    const { rerender } = renderHook(props => useMediaSession(props), { initialProps: { video: videoElement(), cur } })
    rerender({ video: null, cur })
    expect(session.metadata).toBe(null)
    expect(handlers).toEqual({})
  })

  it('does nothing in a browser without media session support', () => {
    delete navigator.mediaSession
    expect(() => renderHook(() => useMediaSession({ video: videoElement(), cur }))).not.toThrow()
  })
})
