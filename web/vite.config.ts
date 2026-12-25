import preact from '@preact/preset-vite'
import { defineConfig } from 'vitest/config'

const SERVER = process.env.UNTUBE_SERVER || 'http://localhost:3988'

export default defineConfig({
  plugins: [preact()],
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
