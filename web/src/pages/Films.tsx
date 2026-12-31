/** Cinema: films and series from folders of the server, for admins and for whom they let in. */
import { isPlace } from '../shell/router'
import type { Page } from '../shell/pages'
import { Everything } from './films/Everything'
import { One } from './films/Playing'
import { Shelves } from './films/Shelves'
import { TitlePage } from './films/TitlePage'
import './films/films.css'

export const Films: Page = ({ route: r }) => {
  if (!isPlace(r)) return <Shelves at={{ page: 'cinema' }} />
  const at = r.page === 'folder' ? { page: r.page, folder: r.folder } : { page: r.page }
  if (r.all !== undefined) return <Everything at={at} query={r.all} />
  return !r.id ? <Shelves at={at} /> : /^\d+$/.test(r.id) ? <TitlePage key={r.id} id={r.id} at={at} /> : <One id={r.id} at={at} start={!!r.start} mix={r.mix} />
}
