import { settings } from '../data/library'
import { me } from '../data/me'
import { Icon } from '../ui/Icon'
import { href } from './router'
import { msg } from '../lib/words'

/** Says that watching is not remembered now, and leads to the switch. */
export const Incognito = () => settings.value.incognito
  ? <a class="incognito" href={href({ page: 'settings', tab: me.value ? 'you' : 'appearance', at: 'incognito' })} title={msg`What you watch is not remembered`}><Icon name="visibility_off" size={20} /><span class="t1">{msg`Incognito`}</span></a> : null
