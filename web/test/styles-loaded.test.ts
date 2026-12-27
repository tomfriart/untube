/** A page that is opened first of all has only the style files that it, or the frame of the app, asks for itself. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { expect, it } from 'vitest'

const all = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? all(join(dir, e.name)) : [join(dir, e.name)])
const text = new Map(all('src').filter(f => /\.(tsx?|css)$/.test(f)).map(f => [f, readFileSync(f, 'utf8')])), files = [...text.keys()]
const found = (from: string, to: string) => ['', '.tsx', '.ts'].map(end => join(dirname(from), to) + end).find(f => existsSync(f) && statSync(f).isFile())
const links = (how: RegExp) => new Map(files.map(f => [f, [...text.get(f)!.matchAll(how)].map(m => found(f, m[1]!)).filter(x => x !== undefined)]))
// Not "export const loadDoor = () => import('../door/Door')": that one comes later, or never.
const needs = links(/^(?:import|export|@import)\s(?!type\b|const\b)[^'"]*['"](\.[^'"]+)['"]/gm), opens = links(/import\(\s*['"](\.[^'"]+)['"]\s*\)/g)
/** Everything that comes with it. */
const along = (f: string, had = new Set<string>()) => { if (!had.has(f)) { had.add(f); for (const next of needs.get(f) ?? []) along(next, had) } return had }

/** Has its size from what it stands in; and is only shown in the games. */
const ELSEWHERE = ['drawing', 'g-grown']

it('every page brings the styles of what it shows', () => {
  const alone = new Map<string, Set<string>>(), says = new Map<string, Set<string>>()
  for (const f of files) if (f.endsWith('.css') && !f.includes('skins')) {
    const css = text.get(f)!.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{/g, ''); says.set(f, new Set())
    for (const [, list = ''] of css.matchAll(/([^{}]+)\{/g)) for (const s of list.split(/,(?![^(]*\))/)) {
      const one = /^\.([a-z][\w-]*)$/.exec(s.trim())?.[1]
      if (one) alone.set(one, (alone.get(one) ?? new Set()).add(f))
      for (const [, state] of s.matchAll(/[\w(]\.([a-z][\w-]*)/g)) says.get(f)!.add(state!) // ".btn.on": this one means something else by it
    }
  }
  const frame = along(join('src', 'app.tsx'), along(join('src', 'main.ts'))), pages = [...new Set([...opens.values()].flat())].filter(f => f.endsWith('.tsx')), parts = new Map(pages.map(p => [p, along(p)]))
  /** What is only opened from one other page has the styles of that one too. */
  const has = (p: string, deep = 0): string[] => { const by = pages.filter(o => o !== p && [...parts.get(o)!].some(f => opens.get(f)?.includes(p))); return [...parts.get(p)!, ...by.length === 1 && deep < 5 ? has(by[0]!, deep + 1) : frame].filter(f => f.endsWith('.css')) }
  expect(frame.size).toBeGreaterThan(20); expect(pages.length).toBeGreaterThan(5)
  const missing = pages.flatMap(p => { const css = has(p); return [...parts.get(p)!].filter(f => f.endsWith('.tsx')).flatMap(f => [...text.get(f)!.matchAll(/class(?:="([^"]+)"|=\{`([^`$]+))/g)].flatMap(m => (m[1] ?? m[2])!.trim().split(/\s+/))
    .filter(c => alone.has(c) && !ELSEWHERE.includes(c) && !css.some(s => alone.get(c)!.has(s) || says.get(s)?.has(c))).map(c => `${p}: ${c} in ${f} needs ${[...alone.get(c)!].join(' or ')}`)) })
  expect([...new Set(missing)]).toEqual([])
})
