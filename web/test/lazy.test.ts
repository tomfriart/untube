import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const files = (readdirSync('src', { recursive: true }) as string[]).filter(f => f.endsWith('.tsx')), pictures = files.flatMap(f => [...readFileSync(join('src', f), 'utf8').matchAll(/<img\b[^]*?\/>/g)].map(m => ({ f, tag: m[0] })))
it('a picture says that it can wait before it says what it is: Safari, and Chrome after a refresh, load it at once otherwise', () => {
  const lazy = pictures.filter(p => /\sloading=/.test(p.tag)); expect(pictures.length).toBeGreaterThan(30); expect(lazy.length).toBeGreaterThan(12)
  expect(lazy.filter(p => p.tag.search(/\sloading=/) > p.tag.search(/\ssrc=/)).map(p => `${p.f}: ${p.tag.slice(0, 70)}`)).toEqual([])
})
