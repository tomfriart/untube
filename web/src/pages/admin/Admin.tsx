import type { ComponentType } from 'preact'
import { useEffect, useLayoutEffect } from 'preact/hooks'
import { loaded } from '../../data/library'
import { rights } from '../../data/me'
import { phone } from '../../lib/screen'
import { PageHead } from '../../shell/PageHead'
import type { Page } from '../../shell/pages'
import { ADMIN_TABS, go, href, type AdminTab } from '../../shell/router'
import { homeOf } from '../settings/find'
import { Paged } from '../settings/Paged'
import { System as SystemPage } from '../settings/System'
import { Downloads as DownloadsPage } from './Downloads'
import { Films } from './Films'
import { OnePerson, People } from './People'
import { Requests } from './Requests'
import { Served } from './Served'
import { SignIn } from './SignIn'
import { Storage as StoragePage } from './Storage'
import './admin.css'
import { msg } from '../../lib/words'

const Storage = () => <Served><StoragePage /></Served>
const Downloads = () => <Served><DownloadsPage /></Served>
const FilmsPage = () => <div class="two"><div class="two-main"><Films /></div></div>
const System = () => <Served><SystemPage /></Served>
const PAGES: Record<Exclude<AdminTab, 'people'>, ComponentType> = { requests: Requests, storage: Storage, films: FilmsPage, downloads: Downloads, 'sign-in': SignIn, system: System }

/** What belongs to the server and to everybody. */
export const Admin: Page = ({ route }) => {
  const { admin } = rights(), wrong = !admin && loaded.value, tab = route.page === 'admin' ? route.tab : 'people', Tab = tab === 'people' ? null : PAGES[tab], at = route.page === 'admin' && !Tab ? route.at : undefined
  // A row that moved since: to where it is now.
  const home = homeOf(route, true, admin), moved = admin && href(home) !== href(route)
  useEffect(() => { if (wrong) go({ page: 'feed' }, { replace: true }) }, [wrong])
  useLayoutEffect(() => { if (moved) go(home, { replace: true }) })
  if (!admin) return <PageHead title={msg`Admin`} />
  if (at && phone.value) return <OnePerson at={at} />
  return <Paged title={msg`Admin`} tabs={ADMIN_TABS} tab={tab} to={tab => ({ page: 'admin', tab })} route={route} find={!phone.value}>{Tab ? <Tab /> : <People at={at} />}</Paged>
}
