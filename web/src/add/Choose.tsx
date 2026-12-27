import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { msg } from '../lib/words'
import { adding } from './AddButton'
import boat from './examples/boat.svg'
import city from './examples/city.svg'
import depot from './examples/depot.svg'
import train from './examples/train.svg'
import './add.css'

/** A channel and a video that do not exist. Names and addresses are the same in every language. */
const MADE_UP = { name: 'Slow Rails', at: '@slowrails', link: 'youtube.com/watch?v=…', lasts: '12:04' }

/** What somebody wants to add: two big buttons, each with an example of what comes of it. */
export const Choose = () => (
  <Dialog open broad title={msg`What do you want to add?`} onClose={() => { adding.value = '' }}>
    <div class="add-ways" tabIndex={-1} data-first>
      <button type="button" class="add-way" onClick={() => { adding.value = 'channel' }}>
        <span class="add-art" aria-hidden="true">
          <span class="add-who"><img src={train} alt="" /><span><b>{MADE_UP.name}</b><span>{MADE_UP.at}</span></span></span>
          <span class="add-some"><img src={depot} alt="" /><img src={city} alt="" /><img src={train} alt="" /></span>
        </span>
        <strong>{msg`Channel`}</strong><span class="mut">{msg`Its new videos come by themselves.`}</span>
      </button>
      <button type="button" class="add-way" onClick={() => { adding.value = 'video' }}>
        <span class="add-art" aria-hidden="true">
          <span class="add-link"><Icon name="link" />{MADE_UP.link}</span>
          <span class="add-one"><img src={boat} alt="" /><Icon name="play_arrow" /><span>{MADE_UP.lasts}</span></span>
        </span>
        <strong>{msg`Video by URL`}</strong><span class="mut">{msg`One video, from its link.`}</span>
      </button>
    </div>
  </Dialog>
)
