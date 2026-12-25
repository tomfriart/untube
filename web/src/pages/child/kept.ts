import { signal } from '@preact/signals'
import { useEffect, useMemo } from 'preact/hooks'
import { book } from '../../data/book'
import { api } from '../../lib/api'
import type { Child } from './Child'

/** A child with the changes to it that are on their way to the server. Every address of a child answers with all of it. */
export function useKept(got: Child, reload: () => Promise<unknown>) {
  const at = `/api/children/${got.id}`, kept = useMemo(() => book<Child>(at, signal<Partial<Child>>(got)), [at])
  useEffect(() => { kept.take(got) }, [kept, got])
  return {
    at, child: { ...got, ...kept.values.value } as Child, take: kept.take,
    save: async (patch: Partial<Child>, send?: () => Promise<Child>) => { await kept.save(patch, false, send); void reload() },
    post: (what: string, json?: object) => () => api<Child>(`${at}/${what}`, { method: 'POST', ...(json && { json }) }),
  }
}
