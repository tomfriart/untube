import preact from '@preact/preset-vite'
import { defineConfig, type Plugin } from 'vitest/config'
import { guestPage } from './scripts/guest-page.ts'

const SERVER = process.env.UNTUBE_SERVER || 'http://localhost:3988'

type Built = Parameters<Extract<Plugin['generateBundle'], (...of: never[]) => unknown>>[1]
/** What a part needs at once: its files, and their styles. */
function needs(bundle: Built | undefined, ...parts: string[]) {
  const all = Object.values(bundle ?? {}), seen = new Set<string>(), css = new Set<string>()
  const add = (file: string) => { const c = all.find(b => b.fileName === file); if (c?.type !== 'chunk' || seen.has(file)) return; seen.add(file); c.viteMetadata?.importedCss.forEach(f => css.add(f)); c.imports.forEach(add) }
  for (const part of parts) { const from = all.find(b => b.type === 'chunk' && !!b.facadeModuleId?.endsWith(part)); if (from) add(from.fileName) }
  return { js: [...seen], css: [...css] }
}

/** main.ts only looks which language it will be. What it asks for then is fetched along with it, and its styles are there before the first paint. */
const along: Plugin = {
  name: 'along',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      const { js, css } = needs(bundle, '/src/begin.tsx')
      return [
        ...js.filter(f => !html.includes(`/${f}"`)).map(f => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${f}` }, injectTo: 'head' as const })),
        ...css.filter(f => !html.includes(`/${f}"`)).map(f => ({ tag: 'link', attrs: { rel: 'stylesheet', crossorigin: true, href: `/${f}` }, injectTo: 'head' as const })),
      ]
    },
  },
}

/** The page for whoever has a link to watch along. */
const together: Plugin = {
  name: 'together', apply: 'build', enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['index.html']
    if (page?.type !== 'asset') return this.error('There is no index.html to make together.html of')
    const { js, css } = needs(bundle, '/index.html', '/src/together/begin.tsx')
    this.emitFile({ type: 'asset', fileName: 'together.html', source: guestPage(String(page.source), js.filter(f => !String(page.source).includes(` src="/${f}"`)), css) })
  },
}

export default defineConfig({
  plugins: [preact(), along, together],
  // From one file to the next by the way between them, so that they also work under /together/.
  experimental: { renderBuiltUrl: (_, { hostType }) => hostType === 'html' ? undefined : { relative: true } },
  build: { target: 'es2022', manifest: true, assetsInlineLimit: 0 },
  // The colour library's own imports lack file endings, which Node refuses.
  ssr: { noExternal: ['@material/material-color-utilities'] },
  server: { proxy: { '/api': SERVER, '/media': SERVER, '^/together/[^/]+/.': SERVER } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './test/setup.ts',
    include: ['test/**/*.test.{ts,tsx}'],
    css: false,
    testTimeout: 20_000, // some play a whole level, on a computer that does more at once
    server: { deps: { inline: ['@material/material-color-utilities'] } },
  },
})
