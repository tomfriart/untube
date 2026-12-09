import { useEffect, useState } from 'react'
import { I } from '../../icons'
import { API, apiFetch, getApiKey } from '../../utils'
import { useConfirm, useToast } from '../ui'
import { fmtBytes } from './shared'

export function BackupPanel() {
  const [backups, setBackups] = useState([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [enabled, setEnabled] = useState(true)
  const [keep, setKeep] = useState(7)
  const [restoring, setRestoring] = useState(false)
  const confirm = useConfirm()
  const { toast } = useToast()

  const load = () => apiFetch(`${API}/api/backups`).then(r => r.ok ? r.json() : []).then(setBackups).catch(() => {})
  useEffect(() => {
    load()
    apiFetch(`${API}/api/settings`).then(r => r.ok ? r.json() : null).then(s => {
      if (!s) return
      setEnabled(s.backup_enabled !== false)
      setKeep(s.backup_keep || 7)
    }).catch(() => {})
  }, [])

  const savePrefs = async () => {
    setBusy(true); setMsg('')
    try {
      const r = await apiFetch(`${API}/api/settings`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backup_enabled: enabled, backup_keep: keep }),
      })
      if (r.ok) {
        setMsg('Backup settings saved')
        toast('Backup settings saved', { type: 'success' })
      } else {
        setMsg('Could not save backup settings')
        toast('Could not save backup settings', { type: 'error' })
      }
    } catch {
      setMsg('Could not save backup settings')
      toast('Could not save backup settings', { type: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const create = async () => {
    setBusy(true); setMsg('')
    try {
      const r = await apiFetch(`${API}/api/backups`, { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (r.ok) {
        setMsg(`Backup created (${fmtBytes(d.size)})`)
        toast('Database backup created', { type: 'success' })
      } else {
        setMsg(d.error || 'Backup failed')
        toast(d.error || 'Backup failed', { type: 'error' })
      }
      await load()
    } catch {
      setMsg('Backup failed')
      toast('Backup failed', { type: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const remove = async (name) => {
    const ok = await confirm({
      title: 'Delete backup?',
      message: `Delete ${name}? This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    await apiFetch(`${API}/api/backups/${encodeURIComponent(name)}`, { method: 'DELETE' }).catch(() => {})
    toast('Backup deleted', { type: 'success' })
    await load()
  }

  const doRestore = async ({ name, file } = {}) => {
    const ok = await confirm({
      title: 'Restore database?',
      message: 'This replaces the current library and settings with the selected database. A safety backup will be created first, and UnTube will restart.',
      confirmLabel: 'Restore and restart',
      danger: true,
    })
    if (!ok) return
    setRestoring(true); setMsg('')
    try {
      let r
      if (file) {
        const fd = new FormData(); fd.append('file', file)
        r = await apiFetch(`${API}/api/backups/restore`, { method: 'POST', body: fd })
      } else {
        r = await apiFetch(`${API}/api/backups/restore`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        })
      }
      const d = await r.json().catch(() => ({}))
      if (!r.ok) {
        setMsg(d.error || 'Restore failed')
        toast(d.error || 'Restore failed', { type: 'error' })
        setRestoring(false)
        return
      }
      setMsg('Restoring database… UnTube will restart.')
      toast('Restoring database…', { type: 'info', duration: 6000 })
      setTimeout(() => window.location.reload(), 9000)
    } catch {
      setMsg('Restore failed')
      toast('Restore failed', { type: 'error' })
      setRestoring(false)
    }
  }

  return (
    <div className="settings-card">
      <div className="settings-card-header">
        <div className="settings-card-title">Database Backups</div>
        <button className="btn btn-sm btn-accent" onClick={create} disabled={busy}>{busy ? '…' : 'Back up now'}</button>
      </div>
      <div className="settings-card-body">
        {msg && <div className="form-hint" style={{ marginTop: 0 }}>{msg}</div>}
        <div className="form-hint" style={{ marginTop: 0 }}>
          A backup is made automatically before schema migrations and daily at 03:30.
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <label className="btn btn-sm" style={{ cursor: restoring ? 'default' : 'pointer' }}>
            <I.Upload /> Restore from file
            <input type="file" accept=".sqlite,.db" style={{ display: 'none' }} disabled={restoring}
              onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) doRestore({ file: f }) }} />
          </label>
          {restoring && <span className="form-hint" style={{ margin: 0, alignSelf: 'center' }}>Restoring…</span>}
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', marginBottom: 4 }}>
          <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
            <label className="form-label">Keep</label>
            <input className="form-input" type="number" min="1" max="100" value={keep}
              onChange={e => setKeep(Math.max(1, parseInt(e.target.value) || 7))} />
          </div>
          <div className="toggle-row" style={{ paddingBottom: 8 }}>
            <span>Daily</span>
            <button className={`toggle ${enabled ? 'on' : ''}`} onClick={() => setEnabled(v => !v)}>
              <div className="toggle-knob" />
            </button>
          </div>
          <button className="btn btn-sm" onClick={savePrefs} disabled={busy}>Save</button>
        </div>
        {backups.length === 0 ? (
          <div className="form-hint">No backups yet.</div>
        ) : backups.map(b => (
          <div key={b.name} className="settings-channel-item" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: 'monospace', fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.name}</div>
              <div className="form-hint" style={{ margin: 0 }}>{fmtBytes(b.size)} · {new Date(b.created_at).toLocaleString()}</div>
            </div>
            <a className="btn btn-sm" href={`${API}/api/backups/${encodeURIComponent(b.name)}?api_key=${encodeURIComponent(getApiKey())}`} download>Download</a>
            <button className="btn btn-sm" onClick={() => doRestore({ name: b.name })} disabled={restoring}>Restore</button>
            <button className="btn-icon btn-danger" onClick={() => remove(b.name)} title="Delete"><I.Trash /></button>
          </div>
        ))}
      </div>
    </div>
  )
}
