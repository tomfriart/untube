import preact from '@preact/preset-vite'
import { defineConfig, type Plugin } from 'vitest/config'

const SERVER = process.env.UNTUBE_SERVER || 'http://localhost:3988'

/** main.ts only looks which language it will be. What it asks for then is fetched along with it, and its styles are there before the first paint. */
const along: Plugin = {
  name: 'along',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      const all = Object.values(bundle ?? {}), seen = new Set<string>(), css = new Set<string>()
      const add = (file: string) => { const c = all.find(b => b.fileName === file); if (c?.type !== 'chunk' || seen.has(file)) return; seen.add(file); c.viteMetadata?.importedCss.forEach(f => css.add(f)); c.imports.forEach(add) }
      const begin = all.find(b => b.type === 'chunk' && !!b.facadeModuleId?.endsWith('/src/begin.tsx'))
      if (begin) add(begin.fileName)
      return [
        ...[...seen].filter(f => !html.includes(`/${f}"`)).map(f => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${f}` }, injectTo: 'head' as const })),
        ...[...css].filter(f => !html.includes(`/${f}"`)).map(f => ({ tag: 'link', attrs: { rel: 'stylesheet', crossorigin: true, href: `/${f}` }, injectTo: 'head' as const })),
      ]
    },
  },
}

export default defineConfig({
  plugins: [preact(), along],
  build: { target: 'es2022', manifest: true, assetsInlineLimit: 0 },
  // The colour library's own imports lack file endings, which Node refuses.
  ssr: { noExternal: ['@material/material-color-utilities'] },
  server: { proxy: { '/api': SERVER, '/media': SERVER } },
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
