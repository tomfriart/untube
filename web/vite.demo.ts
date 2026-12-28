/** Builds the demo: UnTube without a server, as plain files for any website. `UNTUBE_DEMO` is the folder with what e2e/demo/record.mjs made. */
import preact from '@preact/preset-vite'
import { cpSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { subtitles } from './demo/lines'

const MADE = process.env.UNTUBE_DEMO ?? 'demo/made', OUT = process.env.UNTUBE_DEMO_OUT ?? 'dist-demo'
/** The address of a background can not be changed on the way, as that of an <img> can. */
const BACKGROUND = /url\("\$\{([^{}]+)\}"\)/g, PAGES = ['pages/Watch.tsx', 'pages/Direct.tsx', 'pages/films/Playing.tsx']

const without: Plugin = {
  name: 'without-a-server',
  enforce: 'pre',
  resolveId(id, from) { return from?.includes('/src/') && /\/stream$/.test(id) ? resolve('demo/stream.ts') : null },
  transform(code, id) {
    if (!/\/src\/.+\.tsx$/.test(id)) return null
    const next = code.replace(BACKGROUND, 'url("${(window as unknown as { untubePlace: (a: string) => string }).untubePlace($1)}")')
    if (next === code && PAGES.some(p => id.endsWith(p))) throw new Error(`${id} has no background any more: look what it shows in the demo`)
    return next === code ? null : { code: next, map: null }
  },
  transformIndexHtml: {
    order: 'pre',
    handler: html => {
      const change = (from: string | RegExp, to: string) => { const next = html.replace(from, to); if (next === html) throw new Error(`index.html has no ${String(from)} any more`); html = next }
      change('src="/src/main.ts"', 'src="/demo/front.ts"')
      change('href="/icon.svg"', 'href="/public/icon.svg"')
      change('href="/apple-touch-icon.png"', 'href="/public/apple-touch-icon.png"')
      // Not an app to keep: it has no server, and forgets.
      change(/ *<link rel="manifest"[^>]*>\n/, '')
      change(/ *<meta name="mobile-web-app-capable"[^>]*>\n/, '')
      change('<title>UnTube</title>', '<title>UnTube, the demo</title>\n  <meta name="description" content="Try UnTube in your browser: the real app with a made-up library, without a server.">\n  <link rel="preload" as="fetch" crossorigin href="./data.json">')
      return html
    },
  },
  generateBundle() { for (const lang of ['en', 'nl'] as const) this.emitFile({ type: 'asset', fileName: `s/${lang}.vtt`, source: subtitles(lang) }) },
  closeBundle() { for (const what of ['data.json', 'p', 'c']) cpSync(resolve(MADE, what), resolve(OUT, what), { recursive: true }) },
}

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [without, preact()],
  build: { target: 'es2022', outDir: OUT, emptyOutDir: true, assetsInlineLimit: 0 },
})
