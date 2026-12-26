import './theme/palettes.generated.css'
import './styles/motion.generated.css'
import './styles/base.css'
import './styles/ui.css'
import './styles/shell.css'
import { speak, start } from './lib/words'

// The words have to be there before anything else is read: many texts are put in place while that happens.
const language = start(), begin = () => import('./begin')
document.documentElement.lang = language
if (language === 'nl') void import('./words/nl').then(w => speak('nl', w.default, w.SERVER), () => { document.documentElement.lang = 'en' }).then(begin)
else void begin()
