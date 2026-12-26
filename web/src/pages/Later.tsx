import { useVideos } from '../data/list'
import type { Page } from '../shell/pages'
import { Empty } from '../ui/Empty'
import { ListPage } from '../video/ListPage'
import { msg } from '../lib/words'

export const Later: Page = () => (
  <ListPage title={msg`Watch Later`} list={useVideos({ list: 'later' })} place="later" empty={<Empty icon="schedule" title={msg`Nothing saved for later`} text={msg`Choose Watch later in the menu of a video and it waits for you here.`} />} />
)
