/** The rocket of the shapes, on every screen. */
import { describe, expect, it } from 'vitest'
import { sides } from '../src/games/lay'
import { lay } from '../src/games/PlayShapes'

const SCREENS = { pad: [1180, 720], 'pad-up': [820, 1080], phone: [390, 744], 'phone with bars': [390, 600], sideways: [844, 320], small: [360, 560], 'small, sideways': [640, 290] } as const

describe('the rocket', () => {
  for (const [name, [w, h]] of Object.entries(SCREENS)) it(`stands with its nose up on a ${name}, and a finger can hit every hole`, () => {
    const [half] = sides({ w, h }, w > h ? .58 : .56)
    for (let n = 4; n <= 30; n++) {
      const { board, slim, in_ } = lay(half, n), at = Array.from({ length: n }, (_, i) => in_.at(i)), r = in_.size / 2
      expect(board.w, `${n}`).toBeLessThanOrEqual(board.h * (n < 16 ? 1.13 : 1.51)); if (!name.startsWith('small')) expect(slim, `${n}`).toBeGreaterThan(.39); expect(in_.size, `${n}`).toBeGreaterThan(39.9)
      expect(board.x).toBeGreaterThanOrEqual(half.x - .1); expect(board.x + board.w).toBeLessThanOrEqual(half.x + half.w + .1); expect(board.y + board.h).toBeLessThanOrEqual(half.y + half.h + .1)
      for (const p of at) { expect(p.x - r).toBeGreaterThan(board.x); expect(p.x + r).toBeLessThan(board.x + board.w); expect(p.y - r).toBeGreaterThan(board.y); expect(p.y + r).toBeLessThan(board.y + board.h) }
    }
  })
})
