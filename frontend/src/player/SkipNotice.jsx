import { useEffect } from 'react'
import { SPONSOR_LABELS } from './playerUtils'

/** "Skipped sponsor · Undo" notice shown after an automatic SponsorBlock skip. */
export function SkipNotice({ skip, onUndo, onDismiss, timeout = 6000 }) {
  useEffect(() => {
    if (!skip) return
    const t = setTimeout(onDismiss, timeout)
    return () => clearTimeout(t)
  }, [skip, onDismiss, timeout])

  if (!skip) return null
  const label = SPONSOR_LABELS[skip.category] || skip.category || 'segment'
  const stop = e => e.stopPropagation()
  return (
    <div className="cp-skip-notice" role="status" onClick={stop} onTouchEnd={stop} onPointerUp={stop}>
      <span>Skipped {label}</span>
      <button type="button" className="cp-skip-undo" onClick={onUndo}>Undo</button>
    </div>
  )
}
