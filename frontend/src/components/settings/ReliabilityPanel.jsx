import { useEffect, useState } from 'react'
import { I } from '../../icons'
import { API, apiFetch } from '../../utils'
import { useConfirm, useToast } from '../ui'
import { fmtBytes } from './shared'

export function ReliabilityPanel() {
  const [queue, setQueue] = useState([])
  const [skipped, setSkipped] = useState([])
  const [subs, setSubs] = useState([])
  const [disk, setDisk] = useState(null)
  const [cleanup, setCleanup] = useState(null)
  const [cookies, setCookies] = useState(null)
  const [control, setControl] = useState(null)
  const [reconcile, setReconcile] = useState(null)
  const [reconcileBusy, setReconcileBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const confirm = useConfirm()
  const { toast } = useToast()

  const loadAll = async () => {
    const get = (url) => apiFetch(url).then(r => r.ok ? r.json() : null).catch(() => null)
    const [q, sk, sb, dk, cl, ck, ct] = await Promise.all([
      get(`${API}/api/downloads/queue`),
      get(`${API}/api/skipped/details`),
      get(`${API}/api/subtitles/missing?limit=20`),
      get(`${API}/api/storage/status`),
      get(`${API}/api/storage/cleanup`),
      get(`${API}/api/settings/cookies`),
      get(`${API}/api/downloads/control`),
    ])
    if (q) setQueue(q.queue || [])
    if (ct) setControl(ct)
    if (sk) setSkipped(sk)
    if (sb) setSubs(sb)
    if (dk) setDisk(dk)
    if (cl) setCleanup(cl)
    if (ck) setCookies(ck)
  }

  useEffect(() => { loadAll() }, [])

  const act = async (url, opts = {}, okMsg = 'Done') => {
    setBusy(true); setMsg('')
    try {
      const r = await apiFetch(url, opts)
      const d = await r.json().catch(() => ({}))
      if (r.ok) {
        setMsg(okMsg)
        toast(okMsg, { type: 'success' })
        await loadAll()
      } else {
        const text = d.error || 'Request failed'
        setMsg(text)
        toast(text, { type: 'error' })
      }
    } catch {
      setMsg('Request failed')
      toast('Request failed', { type: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const retryAll = () => act(`${API}/api/downloads/queue/retry-all`, { method: 'POST' }, 'All queued jobs will retry now')
  const retryOne = (vid) => act(`${API}/api/downloads/queue/${vid}/retry`, { method: 'POST' }, 'Retry queued')
  const runOne = (vid) => act(`${API}/api/downloads/queue/${vid}/run`, { method: 'POST' }, 'Job moved to the front')
  const setPriority = (vid, priority) => act(`${API}/api/downloads/queue/${vid}/priority`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ priority }),
  }, `Priority set to ${priority}`)
  const togglePause = () => act(
    `${API}/api/downloads/${control?.paused ? 'resume' : 'pause'}`,
    { method: 'POST' },
    control?.paused ? 'Downloads resumed' : 'Downloads paused',
  )
  const removeOne = (vid) => act(`${API}/api/downloads/queue/${vid}`, { method: 'DELETE' }, 'Removed from queue')
  const unskip = (vid) => act(`${API}/api/skipped/${vid}`, { method: 'DELETE' }, 'Unskipped')
  const unskipDuration = () => act(`${API}/api/skipped/unskip-duration`, { method: 'POST' }, 'Duration-limited videos will be checked again')
  const retrySub = (vid) => act(`${API}/api/subtitles/${vid}/retry`, { method: 'POST' }, 'Subtitle backfill queued')
  const uploadSub = async (vid, file) => {
    if (!file) return
    setBusy(true); setMsg('')
    const fd = new FormData(); fd.append('file', file); fd.append('lang', 'en')
    try {
      const r = await apiFetch(`${API}/api/videos/${vid}/subtitles`, { method: 'POST', body: fd })
      const d = await r.json().catch(() => ({}))
      if (r.ok) {
        toast('Subtitles uploaded', { type: 'success' })
        await loadAll()
      } else {
        toast(d.error || 'Upload failed', { type: 'error' })
      }
    } catch {
      toast('Upload failed', { type: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const runCleanup = async ({ parts = false, orphans = false }) => {
    if (orphans) {
      const ok = await confirm({
        title: 'Delete orphan files?',
        message: 'Delete video files that are not in the database? This cannot be undone.',
        confirmLabel: 'Delete orphans',
        danger: true,
      })
      if (!ok) return
    }
    if (parts) {
      const ok = await confirm({
        title: 'Delete stale .part files?',
        message: 'These are incomplete downloads older than the configured retention period.',
        confirmLabel: 'Delete .part files',
      })
      if (!ok) return
    }
    await act(`${API}/api/storage/cleanup`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parts, orphans, confirm: orphans }),
    }, 'Cleanup finished')
  }

  const uploadCookies = async e => {
    const file = e.target.files[0]
    if (!file) return
    setBusy(true); setMsg('')
    const fd = new FormData(); fd.append('file', file)
    try {
      const r = await apiFetch(`${API}/api/settings/cookies`, { method: 'POST', body: fd })
      const d = await r.json().catch(() => ({}))
      if (r.ok) {
        setMsg(`Cookies saved (${fmtBytes(d.size)})`)
        toast('Cookies saved', { type: 'success' })
        await loadAll()
      } else {
        setMsg(d.error || 'Upload failed')
        toast(d.error || 'Upload failed', { type: 'error' })
      }
    } catch {
      setMsg('Upload failed')
      toast('Upload failed', { type: 'error' })
    } finally {
      setBusy(false); e.target.value = ''
    }
  }

  const scanLibrary = async () => {
    setReconcileBusy(true)
    try {
      const r = await apiFetch(`${API}/api/library/reconcile`)
      if (r.ok) setReconcile(await r.json())
    } catch {
      toast('Library scan failed', { type: 'error' })
    } finally {
      setReconcileBusy(false)
    }
  }

  const reconcileAction = async (action, label) => {
    const ok = await confirm({
      title: label,
      message: action === 'delete_duplicates'
        ? 'Delete duplicate files that are not the database copy? This cannot be undone.'
        : 'Mark missing files as ghost entries and prevent them from being re-downloaded?',
      confirmLabel: label,
      danger: action === 'delete_duplicates',
    })
    if (!ok) return
    setReconcileBusy(true)
    try {
      const r = await apiFetch(`${API}/api/library/reconcile`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error || 'Request failed')
      toast(action === 'delete_duplicates'
        ? `Removed ${d.removed || 0} duplicate file(s)`
        : `Marked ${d.affected || 0} missing video(s)`, { type: 'success' })
      await scanLibrary()
    } catch {
      toast('Library action failed', { type: 'error' })
    } finally {
      setReconcileBusy(false)
    }
  }

  return (
    <div className="settings-page" style={{ marginTop: 16 }}>
      {msg && <div className="form-hint" style={{ marginBottom: 8 }}>{msg}</div>}

      <div className="settings-card">
        <div className="settings-card-header">
          <div className="settings-card-title">
            Download Queue ({queue.length})
            {control?.quiet_hours_active && <span className="settings-card-badge" style={{ marginLeft: 8 }}>Quiet hours</span>}
            {control?.paused && <span className="settings-card-badge" style={{ marginLeft: 8, color: '#fbbf24' }}>Paused</span>}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className={`btn btn-sm ${control?.paused ? 'btn-accent' : ''}`} onClick={togglePause} disabled={busy}>
              {control?.paused ? <><I.Play /> Resume</> : <><I.Pause /> Pause</>}
            </button>
            <button className="btn btn-sm" onClick={loadAll} disabled={busy}><I.Refresh />Refresh</button>
            {queue.length > 0 && <button className="btn btn-sm btn-accent" onClick={retryAll} disabled={busy}>Retry all</button>}
          </div>
        </div>
        <div className="settings-card-body">
          {queue.length === 0 ? (
            <div className="form-hint" style={{ margin: 0 }}>Nothing is waiting or failing. Failed downloads appear here and retry automatically.</div>
          ) : queue.map(q => (
            <div key={q.video_id} className="settings-channel-item" style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{q.title || q.video_id}</div>
                <div className="form-hint" style={{ margin: 0 }}>
                  {q.waiting_reason || (q.state === 'downloading' ? 'Downloading now' : `Attempt ${q.attempts}/6`)}
                  {q.next_attempt && q.state !== 'downloading' ? ` · next ${new Date(q.next_attempt).toLocaleString()}` : ''}
                  {q.priority > 0 ? ` · P${q.priority}` : ''}
                  {q.last_error ? ` · ${q.last_error}` : ''}
                </div>
              </div>
              {q.state !== 'downloading' && (
                <>
                  <select
                    className="filter-sort queue-priority"
                    value={q.priority || 0}
                    onChange={e => setPriority(q.video_id, parseInt(e.target.value) || 0)}
                    disabled={busy}
                    title="Queue priority"
                  >
                    <option value="0">Normal</option>
                    <option value="50">High</option>
                    <option value="100">Urgent</option>
                  </select>
                  <button className="btn btn-sm" onClick={() => runOne(q.video_id)} disabled={busy}>Run now</button>
                  <button className="btn btn-sm" onClick={() => retryOne(q.video_id)} disabled={busy}>Retry</button>
                </>
              )}
              <button className="btn-icon btn-danger" onClick={() => removeOne(q.video_id)} disabled={busy} title="Remove"><I.Trash /></button>
            </div>
          ))}
        </div>
      </div>

      <div className="settings-card">
        <div className="settings-card-header">
          <div className="settings-card-title">Skipped Videos ({skipped.length})</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-sm" onClick={unskipDuration} disabled={busy || !skipped.length}>Unskip duration-limited</button>
            <button className="btn btn-sm btn-danger" onClick={async () => {
              const ok = await confirm({ title: 'Clear all skipped IDs?', message: 'Videos may be downloaded again.', confirmLabel: 'Clear all', danger: true })
              if (ok) act(`${API}/api/skipped/clear`, { method: 'POST' }, 'Cleared')
            }} disabled={busy || !skipped.length}>Clear all</button>
          </div>
        </div>
        <div className="settings-card-body">
          {skipped.length === 0 ? (
            <div className="form-hint" style={{ margin: 0 }}>No skipped videos.</div>
          ) : skipped.slice(0, 100).map(s => (
            <div key={s.video_id} className="settings-channel-item" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: 'monospace', fontSize: 13 }}>{s.video_id}</div>
                <div className="form-hint" style={{ margin: 0 }}>{s.reason || 'No reason recorded (older skip)'}</div>
              </div>
              <button className="btn btn-sm" onClick={() => unskip(s.video_id)} disabled={busy}>Unskip</button>
            </div>
          ))}
        </div>
      </div>

      <div className="settings-card">
        <div className="settings-card-header">
          <div className="settings-card-title">Missing Subtitles ({subs.length})</div>
        </div>
        <div className="settings-card-body">
          {subs.length === 0 ? (
            <div className="form-hint" style={{ margin: 0 }}>Every downloaded video has subtitles (or no videos found).</div>
          ) : subs.map(v => (
            <div key={v.id} className="settings-channel-item" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.title || v.id}</div>
                <div className="form-hint" style={{ margin: 0 }}>{v.channel_name} {v.subtitle_checked ? '· no subtitles found' : ''} {v.job ? `· retrying (${v.job.attempts}/5)` : ''}{v.job?.last_error?.includes('429') ? ' · rate limited' : ''}</div>
              </div>
              <label className="btn btn-sm" style={{ cursor: 'pointer' }} title="Upload .srt or .vtt">
                <I.Upload /> Upload
                <input type="file" accept=".srt,.vtt" style={{ display: 'none' }} disabled={busy}
                  onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) uploadSub(v.id, f) }} />
              </label>
              <button className="btn btn-sm" onClick={() => retrySub(v.id)} disabled={busy}>Fetch</button>
            </div>
          ))}
        </div>
      </div>

      <div className="settings-grid-2">
        <div className="settings-card">
          <div className="settings-card-header">
            <div className="settings-card-title">Storage</div>
          </div>
          <div className="settings-card-body">
            {disk && (
              <div className="form-hint" style={{ marginTop: 0 }}>
                <strong>{disk.free_gb} GB free</strong> of {disk.total_gb} GB ({disk.used_pct}% used). Media: {disk.media_gb} GB.
                {disk.days_until_full != null && ` · estimated full in ~${disk.days_until_full} day(s)`}
              </div>
            )}
            {cleanup && (
              <div className="form-hint">
                {cleanup.parts.length} stale .part file(s), {fmtBytes(cleanup.parts_bytes)} · {cleanup.orphans.length} orphan video(s), {fmtBytes(cleanup.orphans_bytes)}.
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              <button className="btn btn-sm" onClick={() => runCleanup({ parts: true })} disabled={busy || !cleanup?.parts?.length}>Delete stale .part</button>
              <button className="btn btn-sm btn-danger" onClick={() => runCleanup({ orphans: true })} disabled={busy || !cleanup?.orphans?.length}>Delete orphans</button>
              <button className="btn btn-sm" onClick={() => act(`${API}/api/storage/fix-permissions`, { method: 'POST' }, 'Permission fix started in the background')} disabled={busy || (!disk?.puid && !disk?.pgid)}>Fix permissions</button>
              <button className="btn btn-sm" onClick={() => act(`${API}/api/storage/retention`, { method: 'POST' }, 'Per-channel retention enforced')} disabled={busy}>Enforce retention</button>
            </div>
            <div className="form-hint">Orphans are video files whose YouTube ID is not in the library. Review is recommended before deleting.</div>
            <div className="settings-subsection">
              <div className="settings-subsection-head">
                <strong>Library health</strong>
                <button className="btn btn-sm" onClick={scanLibrary} disabled={reconcileBusy}>
                  {reconcileBusy ? 'Scanning…' : 'Scan library'}
                </button>
              </div>
              {reconcile && (
                <>
                  <div className="form-hint">
                    {reconcile.missing.length} missing DB file(s) · {reconcile.untracked.length} untracked file(s) · {reconcile.duplicates.length} duplicate group(s).
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-sm" onClick={() => reconcileAction('mark_missing_ghost', 'Mark missing')} disabled={reconcileBusy || !reconcile.missing.length}>Mark missing</button>
                    <button className="btn btn-sm btn-danger" onClick={() => reconcileAction('delete_duplicates', 'Delete duplicates')} disabled={reconcileBusy || !reconcile.duplicates.length}>Delete duplicates</button>
                  </div>
                  {reconcile.untracked.length > 0 && (
                    <div className="form-hint" style={{ marginTop: 6 }}>
                      Untracked files are not registered because their channel folder is unknown. They are listed below for manual review.
                    </div>
                  )}
                  {(reconcile.missing.length > 0 || reconcile.duplicates.length > 0 || reconcile.untracked.length > 0) && (
                    <details className="settings-details">
                      <summary>Review scan details</summary>
                      {reconcile.missing.slice(0, 20).map(m => (
                        <div key={`miss-${m.id}`} className="form-hint">Missing: {m.title} <code>{m.file_path}</code></div>
                      ))}
                      {reconcile.duplicates.slice(0, 20).map(g => (
                        <div key={`dup-${g.video_id}`} className="form-hint">
                          Duplicate {g.video_id}: keep <code>{g.keep}</code> · {g.files.map(f => f.path).join(', ')}
                        </div>
                      ))}
                      {reconcile.untracked.slice(0, 20).map(u => (
                        <div key={`unt-${u.path}`} className="form-hint">Untracked: <code>{u.path}</code> ({fmtBytes(u.size)})</div>
                      ))}
                    </details>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="settings-card">
          <div className="settings-card-header">
            <div className="settings-card-title">Cookies</div>
            {cookies?.present && <span className="settings-card-badge">{fmtBytes(cookies.size)}</span>}
          </div>
          <div className="settings-card-body">
            <div className="form-hint" style={{ marginTop: 0 }}>
              {cookies?.present ? `cookies.txt is active (updated ${new Date(cookies.updated_at).toLocaleString()}).` : 'No cookies.txt uploaded. Add one for age-restricted or members-only content.'}
            </div>
            <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer', width: '100%', justifyContent: 'center' }}>
              {busy ? 'Uploading…' : <><I.Upload /> Upload cookies.txt</>}
              <input type="file" accept=".txt" style={{ display: 'none' }} onChange={uploadCookies} disabled={busy} />
            </label>
            {cookies?.present && (
              <button className="btn btn-sm btn-danger" style={{ width: '100%', justifyContent: 'center', marginTop: 8 }} onClick={() => act(`${API}/api/settings/cookies`, { method: 'DELETE' }, 'Cookies removed')} disabled={busy}>Remove cookies</button>
            )}
            <div className="form-hint">Use a Netscape-format export from your browser. The file is stored privately in the data folder and never returned by the API.</div>
          </div>
        </div>
      </div>
    </div>
  )
}
