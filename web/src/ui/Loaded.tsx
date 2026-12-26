import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import type { Got } from '../data/get'
import { askAgain } from '../lib/api'
import { Button } from './Button'
import { msg, NUMBERS } from '../lib/words'

/** Something the server is asked for: on its way, failed, or there. */
export function Loaded<T>({ got, what, children }: { got: Got<T>; what: string; children: (data: T) => ComponentChildren }) {
  const data = got.data.value
  if (data !== undefined) return <>{children(data)}</>
  if (got.state.value === 'failed') return <div class="opt"><p class="opt-text mut">{msg`${what} could not be loaded.`}</p><Button onClick={() => { askAgain(); void got.reload() }}>{msg`Try again`}</Button></div>
  return <div class="opt"><p class="wait mut" role="status">{msg`Loading`}</p></div>
}

/** The first part of a long list, and the rest when asked for. */
export function Some<T>({ all, first = 20, children }: { all: readonly T[]; first?: number; children: (item: T) => ComponentChildren }) {
  const [open, setOpen] = useState(false)
  return <>{(open ? all : all.slice(0, first)).map(children)}{!open && all.length > first && <div class="opt"><Button onClick={() => setOpen(true)}>{msg`Show all ${all.length.toLocaleString(NUMBERS)}`}</Button></div>}</>
}
