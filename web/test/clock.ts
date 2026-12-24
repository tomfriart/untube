import { afterEach, beforeEach, vi } from 'vitest'

/** For tests that read "4 days ago" or "today": it is always the afternoon of 24 December 2026. Only the date stands still, waiting goes on. */
export function sameDay() {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24, 15) }) })
  afterEach(() => { vi.useRealTimers() })
}
