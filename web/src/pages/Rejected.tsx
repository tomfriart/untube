import { useVideos } from '../data/list'
import type { Page } from '../shell/pages'
import { Empty } from '../ui/Empty'
import { ListPage } from '../video/ListPage'

export const Rejected: Page = () => (
  <ListPage title="Rejected" list={useVideos({ list: 'rejected' })} place="rejected" empty={<Empty icon="archive" title="No rejected videos" text="Videos you reject leave your feed and wait here, in case you change your mind." />} />
)
