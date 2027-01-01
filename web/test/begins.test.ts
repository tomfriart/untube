/** What fades or flies in stands at its beginning from the very first moment. Without that a browser can show it for one
    frame as it will be at the end: between the frame in which it is made and the one in which its time begins. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(f => f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [join(dir, f.name)] : [])
it('no picture of the end before the beginning', () => {
  const bare = files('src').flatMap(f => [...readFileSync(f, 'utf8').matchAll(/\.animate\((?:\{ opacity: (?:\[0, 1\]|shut \? \[0, 1\])|frames, \{ duration: still)[^\n]*/g)].map(m => m[0]).filter(l => !/fill: '(both|backwards)'/.test(l)).map(l => `${f}: ${l.slice(0, 60)}`))
  expect(bare).toEqual([])
})
