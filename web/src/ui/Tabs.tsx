import { useLayoutEffect, useRef } from 'preact/hooks'

/** The parts of a page as links beside each other. On a phone they can be wider than the screen: the open one is in view. */
export function Tabs({ label, tabs }: { label: string; tabs: readonly { to: string; name: string; on: boolean }[] }) {
  const bar = useRef<HTMLElement>(null), open = tabs.find(t => t.on)?.to
  // Only the bar moves, and only for another tab: a page can draw this again at any time.
  useLayoutEffect(() => {
    const now = bar.current!.querySelector('[aria-current]'); if (!now) return
    const a = now.getBoundingClientRect(), b = bar.current!.getBoundingClientRect(); bar.current!.scrollLeft += a.left + a.width / 2 - (b.left + b.width / 2)
  }, [open])
  return <nav class="grp tabs" aria-label={label} ref={bar}>{tabs.map(t => <a key={t.to} href={t.to} aria-current={t.on ? 'page' : undefined}>{t.name}</a>)}</nav>
}
