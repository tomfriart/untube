import type { ComponentType } from 'preact'
import type { Route } from './router'

export type Page = ComponentType<{ route: Route }>

/** Each page is fetched when it is first opened. */
export const PAGES: Record<Route['page'], () => Promise<Page>> = {
  browse: async () => (await import('../pages/Browse')).Browse,
  dashboard: async () => (await import('../pages/dashboard/Dashboard')).Dashboard,
  watch: async () => (await import('../pages/Watch')).Watch,
  youtube: async () => (await import('../pages/Direct')).Direct,
  together: async () => (await import('../pages/Along')).Along,
  cinema: async () => (await import('../pages/Films')).Films,
  films: async () => (await import('../pages/Films')).Films,
  series: async () => (await import('../pages/Films')).Films,
  folder: async () => (await import('../pages/Films')).Films,
  playlist: async () => (await import('../pages/Playlist')).Playlist,
  rejected: async () => (await import('../pages/Rejected')).Rejected,
  later: async () => (await import('../pages/Later')).Later,
  feed: async () => (await import('../pages/Feed')).Feed,
  settings: async () => (await import('../pages/settings/Settings')).Settings,
  admin: async () => (await import('../pages/admin/Admin')).Admin,
  child: async () => (await import('../pages/child/Child')).ChildPage,
  library: async () => (await import('../pages/Library')).Library,
}
