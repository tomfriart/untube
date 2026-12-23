import './glass.css'
export { OUTLINES } from './outline'

// Only decoration: when it cannot be drawn, the theme works all the same.
import('./ground').then(g => g.startGround()).catch(() => {})
