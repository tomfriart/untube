import { roof } from '../lib/roof'
import { ios } from '../lib/screen'
import { painted } from '../theme/theme'

/** What iOS takes the colour from that it paints behind the clock (shell.css). `of`: a colour of one's own, for a screen that lies over the rest.
    iOS looks again only when something is laid out anew, so there is a new element for every colour. */
export const Roof = ({ of = roof.value }: { of?: string | undefined }) => ios ? <div class="roof" key={`${painted.value} ${of}`} style={of ? { '--roof': of } : undefined} /> : null
