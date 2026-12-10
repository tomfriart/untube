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

describe('leaving the player', () => {
  it('saves the final position, then reports it once the save has finished', async () => {
    let finishSave
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(url =>
      String(url).includes('/api/progress/v1')
        ? new Promise(resolve => { finishSave = () => resolve({ ok: true, json: async () => ({}) }) })
        : Promise.resolve({ ok: true, json: async () => ({}) }))
    const video = document.createElement('video')
    Object.defineProperty(video, 'currentTime', { configurable: true, writable: true, value: 42 })
    const setWp = vi.fn()
    const onSaved = vi.fn()
    const { rerender } = renderHook(props => useWatchTracking(props), {
      initialProps: { video, cur: { id: 'v1', duration: 100 }, setWp, onSaved },
    })

    // Navigating away detaches the video element.
    rerender({ video: null, cur: { id: 'v1', duration: 100 }, setWp, onSaved })

    const save = fetchMock.mock.calls.find(([url]) => String(url).includes('/api/progress/v1'))
    expect(save).toBeTruthy()
    expect(JSON.parse(save[1].body)).toEqual({ time: 42 })
    expect(setWp).toHaveBeenCalled()
    const update = setWp.mock.calls.at(-1)[0]
    expect(update({})).toEqual({ v1: 42 })
    expect(onSaved).not.toHaveBeenCalled()

    finishSave()
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
  })
})
