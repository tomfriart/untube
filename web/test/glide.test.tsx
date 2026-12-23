import { render, screen } from '@testing-library/preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Download } from '../src/data/types'
import { glide } from '../src/lib/glide'
import { DownloadCard } from '../src/video/DownloadCard'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })
/** What is shown in every frame of so many ms. */
const watch = (g: ReturnType<typeof glide>, ms: number) => { const all: number[] = []; for (let t = 0; t < ms; t += 16) { vi.advanceTimersByTime(16); all.push(g.at.value) } return all }
const steps = (all: number[], from: number) => all.map((v, i) => v - (i ? all[i - 1]! : from))

describe('a figure that glides', () => {
  it('takes about two seconds from nothing to all, without a jump', () => {
    const g = glide(0); g.to(100); const all = watch(g, 4000), there = all.findIndex(v => v === 100) * 16; expect(there).toBeGreaterThan(1800); expect(there).toBeLessThan(3000); expect(Math.max(...steps(all, 0))).toBeLessThan(1); expect(Math.min(...steps(all, 0))).toBeGreaterThanOrEqual(0)
  })
  it('moves evenly while an answer comes every second', () => {
    const g = glide(0), all: number[] = []; for (let n = 1; n <= 10; n++) { g.to(n * 5); all.push(...watch(g, 1000)) }
    const later = steps(all, 0).slice(120, 600); expect(Math.min(...later)).toBeGreaterThan(0.03); expect(Math.max(...later)).toBeLessThan(0.13); expect(all.at(-1)!).toBeGreaterThan(43)
  })
  it('stands still when it is there, and asks for no more frames', () => { const g = glide(0); g.to(10); watch(g, 3000); expect(g.at.value).toBe(10); expect(vi.getTimerCount()).toBe(0) })
  it('starts again lower without going backwards slowly', () => { const g = glide(80); g.to(5); expect(g.at.value).toBe(5); expect(vi.getTimerCount()).toBe(0) })
  it('jumps for those who want no motion', () => { vi.stubGlobal('matchMedia', () => ({ matches: true })); const g = glide(0); g.to(60); expect(g.at.value).toBe(60) })
})

describe('a download from start to end', () => {
  const d = (status: Download['status'], progress: number): Download => ({ id: 'd', title: 'Steam', channel_id: 'a', channel_name: 'Slow Rails', thumbnail: '', duration: 60, status, progress, speed: 0, eta: 0 })
  const ring = () => document.querySelector('.ring')!, number = () => document.querySelector('.pct b')?.textContent
  it('moves in every phase and says what happens', async () => {
    const r = render(<DownloadCard d={d('queued', 0)} />); expect(number()).toBeUndefined(); expect(ring()).toHaveAttribute('class', 'ring '); expect(ring().querySelector('path')).toHaveAttribute('opacity', '0')
    r.rerender(<DownloadCard d={d('starting', 0)} />); expect(number()).toBeUndefined(); expect(ring()).toHaveClass('asks'); expect(screen.getByText('Starting')).toBeInTheDocument()
    r.rerender(<DownloadCard d={d('downloading', 40)} />); await vi.advanceTimersByTimeAsync(3000); expect(number()).toBe('40%'); expect(ring()).not.toHaveClass('asks'); expect(ring().querySelector('path')!.getAttribute('stroke-dasharray')).toBe('40 100')
  })
  it('is not finishing up before the ring is full', async () => {
    const r = render(<DownloadCard d={d('downloading', 40)} />); r.rerender(<DownloadCard d={d('processing', 100)} />); await vi.advanceTimersByTimeAsync(300); expect(screen.getByText('Downloading')).toBeInTheDocument(); expect(ring()).not.toHaveClass('ends')
    await vi.advanceTimersByTimeAsync(3000); expect(screen.getByText('Finishing up')).toBeInTheDocument(); expect(ring()).toHaveClass('ends'); expect(number()).toBe('100%'); expect(ring()).toHaveAttribute('aria-valuenow', '100')
  })
})
