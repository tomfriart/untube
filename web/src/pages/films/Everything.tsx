/** All films, all series, or all of a folder: what one wants to see of it, in which order, and the alphabet. */
import { useSignal } from '@preact/signals'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { useGet } from '../../data/get'
import { BY, choices, fits, KINDS, NONE, ORDERS, readFilter, SEEN, writeFilter, type Choice, type Filter, type Kind } from '../../films/filter'
import { asks, howMany, letterOf, order, placeFor, type Order, type Place, type Title } from '../../films/list'
import { back } from '../../films/back'
import { useSeen } from '../../films/seen'
import { phone } from '../../lib/screen'
import { PageHead } from '../../shell/PageHead'
import { go, href, keep, recall } from '../../shell/router'
import { titleOf } from '../../shell/titles'
import { Button, IconButton } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { Icon } from '../../ui/Icon'
import { Loaded } from '../../ui/Loaded'
import { Menu } from '../../ui/Menu'
import { MORE } from '../../ui/more'
import { radioKeys } from '../../ui/radio'
import { Search } from '../../ui/Search'
import { Select } from '../../ui/Select'
import { Poster } from './Cards'
import { Letters } from './Letters'
import { msg, NUMBERS } from '../../lib/words'

const nameOf = (all: readonly Choice[], value: string) => all.find(c => c.value === value)?.name ?? value

export function Everything({ at, query }: { at: Place; query: string }) {
  const got = useGet<Title[]>(`/api/films/titles?${asks(at)}`), all = got.data.value, f = useMemo(() => readFilter(query), [query]), [q, setQ] = useState(recall<string>('q') ?? ''), [open, setOpen] = useState<'' | 'find' | 'filter'>(q ? 'find' : '')
  useSeen(got)
  const shown = useMemo(() => order((all ?? []).filter(fits(f, q)), f.order), [all, f, q]), some = useMemo(() => choices(all ?? []), [all]), kind = all?.length && all.every(t => t.kind === 'series') ? 'series' : 'film'
  const set = (more: Partial<Filter>) => go({ ...at, all: writeFilter({ ...f, ...more }) }, { replace: true }), find = (text: string) => { keep('q', text); setQ(text) }
  const surprise = () => { const fresh = shown.filter(t => !t.seen && !t.begun), t = (fresh.length ? fresh : shown)[Math.floor(Math.random() * (fresh.length || shown.length))]; if (t) go({ ...placeFor(t), id: String(t.id) }) }
  const orders = ORDERS.filter(([o]) => o !== 'length' || kind === 'film'), many = all && howMany(shown, at)
  // What is chosen, in words: on a phone the buttons for it stand in a sheet.
  const chosen = [SEEN.find(([v]) => f.seen && v === f.seen)?.[1].toLowerCase(), ...KINDS.map(([k]) => f[k] && nameOf(some[k], f[k])), BY[f.order]].filter(Boolean)
  const search = <Search label={kind === 'series' ? msg`Find a series` : msg`Find a film`} value={q} onChange={find} wait={120} focus={phone.value && !q} />
  return (
    <div class="ci">
      <PageHead title={titleOf({ ...at, all: query })} class="ci-whole-head" lead={<IconButton icon="arrow_back" label={msg`Back`} onClick={() => back(at)} />} {...(!phone.value && many && { note: many })}>
        {phone.value ? <>
          <IconButton kind="soft" icon="search" label={kind === 'series' ? msg`Find a series` : msg`Find a film`} aria-expanded={open === 'find'} onClick={() => { if (open === 'find') find(''); setOpen(open === 'find' ? '' : 'find') }} />
          <IconButton kind="soft" icon={MORE.tune} label={msg`Filter and order`} onClick={() => setOpen('filter')} />
        </> : <Button icon={MORE.shuffle} disabled={!shown.length} onClick={surprise}>{msg`Surprise me`}</Button>}
      </PageHead>
      <Loaded got={got} what={msg`The list`}>{all => <>
        {phone.value ? <>{open === 'find' && search}<p class="mut ci-count" role="status">{[many, ...chosen].join(', ')}</p></>
          : <div class="ci-filter">
            <button type="button" class={`chip ${f.seen ? 'on' : ''}`} aria-pressed={!!f.seen} onClick={() => set({ seen: f.seen ? '' : 'no' })}>{SEEN.find(([v]) => v === (f.seen || 'no'))![1]}</button>
            {KINDS.map(([k, name, none]) => some[k].length > 0 && <Pick key={k} name={name} none={none} of={some[k]} value={f[k]} onChange={v => set({ [k]: v })} />)}
            <span class="ci-push" />{search}<Select label={msg`Order`} value={f.order} options={orders} onChange={(o: Order) => set({ order: o })} />
          </div>}
        {shown.length ? <Posters items={shown} letters={f.order === 'name'} length={f.order === 'length' || !!f.length} label={titleOf({ ...at, all: '' })} fresh={`${query} ${q}`} />
          : <p class="mut" role="status">{all.length ? msg`Nothing fits.` : msg`Nothing here yet.`} {all.length > 0 && <Button onClick={() => { find(''); go({ ...at, all: '' }, { replace: true }) }}>{msg`Show everything`}</Button>}</p>}
        {open === 'filter' && <Sheet f={f} all={all} q={q} at={at} some={some} orders={orders} onClose={() => setOpen('')} onDone={to => { setOpen(''); if (href({ ...at, all: writeFilter(to) }) !== location.hash) set(to) }} />}
      </>}</Loaded>
    </div>
  )
}

/** One of the filters on a computer: what is chosen stands on it. */
function Pick({ name, none, of, value, onChange }: { name: string; none: string; of: Choice[]; value: string; onChange: (v: string) => void }) {
  const now = value && nameOf(of, value)
  return <Menu label={name} items={[{ label: none, checked: !value, onSelect: () => onChange('') }, ...of.map(c => ({ label: c.name, value: c.many.toLocaleString(NUMBERS), checked: c.value === value, onSelect: () => onChange(c.value) }))]}
    trigger={p => <button {...p} type="button" class={`chip ${value ? 'on' : ''}`} aria-label={now ? `${name}: ${now}` : name}>{now || name}<Icon name="expand_more" size={20} /></button>} />
}

const FEW = 6
/** The same on a phone, from below: nothing changes until one says so. */
function Sheet({ f, all, q, at, some, orders, onClose, onDone }: { f: Filter; all: readonly Title[]; q: string; at: Place; some: Record<Kind, Choice[]>; orders: readonly (readonly [Order, string])[]; onClose: () => void; onDone: (f: Filter) => void }) {
  const [to, setTo] = useState(f), [more, setMore] = useState(false), fit = useMemo(() => all.filter(fits(to, q)), [all, to, q])
  const group = <T extends string>(name: string, value: T, options: readonly (readonly [T, string])[], set: (v: T) => void) => {
    const few = !more && name === 'Genre' && options.length > FEW + 1, on = few ? options.filter(([v], i) => i < FEW || v === value) : options, radio = radioKeys(on.map(o => o[0]), value, set)
    return <section key={name} class="ci-part"><h3 aria-hidden="true">{name}</h3><div class="ci-picks" role="radiogroup" aria-label={name}>{on.map(([v, text], i) => <button key={v} class="chip" {...radio(v, i)} onClick={() => set(v === value ? '' as T : v)}>{text}</button>)}{few && <button type="button" class="chip" onClick={() => setMore(true)}>{msg`More`}</button>}</div></section>
  }
  return (
    <Dialog open sheet title={msg`Filter and order`} onClose={onClose}>
      <IconButton class="ci-close" icon="close" label={msg`Close`} onClick={onClose} />
      {group(msg`Show`, to.seen, SEEN, seen => setTo({ ...to, seen }))}
      {KINDS.map(([k, name]) => some[k].length > 0 && group(name, to[k], some[k].map(c => [c.value, c.name] as const), v => setTo({ ...to, [k]: v })))}
      {group(msg`Order`, to.order, orders, o => setTo({ ...to, order: o || 'name' }))}
      <div class="ci-sheet-acts"><Button onClick={() => { setTo({ ...NONE }); setMore(false) }}>{msg`Clear`}</Button><Button kind="fill" disabled={!fit.length} onClick={() => onDone(to)}>{fit.length ? msg`Show ${howMany(fit, at)}` : msg`Nothing fits`}</Button></div>
    </Dialog>
  )
}

/** How far beyond the screen it is drawn, in pixels, and in how many rows at once that changes. */
const BEYOND = 900, STEP = 3
interface Size { cols: number; /** With the space under it. */ row: number }

/** Posters, of which only those near the screen are in the page: all rows have the same height. `fresh`: another list begins at the top. */
function Posters({ items, letters, length, label, fresh }: { items: readonly Title[]; letters: boolean; length: boolean; label: string; fresh: string }) {
  const ul = useRef<HTMLUListElement>(null), size = useRef<Size | null>(null), [part, setPart] = useState<readonly [number, number]>([0, 6 * STEP]), now = useSignal(''), jumped = useRef<{ letter: string; at: number } | null>(null)
  const first = useMemo(() => { const at = new Map<string, number>(); items.forEach((t, i) => { const l = letterOf(t); if (!at.has(l)) at.set(l, i) }); return at }, [items]), there = useMemo(() => new Set(first.keys()), [first])
  /** How far down the page its first row is. */
  const top = (page: Element) => ul.current!.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop
  const look = useCallback(() => {
    const e = ul.current, li = e?.firstElementChild, page = e?.closest('.page') ?? document.documentElement; if (!e || !li) return
    const high = li.getBoundingClientRect().height, s = getComputedStyle(e)
    if (!high) { size.current = null; setPart([0, Infinity]); return } // nobody can say how high: all of it
    const { cols, row } = size.current = { cols: s.gridTemplateColumns.split(' ').length, row: high + (parseFloat(s.rowGap) || 0) }, from = page.scrollTop - top(page)
    const a = Math.max(0, Math.floor((from - BEYOND) / row / STEP) * STEP), b = Math.ceil((from + page.clientHeight + BEYOND) / row / STEP) * STEP
    setPart(p => p[0] === a && p[1] === b ? p : [a, b])
    if (jumped.current && Math.abs(jumped.current.at - page.scrollTop) > 2) jumped.current = null
    // The one a finger went to, also when it stands in the middle of a row; otherwise that of the first row that is mostly there.
    now.value = jumped.current?.letter ?? letterOf(items[Math.min(items.length - 1, Math.max(0, Math.round(from / row)) * cols)]!)
  }, [items])
  useLayoutEffect(() => {
    const page = ul.current!.closest('.page') ?? document.documentElement, sizes = 'ResizeObserver' in window ? new ResizeObserver(look) : null
    page.addEventListener('scroll', look, { passive: true }); sizes?.observe(ul.current!); look()
    return () => { page.removeEventListener('scroll', look); sizes?.disconnect() }
  }, [look])
  // The letters stay where they are from the start: a page that moves must not move them away from under a finger.
  useLayoutEffect(() => { const e = ul.current!; e.parentElement!.style.setProperty('--az', `${Math.round(top(e.closest('.page') ?? document.documentElement))}px`) })
  const was = useRef(fresh)
  useLayoutEffect(() => { if (was.current === fresh) return; was.current = fresh; (ul.current!.closest('.page') ?? document.documentElement).scrollTop = 0; look() }, [fresh])
  const jump = (letter: string) => {
    const page = ul.current!.closest('.page') ?? document.documentElement, i = first.get(letter); if (i === undefined) return
    if (size.current) page.scrollTop = Math.max(0, top(page) + Math.floor(i / size.current.cols) * size.current.row - 12); else ul.current!.children[i]?.scrollIntoView?.()
    jumped.current = { letter, at: page.scrollTop }; now.value = letter
    if (size.current) look()
  }
  const { cols, row } = size.current ?? { cols: 1, row: 0 }, rows = Math.ceil(items.length / cols), a = Math.min(part[0], Math.max(0, rows - 1)), b = Math.min(part[1], rows)
  return (
    <div class={letters ? 'ci-with' : ''}>
      <ul class="ci-grid ci-many" ref={ul} aria-label={label} style={{ paddingTop: `${a * row}px`, paddingBottom: `${(rows - b) * row}px` }}>
        {items.slice(a * cols, size.current ? b * cols : part[1] === Infinity ? undefined : 60).map((t, i) => <li key={t.id} aria-setsize={items.length} aria-posinset={a * cols + i + 1}><Poster t={t} length={length} /></li>)}
      </ul>
      {letters && <Letters there={there} now={now} go={jump} />}
    </div>
  )
}
