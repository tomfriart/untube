import { useState, useRef, useEffect, useLayoutEffect, memo } from 'react'
import { thumbUrl, videoThumb, hideBrokenImg, fmtDur, fmtViews, timeAgo, pct as pctFn, isWatched as isWatchedFn } from '../utils'
import { I } from '../icons'
import { playArrival, takeArrival } from '../cardFx'

function isNew(v, seenVids, days) {
  if (!days) return false
  if (seenVids && seenVids.has(v.id)) return false
  if (!v.downloaded_at) return false
  return (Date.now() - new Date(v.downloaded_at).getTime()) < days * 86400000
}

export const VideoCard = memo(function VideoCard({ v, wp, seenVids, newBadgeDays = 2, onWatch, onDelete, onRedownload, onMarkWatched, onAddToPlaylist, onArchive, onRestore, onRemove, onWatchLater, onRemoveFromWatchLater, dearrow, cwSelect, cwClickPlay, cwSelected, onCwToggle }) {
  const p = pctFn(v, wp)
  const watched = isWatchedFn(v, wp)
  const newVideo = !watched && isNew(v, seenVids, newBadgeDays)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  const rootRef = useRef(null)

  // A video that just finished downloading unblurs into place once.
  useLayoutEffect(() => {
    if (!v.ghost && takeArrival(v.id)) playArrival(rootRef.current)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!menuOpen) return
    const handler = e => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [menuOpen])

  if (v.ghost) return (
    <div className="video-card ghost" data-video-id={v.id}>
      <div className="video-card-thumb">
        <img src={videoThumb(v)} alt="" loading="lazy" onError={hideBrokenImg} />
        <div className="ghost-overlay">
          <button className="ghost-redownload" onClick={e => { e.stopPropagation(); onRedownload(v) }}>
            <I.Download /> Re-download
          </button>
          {onRemove && (
            <button className="ghost-redownload ghost-remove" onClick={e => { e.stopPropagation(); onRemove(v) }}>
              <I.Trash /> Remove
            </button>
          )}
        </div>
      </div>
      <div className="video-card-info">
        <div className="video-card-title" style={{ opacity: 0.5 }}>{v.title}</div>
        <div className="video-card-meta">
          <span className="video-card-channel">{v.channel_name}</span>
          <span className="dot">·</span>
          <span>Deleted</span>
        </div>
      </div>
    </div>
  )

  return (
    <div className={`video-card${watched ? ' watched-card' : ''}${cwSelected ? ' cw-selected' : ''}`} data-video-id={v.id} ref={rootRef} onClick={() => (cwSelect && !cwClickPlay) ? onCwToggle?.() : onWatch(v)}>
      <div className="video-card-actions">
        {cwSelect ? (
          <button
            className={`video-card-action cw-check${cwSelected ? ' selected' : ''}`}
            title={cwSelected ? 'Deselect' : 'Select'}
            onClick={e => { e.stopPropagation(); onCwToggle?.() }}
          >
            {cwSelected && <I.Check />}
          </button>
        ) : (
          <div className="video-card-menu" ref={menuRef}>
            <button
              className="video-card-action"
              title="More options"
              onClick={e => { e.stopPropagation(); setMenuOpen(m => !m) }}
            >
              <I.MoreVert />
            </button>
            {menuOpen && (
              <div className="video-card-dropdown">
                {onAddToPlaylist && (
                  <button
                    className="video-card-dropdown-item"
                    onClick={e => { e.stopPropagation(); onAddToPlaylist(v); setMenuOpen(false) }}
                  >
                    <I.Playlist /> Add to playlist
                  </button>
                )}
                {onWatchLater && (
                  <button
                    className="video-card-dropdown-item"
                    onClick={e => { e.stopPropagation(); onWatchLater(v); setMenuOpen(false) }}
                  >
                    <I.Clock /> Watch later
                  </button>
                )}
                {onRemoveFromWatchLater && (
                  <button
                    className="video-card-dropdown-item"
                    onClick={e => { e.stopPropagation(); onRemoveFromWatchLater(v); setMenuOpen(false) }}
                  >
                    <I.Clock /> Remove from Watch Later
                  </button>
                )}
                {onMarkWatched && (
                  <button
                    className="video-card-dropdown-item"
                    onClick={e => { e.stopPropagation(); onMarkWatched(v); setMenuOpen(false) }}
                  >
                    <I.Check /> {watched ? 'Mark as unwatched' : 'Mark as watched'}
                  </button>
                )}
                {onArchive && (
                  <button
                    className="video-card-dropdown-item"
                    onClick={e => { e.stopPropagation(); onArchive(v); setMenuOpen(false) }}
                  >
                    <I.Archive /> Reject
                  </button>
                )}
                {onRestore && (
                  <button
                    className="video-card-dropdown-item"
                    onClick={e => { e.stopPropagation(); onRestore(v); setMenuOpen(false) }}
                  >
                    <I.Restore /> Restore to feed
                  </button>
                )}
                <button
                  className="video-card-dropdown-item danger"
                  onClick={e => { onDelete(e, v.id); setMenuOpen(false) }}
                >
                  <I.Trash /> Delete
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="video-card-thumb">
        <img src={dearrow?.thumbnail ? thumbUrl(dearrow.thumbnail) : videoThumb(v)} alt="" loading="lazy" onError={hideBrokenImg} />
        {v.duration > 0 && <div className="video-card-duration">{fmtDur(v.duration)}</div>}
        {newVideo && <div className="new-badge">NEW</div>}
        {watched && <div className="watched-badge">&#10003;</div>}
        {p > 0 && !watched && <div className="watch-progress-bar" style={{ width: `${p}%` }} />}
      </div>
      <div className="video-card-info">
        <div className={`video-card-title${watched ? ' watched' : ''}`}>{dearrow?.title || v.title}</div>
        <div className="video-card-meta">
          <span className="video-card-channel">{v.channel_name}</span>
          <span className="dot">·</span>
          <span>{fmtViews(v.view_count)}</span>
          <span className="dot">·</span>
          <span>{timeAgo(v.upload_date || v.downloaded_at)}</span>
        </div>
      </div>
    </div>
  )
})
