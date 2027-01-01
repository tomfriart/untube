import './theme/palettes.generated.css'
import './styles/motion.generated.css'
import './styles/base.css'
import './styles/ui.css'
import './styles/shell.css'
import { openAnew } from './lib/unclosed'
import { speak, start } from './lib/words'

// The words have to be there before anything else is read: many texts are put in place while that happens.
// Whoever has a link to watch along gets a page of their own.
const language = start(), begin = () => location.pathname.startsWith('/together/') ? import('./together/begin') : import('./begin')
document.documentElement.lang = language
const say = () => { if (language === 'nl') void import('./words/nl').then(w => speak('nl', w.default, w.SERVER), () => { document.documentElement.lang = 'en' }).then(begin); else void begin() }, anew = openAnew()
if (anew) void anew.then(say, say); else say()
