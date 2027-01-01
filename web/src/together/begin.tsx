/** Where the page of a guest starts, in place of the app: main.ts chooses by the address. */
import { render } from 'preact'
import { keepNothing } from '../data/library'
import { again } from '../lib/again'
import { startSettling } from '../lib/settle'
import { installShapes } from '../lib/shapes'
import { startTurning } from '../lib/turn'
import { initTheme } from '../theme/theme'
import { Guest } from './Guest'

keepNothing()
const themed = initTheme(true)
installShapes()
startSettling()
startTurning()
again()
// Two fingers on an iPhone, as in begin.tsx.
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false })
const show = () => render(<Guest code={location.pathname.split('/')[2]!} />, document.getElementById('app')!)
if (themed) void themed.then(show); else show()
