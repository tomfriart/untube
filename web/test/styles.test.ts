/** Style files of pages stay loaded once a page was opened, so two of them must not
    style the same class: whichever comes last would win everywhere. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const files: string[] = []
const walk = (dir: string) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const path = join(dir, e.name); if (e.isDirectory()) walk(path); else if (e.name.endsWith('.css') && !e.name.includes('generated')) files.push(path) } }
walk('src')
/** Glass and Dot lie over the rest on purpose, so they have a rule of their own. */
const themes = files.filter(f => f.startsWith(join('src', 'skins')))
/** Always loaded, in this order. */
const base = (f: string) => f.startsWith(join('src', 'styles'))

it('no class is styled by two files', () => {
  const owners = new Map<string, Set<string>>(), users = new Map<string, Set<string>>()
  for (const f of files) {
    if (themes.includes(f)) continue
    const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{/g, '')
    for (const [, list = ''] of css.matchAll(/([^{}]+)\{/g)) for (const selector of list.split(/,(?![^(]*\))/)) {
      const classes = [...new Set([...selector.matchAll(/\.([a-z][\w-]*)/g)].map(m => m[1]!))]
      for (const c of classes) users.set(c, (users.get(c) ?? new Set()).add(base(f) ? 'styles' : f))
      if (classes.length === 1) owners.set(classes[0]!, (owners.get(classes[0]!) ?? new Set()).add(base(f) ? 'styles' : f))
    }
  }
  const clash = [...owners].filter(([name, by]) => by.size > 1 || (!by.has('styles') && users.get(name)!.has('styles')))
  expect(clash.map(([name]) => `${name}: ${[...users.get(name)!].join(' and ')}`)).toEqual([])
})

it('the player covers the screen without a height that iPhones get wrong', () => { const css = readFileSync('src/player/player.css', 'utf8'), rule = /\.pseudo \{[^}]*\}/.exec(css)![0]; expect(rule).toContain('0px)) 0 0;'); expect(rule).not.toMatch(/\d(d|s|l)?v[hw]/) })

it('the picture on phones has no padding of its own: Safari would add it to the player', () => {
  const css = readFileSync('src/pages/watch/watch.css', 'utf8'), rules = [...css.matchAll(/\.stage \{[^}]*\}/g)].map(m => m[0]); expect(rules.length).toBeGreaterThan(1); for (const r of rules) expect(r).not.toMatch(/padding|content-box/)
})

it('no box to type in has letters so small that iOS zooms in', () => {
  const css = readFileSync('src/styles/ui.css', 'utf8'), rule = /@media \(pointer: coarse\) \{ ([^{]*)\{ font-size: 16px \} \}/.exec(css)?.[1] ?? ''; for (const s of ['.field', '.find input', '.step input']) expect(rule).toContain(s)
  // Every box in the app is one of these three.
  const all = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.tsx')).flatMap(f => readFileSync(join('src', f), 'utf8').match(/<(input|select|textarea)\b[^\n]*/g) ?? []).filter(t => !/type="(checkbox|radio|range|file|color)"/.test(t)); expect(all.length).toBeGreaterThan(10)
  expect(all.filter(t => !/class="field"/.test(t) && !/enterKeyHint="search"|role="(combobox|spinbutton)"/.test(t))).toEqual([])
})

it('every window and list is the app\'s own, none the browser\'s', () => {
  const found = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(f => /\.tsx?$/.test(f)).flatMap(f => (readFileSync(join('src', f), 'utf8').match(/<select\b|type="(date|time|month|week|datetime-local|color|number)"|<datalist\b|window\.(alert|confirm|prompt)|(?<![\w.])(alert|prompt)\(/g) ?? []).map(m => f + ': ' + m)); expect(found).toEqual([])
})

/** What stands before each { of the outermost level, looking inside @media and the like. */
function outermost(css: string): string[] {
  const found: string[] = []; let depth = 0, start = 0, head = ''
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{' && depth++ === 0) { head = css.slice(start, i).trim(); start = i + 1 }
    if (css[i] === '}' && --depth === 0) { found.push(...(/^@(media|supports|container)/.test(head) ? outermost(css.slice(start, i)) : [head])); start = i + 1 }
  }
  expect(depth).toBe(0)
  return found
}
it('a theme only styles the app while it is the one chosen', () => {
  expect(themes.length).toBe(2)
  for (const f of themes) {
    const own = `:root[data-skin=${/(\w+)\.css$/.exec(f)![1]}]`, all = outermost(readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).filter(s => !/^@(font-face|keyframes)/.test(s))
    expect(all.length, f).toBeGreaterThan(5); expect(all.filter(s => !s.split(/,(?![^(]*\))/).every(x => x.trim().startsWith(own))), f).toEqual([])
  }
})

it('a theme gives its own variables names that the app does not use', () => {
  const names = (f: string) => [...readFileSync(f, 'utf8').matchAll(/[\s{;'"](--[a-z][\w-]*)'?:/g)].map(m => m[1])
  // The colours of the app are there to be set.
  const roles = new Set(names(join('src', 'theme', 'palettes.generated.css'))), app = new Set(files.filter(f => !themes.includes(f)).flatMap(names).filter(n => !roles.has(n)))
  expect(roles.size).toBeGreaterThan(10); expect(app.size).toBeGreaterThan(5)
  // --back is the track of a slider, set for one slider at a time.
  for (const f of themes) expect(names(f).filter(n => app.has(n) && n !== '--back'), f).toEqual([])
})
