import { writeFileSync } from 'node:fs'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
const { cssFor, swatchesFor } = await vite.ssrLoadModule('/src/theme/scheme.ts')
writeFileSync('src/theme/palettes.generated.css', cssFor())
writeFileSync('src/theme/swatches.generated.ts', swatchesFor())
const { motionCss } = await vite.ssrLoadModule('/src/lib/spring.ts')
writeFileSync('src/styles/motion.generated.css', motionCss())
await vite.close()
