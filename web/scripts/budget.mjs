// Fails the build when the first visit would load more than the limit.
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const LIMIT = 100
const files = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'))
const wanted = new Set()
const add = key => { const f = files[key]; if (wanted.has(f.file)) return; wanted.add(f.file); (f.css ?? []).forEach(c => wanted.add(c)); (f.imports ?? []).forEach(add) }
Object.keys(files).filter(k => files[k].isEntry || k === 'src/begin.tsx' || k === 'src/pages/Feed.tsx').forEach(add)
const total = [...wanted].filter(f => /\.(js|css)$/.test(f)).reduce((sum, f) => sum + gzipSync(readFileSync(`dist/${f}`)).length, 0) / 1024
console.log(`First load: ${total.toFixed(1)} KB of at most ${LIMIT} KB (compressed)`)
if (total > LIMIT) process.exit(1)
