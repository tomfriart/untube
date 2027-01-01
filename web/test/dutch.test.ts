import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseAst } from 'vite'
import { describe, expect, it } from 'vitest'
import HERE, { SERVER } from '../src/words/nl'

interface Node { type: string; start: number; end: number; [key: string]: unknown }
const SRC = join(import.meta.dirname, '../src')
const code = (readdirSync(SRC, { recursive: true }) as string[]).filter(f => /\.tsx?$/.test(f) && !f.endsWith('.d.ts'))
/** What stands in the pages itself: outside msg`…`, words for people. The profile of a child has its own list. */
const OWN = /^(games|kids|words)\//, SAID = /^(label|title|text|note|none|placeholder|alt|heading|action|aria-label|aria-roledescription|aria-valuetext)$/
/** The same in every language: names, addresses, units and signs. */
const SAME = /^(https?:\/\/.*|[^A-Za-z]*|TMDB|PIN|HDR|UnTube|authentik|ntfy|GB|MB\/s|KB\/s|yt-dlp|Webhook|4K|OPML|auto|en|s|tag|cookies\.txt)$/

const keys = new Map<string, string>(), loose: string[] = []
for (const file of code) {
  const src = readFileSync(join(SRC, file), 'utf8'), pages = !OWN.test(file)
  const visit = (n: unknown, up: readonly Node[]): void => {
    if (Array.isArray(n)) { for (const x of n) visit(x, up); return }
    if (!n || typeof n !== 'object' || !('type' in n)) return
    const at = n as Node, p = up.at(-1), where = () => `${file}:${src.slice(0, at.start).split('\n').length}`
    if (at.type === 'TaggedTemplateExpression' && (at.tag as Node).name === 'msg') {
      const { quasis, expressions } = at.quasi as unknown as { quasis: { value: { cooked: string } }[]; expressions: unknown }
      keys.set(quasis.map((q, i) => (i ? `{${i - 1}}` : '') + q.value.cooked).join(''), where()); visit(expressions, [...up, at]); return
    }
    const own = at.type === 'JSXText' ? String(at.value) : at.type === 'Literal' && typeof at.value === 'string' && (p?.type === 'JSXAttribute' ? SAID.test(String((p.name as Node).name)) : p?.type === 'JSXExpressionContainer' && up.at(-2)?.type === 'JSXElement' || p?.type === 'Property' && p.value === at && SAID.test(String((p.key as Node).name))) ? String(at.value) : ''
    if (pages && own.trim() && !SAME.test(own.trim())) loose.push(`${where()} ${own.trim()}`)
    for (const k in at) if (k !== 'type') visit(at[k], [...up, at])
  }
  visit(parseAst(src, { lang: file.endsWith('x') ? 'tsx' : 'ts' }).body, [])
}
const holes = (s: string) => [...new Set(s.match(/\{\d\}/g))].sort().join()

describe('the Dutch of the pages', () => {
  it('is there for everything they say', () => { expect(keys.size).toBeGreaterThan(2000); expect([...keys].filter(([k]) => !Object.hasOwn(HERE, k)).map(([k, at]) => `${at} ${k}`)).toEqual([]) })
  it('has nothing in it that no page says', () => expect(Object.keys(HERE).filter(k => !keys.has(k))).toEqual([]))
  it('puts the same things in', () => expect(Object.entries(HERE).filter(([k, v]) => typeof v === 'string' && holes(k) !== holes(v)).map(([k, v]) => `${k} → ${String(v)}`)).toEqual([]))
  it('begins and ends with the same space, as parts of a sentence are put together', () => expect(Object.entries(HERE).filter(([k, v]) => typeof v === 'string' && !k.includes(' too') && (/^\s/.test(k) !== /^\s/.test(v) || /\s$/.test(k) !== /\s$/.test(v))).map(([k]) => k)).toEqual([]))
  it('begins with a capital where the English does: most of them stand alone on a button or in a row', () => expect(Object.entries(HERE).filter(([k, v]) => typeof v === 'string' && /^[A-Z]/.test(k) && /^[a-z]/.test(v) && !/^\w+\.(txt|csv) /.test(v)).map(([k, v]) => `${k} → ${String(v)}`)).toEqual([]))
  it('an empty bin is empty, and is not being emptied', () => expect(HERE.Empty).toBe('Leeg'))
  it('what the menu of the feed hides and shows is one sentence', () => { const say = HERE['{0} {1} videos'] as (...of: string[]) => string; expect([say(HERE.Show as string, 'gewist'), say(HERE.Hide as string, 'verwijderd')]).toEqual(['Gewiste video’s tonen', 'Verwijderde video’s verbergen']) })
  it('is asked for everywhere: no page has a text of its own', () => expect(loose).toEqual([]))
})

const PY = join(SRC, '../../backend'), python = readdirSync(PY).filter(f => f.endsWith('.py')).map(f => [f, readFileSync(join(PY, f), 'utf8')] as const), all = python.map(([, text]) => text).join('\n').replaceAll("\\'", "'")
/** Sentences that nobody reads on a page: for who runs the server or writes a program, or in the messages, which have their own list. */
const ELSEWHERE = /^(console|schema|move7|speaking|games|searching)\.py$/, INSIDE = /^(Set it \(or|\{0\} did not answer as such|This library was made|The library could not|UnTube test|Only \{|Finish the step|Nobody asks here|JSON object|Orphan deletion)/

it('puts no name in a text that may be without one', () => {
  // In English a word with nothing behind it is still right; in Dutch the name comes first.
  const found = code.flatMap(f => [...readFileSync(join(SRC, f), 'utf8').matchAll(/msg`[^`]*\$\{[^`]*`\.trim\(\)/g)].map(m => `${f}: ${m[0]}`))
  expect(found).toEqual([])
})

describe('the Dutch of the server', () => {
  it('has nothing in it that the server does not say', () => expect(Object.keys(SERVER).filter(k => k.split(/\{\d\}/).some(part => part.trim().length > 3 && !all.includes(part) && !all.includes(part.trim())))).toEqual([]))
  it('puts the same things in', () => expect(Object.entries(SERVER).filter(([k, v]) => typeof v === 'string' && holes(k) !== holes(v)).map(([k]) => k)).toEqual([]))
  it('is there for every sentence', () => {
    const missing: string[] = []
    for (const [file, text] of python) {
      if (ELSEWHERE.test(file)) continue
      for (const line of text.split('\n')) {
        if (/logger|_append_log|^\s*(#|""")|"""/.test(line)) continue
        for (const [, f, quote, said] of line.matchAll(/(?<![\w'"])(f?)(["'])((?:(?!\2)[^\\]|\\.)*)\2/g)) {
          let n = 0; const key = (f ? said!.replace(/\{[^{}]*\}/g, () => `{${n++}}`) : said!).replaceAll(`\\${quote}`, quote!)
          if (/^([A-Z{“]|a |an )[^<>=]* [^<>=]*[.]$/.test(key) && !INSIDE.test(key) && !Object.hasOwn(SERVER, key)) missing.push(`${file} ${key}`)
        }
      }
    }
    expect(missing).toEqual([])
  })
})
