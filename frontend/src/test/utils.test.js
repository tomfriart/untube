import { describe, expect, it, vi } from 'vitest'
import { daysLabel, fmtDur, fmtViews, jsonEq, latestOnly, parseTimestamps, shuffle, sponsorSettings, watchIdFromHash } from '../utils'

describe('utils', () => {
  it('formats durations', () => {
    expect(fmtDur(0)).toBe('')
    expect(fmtDur(65)).toBe('1:05')
    expect(fmtDur(3661)).toBe('1:01:01')
  })

  it('formats view counts', () => {
    expect(fmtViews(999)).toBe('999 views')
    expect(fmtViews(1500)).toBe('1.5K views')
    expect(fmtViews(2_400_000)).toBe('2.4M views')
  })

  it('labels day ranges', () => {
    expect(daysLabel(0)).toBe('No limit')
    expect(daysLabel(1)).toBe('1 day')
    expect(daysLabel(14)).toBe('14 days')
    expect(daysLabel(90)).toMatch(/months/)
  })

  it('compares JSON values', () => {
    expect(jsonEq({ a: 1 }, { a: 1 })).toBe(true)
    expect(jsonEq({ a: 1 }, { a: 2 })).toBe(false)
  })

  it('shuffles without losing items', () => {
    const source = [1, 2, 3, 4, 5]
    const result = shuffle(source)
    expect(result).toHaveLength(5)
    expect([...result].sort()).toEqual([...source].sort())
    expect(source).toEqual([1, 2, 3, 4, 5])
  })

  it('parses chapter timestamps', () => {
    const chapters = parseTimestamps('0:00 Intro\n1:02:03 Middle\n12:34 End')
    expect(chapters).toHaveLength(3)
    expect(chapters[0]).toMatchObject({ time: 0, label: 'Intro' })
    expect(chapters[1].time).toBe(3723)
  })

  it('normalizes SponsorBlock settings', () => {
    expect(sponsorSettings({
      sponsorblock_enabled: true,
      sponsorblock_categories: 'sponsor, intro, sponsor',
    })).toEqual({ enabled: true, categories: ['sponsor', 'intro'] })

    expect(sponsorSettings({
      skip_sponsors: false,
      sponsor_categories: ['sponsor', 'selfpromo'],
    })).toEqual({ enabled: false, categories: ['sponsor', 'selfpromo'] })

    expect(sponsorSettings({})).toEqual({
      enabled: false,
      categories: ['sponsor', 'selfpromo', 'interaction', 'intro', 'outro', 'music_offtopic'],
    })
  })

  it('reads the video id from a watch link', () => {
    expect(watchIdFromHash('#watch/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ')
    expect(watchIdFromHash('#watch/')).toBe('')
    expect(watchIdFromHash('#feed')).toBe('')
    expect(watchIdFromHash('#settings/watch/x')).toBe('')
    expect(watchIdFromHash('')).toBe('')
  })
})

describe('latestOnly', () => {
  it('ignores a slower, older result that arrives after a newer one', async () => {
    const pending = []
    const load = vi.fn(() => new Promise(resolve => pending.push(resolve)))
    const apply = vi.fn()
    const refresh = latestOnly(load, apply)

    const first = refresh()
    const second = refresh()
    pending[1]('new')
    await second
    pending[0]('old')
    await first

    expect(apply).toHaveBeenCalledTimes(1)
    expect(apply).toHaveBeenCalledWith('new')
  })

  it('does not apply a failed load', async () => {
    const apply = vi.fn()
    await latestOnly(async () => undefined, apply)()
    expect(apply).not.toHaveBeenCalled()
  })
})
