import { describe, expect, it } from 'vitest'
import { finishedDownloads, markGhost, withoutId } from '../utils'

const list = [{ id: 'a', file_path: 'a.mp4' }, { id: 'b', file_path: 'b.mp4' }]

describe('markGhost', () => {
  it('turns the video into a deleted (ghost) entry', () => {
    const next = markGhost(list, 'b')
    expect(next[1]).toEqual({ id: 'b', ghost: true, file_path: '' })
    expect(next[0]).toBe(list[0])
    expect(list[1].ghost).toBeUndefined()
  })
  it('returns the same list when the video is not in it', () => {
    expect(markGhost(list, 'zzz')).toBe(list)
  })
})

describe('withoutId', () => {
  it('drops the video', () => {
    expect(withoutId(list, 'a')).toEqual([list[1]])
  })
  it('returns the same list when the video is not in it', () => {
    expect(withoutId(list, 'zzz')).toBe(list)
  })
})

describe('finishedDownloads', () => {
  const dl = id => ({ id, status: 'downloading' })
  it('only videos not already listed are marked', () => {
    expect(finishedDownloads([dl('a'), dl('b'), dl('c')], [dl('b')], new Set(['c']))).toEqual(['a'])
  })
  it('nothing finished when there was nothing downloading', () => {
    expect(finishedDownloads([], [dl('a')], new Set())).toEqual([])
  })
})
