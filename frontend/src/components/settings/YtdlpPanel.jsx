import { useEffect, useRef, useState } from 'react'
import { I } from '../../icons'
import { API, apiFetch } from '../../utils'
import { useConfirm, useToast } from '../ui'
import { LOG_COLORS } from './shared'

export function YtdlpPanel() {
  const [version, setVersion] = useState(null)
  const [latest, setLatest] = useState(null)
  const [status, setStatus] = useState({})
  const [logs, setLogs] = useState([])
  const [updating, setUpdating] = useState(false)
  const [restarting, setRestarting] = useState(false)
  const logBoxRef = useRef(null)
  const sinceRef = useRef(0)
  const confirm = useConfirm()
  const { toast } = useToast()

  const fetchVersion = () => fetch(`${API}/api/ytdlp/version`).then(r => r.json()).then(setVersion).catch(() => {})

  useEffect(() => { fetchVersion() }, [])
  useEffect(() => {
    fetch(`${API}/api/ytdlp/latest`).then(r => r.json()).then(setLatest).catch(() => {})
  }, [])

  useEffect(() => {
    const poll = async () => {
      try {
        const r = await fetch(`${API}/api/ytdlp/logs?since=${sinceRef.current}`)
        const data = await r.json()
        if (data.length) {
          sinceRef.current = data[data.length - 1].i
          setLogs(prev => [...prev, ...data].slice(-500))
        }
        const s = await fetch(`${API}/api/ytdlp/update-status`)
        const sd = await s.json()
        setUpdating(sd.updating)
        setStatus(sd)
      } catch {}
    }
    poll()
    const id = setInterval(poll, 2000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (logBoxRef.current) logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight
  }, [logs])

  const doUpdate = async () => {
    setUpdating(true)
    try {
      const r = await apiFetch(`${API}/api/ytdlp/update`, { method: 'POST' })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        toast(d.error || 'Update failed to start', { type: 'error' })
        setUpdating(false)
      } else {
        toast('yt-dlp update started', { type: 'info' })
      }
    } catch {
      toast('Could not start the update', { type: 'error' })
      setUpdating(false)
    }
  }

  const doRestart = async () => {
    const ok = await confirm({
      title: 'Restart UnTube?',
      message: 'Active downloads must be finished first. The web UI will reconnect in a few seconds.',
      confirmLabel: 'Restart',
    })
    if (!ok) return
    setRestarting(true)
    try {
      const r = await apiFetch(`${API}/api/app/restart`, { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) {
        toast(d.error || 'Restart failed', { type: 'error' })
        setRestarting(false)
      } else {
        toast('Restarting UnTube…', { type: 'info' })
        setTimeout(() => { setRestarting(false); fetchVersion() }, 8000)
      }
    } catch {
      toast('Restart failed', { type: 'error' })
      setRestarting(false)
    }
  }

  const restartRequired = status.restart_required || (version && version.restart_required)
  const installed = version?.version
  const loaded = version?.loaded
  const newer = latest?.version && installed && latest.version !== installed

  return (
    <div>
      <div className="settings-card">
        <div className="settings-card-header">
          <div className="settings-card-title">yt-dlp</div>
          {installed && <span className="settings-card-badge">{installed}</span>}
        </div>
        <div className="settings-card-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 12 }}>
            <div className="form-hint" style={{ margin: 0 }}>Installed: <code>{installed || '…'}</code></div>
            <div className="form-hint" style={{ margin: 0 }}>Loaded in memory: <code>{loaded || '…'}</code></div>
            {latest?.fetched && (
              <div className="form-hint" style={{ margin: 0 }}>
                Latest release: <code>{latest.version || 'unknown'}</code>
                {newer ? ' — update available' : installed ? ' — up to date' : ''}
              </div>
            )}
          </div>

          {restartRequired && (
            <div className="form-warn" style={{ marginBottom: 12 }}>
              ⚠ A newer yt-dlp is installed but not active yet. Restart UnTube to apply it.
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={doUpdate} disabled={updating} style={{ flex: 1, justifyContent: 'center' }}>
              <I.Refresh />{updating ? 'Updating...' : 'Update yt-dlp'}
            </button>
            {restartRequired && (
              <button className="btn btn-accent" onClick={doRestart} disabled={restarting} style={{ flex: 1, justifyContent: 'center' }}>
                <I.Refresh />{restarting ? 'Restarting…' : 'Restart UnTube'}
              </button>
            )}
          </div>
          <div className="form-hint" style={{ marginTop: 8, textAlign: 'center' }}>
            Runs <code>pip install -U yt-dlp</code> inside the container. Updates are refused while downloads are running.
          </div>
        </div>
      </div>

      <div className="settings-card">
        <div className="settings-card-header">
          <div className="settings-card-title">Activity Log</div>
          <button
            onClick={() => { setLogs([]); sinceRef.current = 0 }}
            className="settings-card-action"
          >
            Clear
          </button>
        </div>
        <div className="settings-card-body">
          <div ref={logBoxRef} className="settings-log-box">
            {logs.length === 0
              ? <span style={{ color: 'var(--text-muted)' }}>No activity yet. Logs appear here as yt-dlp runs.</span>
              : logs.map(e => (
                <div key={e.i} className="settings-log-entry">
                  <span className="settings-log-time">{e.ts}</span>
                  <span className="settings-log-msg" style={{ color: LOG_COLORS[e.level] || 'var(--text-secondary)' }}>{e.msg}</span>
                </div>
              ))
            }
          </div>
        </div>
      </div>
    </div>
  )
}
