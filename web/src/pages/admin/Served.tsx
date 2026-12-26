import { useSignalEffect } from '@preact/signals'
import type { ComponentChildren } from 'preact'
import { book } from '../../data/book'
import { useGet, useNews } from '../../data/get'
import type { Settings } from '../../data/types'
import { Loaded } from '../../ui/Loaded'
import { Book } from '../settings/fields'
import { msg } from '../../lib/words'

const server = book('/api/admin/settings')

/** Rows inside show and change the settings of the server, once those are there. */
export function Served({ children }: { children: ComponentChildren }) {
  const got = useGet<Partial<Settings>>('/api/admin/settings')
  useSignalEffect(() => { if (got.data.value) server.take(got.data.value) })
  useNews(got, 'settings')
  return <Loaded got={got} what={msg`The settings of the server`}>{() => server.values.value.check_interval !== undefined && <Book.Provider value={server}>{children}</Book.Provider>}</Loaded>
}
