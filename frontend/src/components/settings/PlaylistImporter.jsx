import { useState } from 'react'
import { I } from '../../icons'
import { API, apiFetch, fmtDur } from '../../utils'
import { Modal, useToast } from '../ui'

export function PlaylistImporter() {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const [limit, setLimit] = useState(50)
  const [preview, setPreview] = useState(null)
  const [selected, setSelected] = useState(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { toast } = useToast()

  const reset = () => {
    setPreview(null)
    setSelected(new Set())
    setError('')
  }

  const doPreview = async () => {
    if (!url.trim()) return
    setBusy(true); setError(''); setPreview(null)
    try {
      const r = await apiFetch(`${API}/api/playlists/import/preview`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), limit }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) {
        setError(d.error || 'Could not read that URL')
        return
      }
      setPreview(d)
      setSelected(new Set((d.videos || []).map(v => v.id)))
    } catch {
      setError('Could not read that URL')
    } finally {
      setBusy(false)
    }
  }

  const toggle = id => setSelected(prev => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })

  const doQueue = async () => {
    if (!preview || selected.size === 0) return
    setBusy(true); setError('')
    try {
      const videos = preview.videos.filter(v => selected.has(v.id))
      const r = await apiFetch(`${API}/api/playlists/import`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videos }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) {
        setError(d.error || 'Could not queue the selection')
        return
      }
      toast(`Queued ${d.queued || 0} video(s)${d.skipped ? `, skipped ${d.skipped}` : ''}`, { type: 'success' })
      setOpen(false)
      setUrl('')
      reset()
    } catch {
      setError('Could not queue the selection')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="btn" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }} onClick={() => { reset(); setOpen(true) }}>
        <I.Playlist /> Import playlist / URL
      </button>
      <Modal
        open={open}
        onClose={() => { setOpen(false); setError('') }}
        title="Import playlist or URL"
        width={680}
        footer={(
          <>
            <button className="btn" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-accent" onClick={doQueue} disabled={busy || !preview || selected.size === 0}>
              <I.Download /> Queue {selected.size || ''}
            </button>
          </>
        )}
      >
        <div className="form-hint" style={{ marginTop: 0 }}>
          Paste a YouTube video, playlist, or channel URL. Preview first, then choose what to queue.
        </div>
        <div style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
          <input
            className="form-input"
            type="url"
            placeholder="https://www.youtube.com/playlist?list=..."
            value={url}
            onChange={e => setUrl(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && doPreview()}
            style={{ flex: 1 }}
          />
          <input
            className="form-input"
            type="number" min="1" max="100"
            value={limit}
            onChange={e => setLimit(Math.max(1, Math.min(100, parseInt(e.target.value) || 50)))}
            style={{ width: 84 }}
            title="Maximum items to preview"
          />
          <button className="btn" onClick={doPreview} disabled={busy || !url.trim()}>
            {busy ? 'Reading…' : 'Preview'}
          </button>
        </div>
        {error && <div className="form-warn">{error}</div>}
        {preview && (
          <>
            <div className="playlist-import-head">
              <strong>{preview.title}</strong>
              <span>{preview.count} item(s)</span>
              <button className="btn btn-sm" onClick={() => setSelected(new Set(preview.videos.map(v => v.id)))}>All</button>
              <button className="btn btn-sm" onClick={() => setSelected(new Set())}>None</button>
            </div>
            <div className="playlist-import-list">
              {preview.videos.map(v => (
                <label key={v.id} className={`playlist-import-row${selected.has(v.id) ? ' selected' : ''}`}>
                  <input type="checkbox" checked={selected.has(v.id)} onChange={() => toggle(v.id)} />
                  {v.thumbnail && <img src={v.thumbnail} alt="" loading="lazy" />}
                  <span className="playlist-import-title">{v.title}</span>
                  <span className="playlist-import-meta">{v.channel_name || ''} {v.duration ? `· ${fmtDur(v.duration)}` : ''}</span>
                </label>
              ))}
            </div>
          </>
        )}
      </Modal>
    </>
  )
}
