import { createContext, useCallback, useContext, useEffect, useRef, useState, Component } from 'react'
import { I } from '../icons'

/* ── Toasts ───────────────────────────────────────────────────────── */

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const idRef = useRef(0)
  const timers = useRef({})

  const dismiss = useCallback(id => {
    setToasts(list => list.filter(t => t.id !== id))
    if (timers.current[id]) {
      clearTimeout(timers.current[id])
      delete timers.current[id]
    }
  }, [])

  const toast = useCallback((message, opts = {}) => {
    const id = ++idRef.current
    const item = {
      id,
      message: typeof message === 'string' ? message : String(message?.message || message),
      type: opts.type || 'info',
      title: opts.title || '',
    }
    setToasts(list => [...list.slice(-4), item])
    const duration = opts.duration === undefined ? 4200 : opts.duration
    if (duration > 0) timers.current[id] = setTimeout(() => dismiss(id), duration)
    return id
  }, [dismiss])

  useEffect(() => () => {
    Object.values(timers.current).forEach(clearTimeout)
    timers.current = {}
  }, [])

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            <span className="toast-icon">
              {t.type === 'success' ? <I.Check /> : t.type === 'error' ? <I.Alert /> : <I.Info />}
            </span>
            <div className="toast-body">
              {t.title && <div className="toast-title">{t.title}</div>}
              <div className="toast-message">{t.message}</div>
            </div>
            <button className="toast-close" onClick={() => dismiss(t.id)} aria-label="Dismiss">
              <I.X />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  return ctx || { toast: () => {}, dismiss: () => {} }
}

/* ── Confirm dialogs ──────────────────────────────────────────────── */

const ConfirmContext = createContext(null)

/**
 * confirm(options) resolves to true or false. With `checkbox: 'label'` it
 * shows an unticked checkbox and resolves to { checked } when confirmed.
 */
export function ConfirmProvider({ children }) {
  const [dialog, setDialog] = useState(null)
  const [checked, setChecked] = useState(false)
  const resolverRef = useRef(null)
  const checkboxRef = useRef({ shown: false, checked: false })

  const confirm = useCallback(opts => {
    const options = typeof opts === 'string' ? { message: opts } : (opts || {})
    return new Promise(resolve => {
      resolverRef.current = resolve
      checkboxRef.current = { shown: !!options.checkbox, checked: false }
      setChecked(false)
      setDialog({
        title: options.title || 'Are you sure?',
        message: options.message || '',
        confirmLabel: options.confirmLabel || 'Confirm',
        cancelLabel: options.cancelLabel || 'Cancel',
        danger: !!options.danger,
        checkbox: options.checkbox || '',
      })
    })
  }, [])

  const close = useCallback(confirmed => {
    const resolve = resolverRef.current
    resolverRef.current = null
    setDialog(null)
    if (!resolve) return
    const box = checkboxRef.current
    resolve(confirmed && box.shown ? { checked: box.checked } : confirmed)
  }, [])

  const toggleChecked = e => {
    checkboxRef.current.checked = e.target.checked
    setChecked(e.target.checked)
  }

  useEffect(() => {
    if (!dialog) return
    const onKey = e => {
      if (e.key === 'Escape') close(false)
      if (e.key === 'Enter') close(true)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [dialog, close])

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {dialog && (
        <div className="modal-overlay confirm-overlay" onMouseDown={e => { if (e.target === e.currentTarget) close(false) }}>
          <div className="modal confirm-modal" role="dialog" aria-modal="true" aria-label={dialog.title}>
            <div className="modal-title">
              <span>{dialog.title}</span>
              <button className="btn-icon" onClick={() => close(false)} aria-label="Close"><I.X /></button>
            </div>
            {dialog.message && <p className="confirm-message">{dialog.message}</p>}
            {dialog.checkbox && (
              <label className="confirm-checkbox">
                <input type="checkbox" checked={checked} onChange={toggleChecked} />
                <span>{dialog.checkbox}</span>
              </label>
            )}
            <div className="confirm-actions">
              <button className="btn" onClick={() => close(false)}>{dialog.cancelLabel}</button>
              <button className={`btn ${dialog.danger ? 'btn-danger' : 'btn-accent'}`} onClick={() => close(true)}>
                {dialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext)
  return ctx || (() => Promise.resolve(false))
}

/* ── Modal ────────────────────────────────────────────────────────── */

export function Modal({ open, onClose, title, children, footer, width }) {
  useEffect(() => {
    if (!open) return
    const onKey = e => { if (e.key === 'Escape') onClose?.() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose?.() }}>
      <div className="modal" style={width ? { maxWidth: width } : undefined} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-title">
          <span>{title}</span>
          <button className="btn-icon" onClick={onClose} aria-label="Close"><I.X /></button>
        </div>
        {children}
        {footer && <div className="confirm-actions">{footer}</div>}
      </div>
    </div>
  )
}

/* ── Small building blocks ────────────────────────────────────────── */

export function Skeleton({ height = 16, width = '100%', radius = 6, style }) {
  return <div className="skeleton" style={{ height, width, borderRadius: radius, ...style }} />
}

export function EmptyState({ icon, title, text, action }) {
  return (
    <div className="empty-state">
      {icon && <div className="empty-icon">{icon}</div>}
      {title && <div className="empty-title">{title}</div>}
      {text && <div className="empty-text">{text}</div>}
      {action}
    </div>
  )
}

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('UnTube UI error:', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="app-error-screen">
          <div className="app-error-card">
            <div className="empty-icon"><I.Alert /></div>
            <div className="empty-title">Something went wrong</div>
            <div className="empty-text">{String(this.state.error?.message || this.state.error)}</div>
            <button className="btn btn-accent" onClick={() => window.location.reload()}>
              <I.Refresh /> Reload
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
