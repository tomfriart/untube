import { render } from 'preact'
import { App } from './app'
import { door } from './data/me'
import { startSync } from './data/sync'
import { startUpdates } from './data/update'
import { startSettling } from './lib/settle'
import { installShapes } from './lib/shapes'
import './theme/palettes.generated.css'
import './styles/motion.generated.css'
import './styles/base.css'
import './styles/ui.css'
import './styles/shell.css'
import { initTheme } from './theme/theme'

const themed = initTheme(!!door.peek())
installShapes()
startSync()
startUpdates()
startSettling()
// Two fingers on an iPhone, which looks at neither index.html nor touch-action for it.
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false })
const show = () => { render(<App />, document.getElementById('app')!); if (document.getElementById('curtain')) void import('./shell/curtain').then(c => c.raise()) }
if (themed) void themed.then(show); else show()

// Only works over https or on localhost; without it there is no offline start.
if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch(() => {})
