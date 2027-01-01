import { render } from 'preact'
import { App } from './app'
import { door, me } from './data/me'
import { startSync } from './data/sync'
import { startUpdates } from './data/update'
import { again } from './lib/again'
import { startSettling } from './lib/settle'
import { installShapes } from './lib/shapes'
import { startTurning } from './lib/turn'
import { startWhole } from './shell/whole'
import { initTheme } from './theme/theme'

const themed = initTheme(!!door.peek())
// index.html began with the sky of a child, who is not here after all.
if (door.peek() || me.peek()?.role !== 'child') document.documentElement.style.background = ''
installShapes()
startSync()
startUpdates()
startSettling()
startTurning()
startWhole()
again()
// Two fingers on an iPhone, which looks at neither index.html nor touch-action for it.
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false })
const show = () => { render(<App />, document.getElementById('app')!); if (document.getElementById('curtain')) void import('./shell/curtain').then(c => c.raise()) }
if (themed) void themed.then(show); else show()

// Only works over https or on localhost; without it there is no offline start.
if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch(() => {})
