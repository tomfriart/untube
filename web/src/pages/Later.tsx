import { useVideos } from '../data/list'
import type { Page } from '../shell/pages'
import { Empty } from '../ui/Empty'
import { ListPage } from '../video/ListPage'

export const Later: Page = () => (
  <ListPage title="Watch Later" list={useVideos({ list: 'later' })} place="later" empty={<Empty icon="schedule" title="Nothing saved for later" text="Choose Watch later in the menu of a video and it waits for you here." />} />
)
