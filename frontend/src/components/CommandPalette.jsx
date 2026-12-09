import { useEffect, useMemo, useRef, useState } from 'react'
import { API, thumbUrl, fmtDur, apiFetch } from '../utils'
import { I } from '../icons'

const ACTIONS = [
  { id: 'dashboard', label: 'Go to Dashboard', hint: 'Overview', icon: <I.Grid />, key: 'dashboard' },
  { id: 'feed', label: 'Go to Feed', hint: 'Library', icon: <I.Home />, key: 'feed' },
  { id: 'watch-later', label: 'Watch Later', hint: 'Queue', icon: <I.Clock />, key: 'watch-later' },
  { id: 'rejected', label: 'Rejected Videos', hint: 'Archive', icon: <I.Archive />, key: 'rejected' },
  { id: 'settings', label: 'Open Settings', hint: 'Configuration', icon: <I.Settings />, key: 'settings' },
  { id: 'add-channel', label: 'Add Channel', hint: 'Action', icon: <I.Plus />, key: 'add-channel' },
  { id: 'one-off', label: 'Download a URL', hint: 'Action', icon: <I.Link />, key: 'one-off' },
  { id: 'check-now', label: 'Check channels now', hint: 'Action', icon: <I.Refresh />, key: 'check-now' },
]

export function CommandPalette({ open, onClose, channels, onNavigate, onWatch, onAddChannel, onOneOff, onCheckNow }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const timerRef = useRef(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setResults([])
    setActive(0)
    setTimeout(() => inputRef.current?.focus(), 30)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = e => { if (e.key === 'Escape') onClose?.() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const q = query.trim().toLowerCase()
  useEffect(() => {
    if (!open || !q) { setResults([]); return }
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(async () => {
      try {
        const r = await apiFetch(`${API}/api/videos/search?q=${encodeURIComponent(q)}`)
        if (r.ok) setResults((await r.json()).slice(0, 6))
      } catch {}
    }, 220)
    return () => clearTimeout(timerRef.current)
  }, [q, open])

  const matchedActions = useMemo(
    () => ACTIONS.filter(a => !q || a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q)),
    [q]
  )
  const matchedChannels = useMemo(
    () => !q ? [] : (channels || []).filter(c => c.name?.toLowerCase().includes(q)).slice(0, 5),
    [channels, q]
  )
  const items = useMemo(() => [
    ...matchedActions.map(a => ({ kind: 'action', ...a })),
    ...matchedChannels.map(c => ({ kind: 'channel', id: c.id, label: c.name, hint: 'Channel', icon: null, channel: c })),
    ...results.map(v => ({ kind: 'video', id: v.id, label: v.title, hint: fmtDur(v.duration) || 'Video', icon: null, video: v })),
  ], [matchedActions, matchedChannels, results])

  useEffect(() => { setActive(0) }, [items.length])

  const run = item => {
    if (!item) return
    onClose?.()
    if (item.kind === 'action') {
      if (item.key === 'add-channel') onAddChannel?.()
      else if (item.key === 'one-off') onOneOff?.()
      else if (item.key === 'check-now') onCheckNow?.()
      else onNavigate?.(item.key, null)
    } else if (item.kind === 'channel') {
      onNavigate?.('feed', item.id)
    } else if (item.kind === 'video') {
      onWatch?.(item.video)
    }
  }

  const onKeyDown = e => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive(i => items.length ? (i + 1) % items.length : 0)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(i => items.length ? (i - 1 + items.length) % items.length : 0)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      run(items[active])
    }
  }

  if (!open) return null
  return (
    <div className="command-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose?.() }}>
      <div className="command-panel" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="command-input-row">
          <I.Search />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search videos, channels, or jump to…"
            aria-label="Command palette search"
          />
          <kbd>Esc</kbd>
        </div>
        <div className="command-results">
          {items.length === 0 ? (
            <div className="command-empty">{q ? 'No matches' : 'Type to search your library or run an action.'}</div>
          ) : items.map((item, i) => (
            <button
              key={`${item.kind}-${item.id}`}
              className={`command-item${i === active ? ' active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => run(item)}
            >
              <span className="command-item-icon">
                {item.kind === 'video'
                  ? (item.video.thumbnail ? <img src={thumbUrl(item.video.thumbnail)} alt="" /> : <I.Play />)
                  : item.kind === 'channel'
                    ? <I.Channel />
                    : item.icon}
              </span>
              <span className="command-item-label">{item.label}</span>
              <span className="command-item-hint">{item.hint}</span>
            </button>
          ))}
        </div>
        <div className="command-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>Esc</kbd> close</span>
        </div>
      </div>
    </div>
  )
}
