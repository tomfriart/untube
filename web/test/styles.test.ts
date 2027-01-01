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

it('a state does not have the name of something another page draws', () => {
  const rules = files.filter(f => !themes.includes(f)).flatMap(f => [...readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{/g, '').matchAll(/([^{}]+)\{/g)].flatMap(m => m[1]!.split(/,(?![^(]*\))/)).map(s => ({ f, s: s.trim() })))
  const alone = new Map(rules.filter(r => !base(r.f) && /^\.[a-z][\w-]*$/.test(r.s)).map(r => [r.s.slice(1), r.f])), here = (f: string, c: string) => rules.some(r => r.f === f && new RegExp(`\\.${c}(?![\\w-])`).test(r.s))
  // ".today.over": what is said about ".over" somewhere else counts here too, once both pages were open.
  const clash = rules.flatMap(({ f, s }) => [...s.matchAll(/(?:\.[a-z][\w-]*){2,}/g)].flatMap(m => { const all = m[0].slice(1).split('.'); return all.slice(1).filter(c => alone.has(c) && alone.get(c) !== f && !here(alone.get(c)!, all[0]!)).map(c => `${f}: ${m[0]} is also ${alone.get(c)}`) }))
  expect([...new Set(clash)]).toEqual([])
})

it('the player covers the screen without a height that iPhones get wrong', () => { const css = readFileSync('src/player/player.css', 'utf8'), rule = /\.pseudo \{[^}]*\}/.exec(css)![0]; expect(rule).toContain('0px)) 0 0;'); expect(rule).not.toMatch(/\d(d|s|l)?v[hw]/) })

it('the picture on phones has no padding of its own: Safari would add it to the player', () => {
  const css = readFileSync('src/pages/watch/watch.css', 'utf8'), rules = [...css.matchAll(/\.stage \{[^}]*\}/g)].map(m => m[0]); expect(rules.length).toBeGreaterThan(1); for (const r of rules) expect(r).not.toMatch(/padding|content-box/)
})

it('no box to type in has letters so small that iOS zooms in', () => {
  const css = readFileSync('src/styles/ui.css', 'utf8'), rule = /@media \(pointer: coarse\) \{ ([^{]*)\{ font-size: 16px \} \}/.exec(css)?.[1] ?? ''; for (const s of ['.field', '.find input', '.step input']) expect(rule).toContain(s)
  // Every box in the app is one of these three, but for the two of the older look of Kids.
  const own = readFileSync('src/kids/older.css', 'utf8'); for (const s of ['.o-find input', '.telling input']) expect(own).toMatch(new RegExp(`\\.kids ${s.replace('.', '\\.')} \\{[^}]*font-size: 1\\.2143rem`))
  const all = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.tsx')).flatMap(f => readFileSync(join('src', f), 'utf8').match(/<(input|select|textarea)\b[^\n]*/g) ?? []).filter(t => !/type="(checkbox|radio|range|file|color)"/.test(t)); expect(all.length).toBeGreaterThan(10)
  expect(all.filter(t => !/class="field"/.test(t) && !/enterKeyHint="(search|send)"|role="(combobox|spinbutton)"/.test(t))).toEqual([])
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
  expect(themes.length).toBe(3) // Glass, Dot, and the colours of the videos, which all themes can have
  for (const f of themes) {
    const name = /(\w+)\.css$/.exec(f)![1], own = name === 'ground' ? ':root[data-ground]' : `:root[data-skin=${name}]`, all = outermost(readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')).filter(s => !/^@(font-face|keyframes)/.test(s))
    expect(all.length, f).toBeGreaterThan(3); expect(all.filter(s => !s.split(/,(?![^(]*\))/).every(x => x.trim().startsWith(own))), f).toEqual([])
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

it('the screens of a child wear no name that means something in the rest of the app', () => {
  // ".run" was the loading line of the app, so the pause button ran along with it.
  const bare = new Map(files.filter(base).flatMap(f => [...readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{/g, '').matchAll(/([^{}]+)\{/g)].flatMap(m => m[1]!.split(/,(?![^(]*\))/).map(s => s.trim())).filter(s => /^\.[a-z][\w-]*$/.test(s)).map(s => [s.slice(1), f] as const)))
  const worn = readdirSync('src/kids').filter(f => f.endsWith('.tsx')).flatMap(f => [...readFileSync(join('src/kids', f), 'utf8').matchAll(/class=(?:"([^"]*)"|\{`([^`]*)`\})/g)].flatMap(m => (m[1] ?? m[2]!).replace(/\$\{|\}|[?:'()]/g, ' ').split(/\s+/)).map(c => [f, c] as const))
  const shared = ['sr', 'lbl', 'bad', 'mut', 'field'] // meant to be the same everywhere
  // Nor one of the page in the colours of the videos: the bar below a film had the same, and lay behind it.
  const behind = [...readFileSync(join('src', 'skins', 'ground.css'), 'utf8').matchAll(/\.(ground[\w-]*)/g)].map(m => m[1]!); expect(behind).toContain('ground'); expect(worn.filter(([, c]) => behind.includes(c))).toEqual([])
  expect([...new Set(worn.filter(([, c]) => bare.has(c) && !shared.includes(c)).map(([f, c]) => `${f}: .${c} is also ${bare.get(c)}`))]).toEqual([])
})

// kids.css makes every button there a little smaller while it is pressed (0,3,1). What a finger works on has to stay as large as it is, or everything lies a bit further than one points.
it('what says that it stays as it is while it is pressed really does so', () => {
  const weak: string[] = [], where = [join('src', 'kids'), join('src', 'games')]
  expect(readFileSync(join('src', 'kids', 'kids.css'), 'utf8')).toContain('.kids button:active:not(:disabled) { transform: scale(')
  for (const file of files.filter(f => where.some(w => f.startsWith(w)))) for (const [, rule] of readFileSync(file, 'utf8').replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]*:active[^{}]*)\{\s*transform: none/g)) for (const one of rule!.split(',')) if (!/^\s*\.kids .*:active:not\(:disabled\)\s*$/.test(one)) weak.push(`${file.split('/').pop()}: ${one.trim()}`)
  expect(weak).toEqual([])
})

// Safari cuts off what a child with `translate` has outside of a parent with a filter: of a tool in the hand only a quarter was left. The shadow belongs to the child itself.
it('no shadow lies on something of which the inside is moved out', () => {
  const wrong: string[] = []
  for (const f of files) { const css = readFileSync(f, 'utf8').replace(/\/\*[^]*?\*\//g, ''), rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, on, body]) => [on!.trim(), body!] as const)
    for (const [on, body] of rules) if (/(^|[;\s])filter: drop-shadow/.test(body) && /^\.[\w-]+$/.test(on)) for (const [child, inner] of rules) if (child.startsWith(`${on} > `) && /(^|[;\s])translate: /.test(inner)) wrong.push(`${on}: ${child}`) }
  expect(wrong).toEqual([])
})

it('on a phone the player says how wide it is: in a column Safari takes its height from the text beside it, and a film stood between two black bars', () => {
  const css = readFileSync('src/pages/watch/watch.css', 'utf8'), phone = css.slice(css.indexOf('@media (max-width: 760px)')), rule = /\n  \.stage \{[^}]*\}/.exec(phone)![0], side = Number(/margin: \S+ -(\d+)px 0/.exec(rule)![1])
  expect(rule).toContain(`width: calc(100% + ${2 * side}px)`)
})
