import { LINE, sized } from '../../lib/images'
import { Icon } from '../../ui/Icon'
import './child.css'

/** The picture of a video; one that is missing leaves its frame empty. `plays`: a tap opens it. */
export const Still = ({ src, plays }: { src: string; plays?: boolean }) => <span class="pic still-pic"><img loading="lazy" src={sized(src, LINE)} alt="" decoding="async" onError={e => { e.currentTarget.style.visibility = 'hidden' }} />{plays && <span class="still-plays"><Icon name="play_arrow" size={22} /></span>}</span>
