import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { api } from '../../lib/api'
import { Button } from '../../ui/Button'
import { Section } from './Row'
import { msg } from '../../lib/words'

interface Line { i: number; ts: string; level: string; msg: string }
const EVERY = 2500, MOST = 500, NEAR = 24

interface Shown { key: string | number; time: string; text: string; tone: '' | 'bad' | 'mut' }
/** Lines with their time, the newest below. Follows the end, unless one is reading further up. */
export function LogList({ lines, label, small }: { lines: Shown[] | undefined; label: string; small?: boolean }) {
  const box = useRef<HTMLUListElement>(null), atEnd = useRef(true)
  useLayoutEffect(() => { const b = box.current; if (b && atEnd.current) b.scrollTop = b.scrollHeight }, [lines])
  return (
    <ul class={`log ${small ? 'log-brief' : ''}`} role="log" aria-label={label} tabIndex={0} ref={box} onScroll={e => { const b = e.currentTarget; atEnd.current = b.scrollHeight - b.scrollTop - b.clientHeight < NEAR }}>
      {lines?.map(l => <li key={l.key} class={l.tone}><time>{l.time}</time><span>{l.text}</span></li>)}
    </ul>
  )
}

/** What the server and yt-dlp write down, new lines at the end. */
export function Log() {
  const [lines, setLines] = useState<Line[] | null>(null), last = useRef(0)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>, busy = false
    const stop = new AbortController()
    const look = async () => {
      if (busy || document.visibilityState === 'hidden') return
      busy = true
      try {
        const more = await api<Line[]>(`/api/ytdlp/logs?since=${last.current}`, { signal: stop.signal })
        if (more.length) last.current = more.at(-1)!.i
        setLines(l => more.length || !l ? [...l ?? [], ...more].slice(-MOST) : l)
      } catch { last.current = 0 /* A server that was away counts from the start again. */ }
      busy = false
      if (!stop.signal.aborted) timer = setTimeout(look, EVERY)
    }
    const seen = () => { clearTimeout(timer); void look() }
    document.addEventListener('visibilitychange', seen)
    void look()
    return () => { clearTimeout(timer); stop.abort(); document.removeEventListener('visibilitychange', seen) }
  }, [])
  return (
    <Section name="log" acts={!!lines?.length && <Button icon="close" onClick={() => setLines([])}>{msg`Clear`}</Button>}>
      <LogList label={msg`Log`} lines={lines?.map(l => ({ key: `${l.i} ${l.ts}`, time: l.ts, text: l.msg, tone: /ERROR|CRITICAL/.test(l.level) ? 'bad' : l.level === 'DEBUG' ? 'mut' : '' }))} />
      {lines && !lines.length && <div class="opt"><p class="opt-text mut">{msg`Nothing has happened yet.`}</p></div>}
    </Section>
  )
}
