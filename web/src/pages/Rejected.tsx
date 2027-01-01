import { useVideos } from '../data/list'
import type { Page } from '../shell/pages'
import { back } from '../shell/PageHead'
import { Empty } from '../ui/Empty'
import { ListPage } from '../video/ListPage'
import { msg } from '../lib/words'

export const Rejected: Page = () => (
  <ListPage title={msg`Rejected`} lead={back({ page: 'library' })} list={useVideos({ list: 'rejected' })} place="rejected" empty={<Empty icon="archive" title={msg`No rejected videos`} text={msg`Videos you reject leave your feed and wait here, in case you change your mind.`} />} />
)
