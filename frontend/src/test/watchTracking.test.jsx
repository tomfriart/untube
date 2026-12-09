import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useWatchTracking } from '../player/usePlayerMedia'

afterEach(() => vi.restoreAllMocks())

function setup(incognito) {
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => ({}) })
  const video = document.createElement('video')
  Object.defineProperty(video, 'currentTime', { configurable: true, writable: true, value: 42 })
  const setWp = vi.fn()
  renderHook(() => useWatchTracking({ video, cur: { id: 'v1', duration: 100 }, setWp, incognito }))
  return { video, setWp, fetchMock }
}

describe('useWatchTracking', () => {
  it('saves progress on pause normally', () => {
    const { video, setWp, fetchMock } = setup(false)
    video.dispatchEvent(new Event('pause'))
    expect(setWp).toHaveBeenCalled()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/progress/v1'))).toBe(true)
  })

  it('saves nothing in incognito mode', () => {
    const { video, setWp, fetchMock } = setup(true)
    video.dispatchEvent(new Event('pause'))
    video.dispatchEvent(new Event('ended'))
    expect(setWp).not.toHaveBeenCalled()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/api/progress'))).toBe(false)
  })
})
