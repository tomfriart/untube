import { useMemo, useState } from 'react'
import { API, timeAgo } from '../utils'
import { useApi } from '../hooks'
import { I } from '../icons'
import { VideoCard } from './VideoCard'
import { Skeleton } from './ui'

function StatCard({ icon, label, value, sub, tone, onClick }) {
  return (
    <button className={`dash-stat${tone ? ` dash-stat-${tone}` : ''}`} onClick={onClick}>
      <span className="dash-stat-icon">{icon}</span>
      <span className="dash-stat-body">
        <span className="dash-stat-label">{label}</span>
        <span className="dash-stat-value">{value}</span>
        {sub && <span className="dash-stat-sub">{sub}</span>}
      </span>
    </button>
  )
}

const ACTIVITY_FILTERS = [
  { id: '', label: 'All' },
  { id: 'download', label: 'Downloads' },
  { id: 'channel', label: 'Channels' },
  { id: 'check', label: 'Checks' },
  { id: 'system', label: 'System' },
  { id: 'storage', label: 'Storage' },
]

export function Dashboard({
  videos, channels, continueVids, wp, seenVids, settings,
  onWatch, navTo, checkNow, checking, onAddChannel, onOneOff,
  onDelete, onMarkWatched, onAddToPlaylist, onArchive, onWatchLater,
}) {
  const [activityFilter, setActivityFilter] = useState('')
  const { data: status, loading, refresh } = useApi(`${API}/api/status`, { interval: 15000 })
  const { data: activity, refresh: refreshActivity } = useApi(
    `${API}/api/activity?limit=15${activityFilter ? `&category=${activityFilter}` : ''}`,
    { interval: 20000 }
  )

  const refreshAll = () => { refresh(); refreshActivity() }
  const newVideos = useMemo(
    () => videos.filter(v => !v.ghost && v.status !== 'rejected' && !seenVids.has(v.id)).slice(0, 8),
    [videos, seenVids]
  )
  const continueList = useMemo(() => continueVids.filter(v => {
    const t = wp[v.id], d = v.duration
    return !(t && d && t / d >= 0.95)
  }).slice(0, 8), [continueVids, wp])

  const active = status?.downloads?.active || 0
  const queue = status?.downloads?.queue || 0
  const errors = status?.channels?.errors || []
  const disk = status?.storage
  const lastCheck = status?.health?.last_check

  return (
    <div className="dashboard">
      <div className="dash-heading">
        <div>
          <div className="dash-title">Dashboard</div>
          <div className="dash-subtitle">
            {channels.length} channels · {status?.videos?.active ?? videos.filter(v => !v.ghost).length} videos
            {lastCheck ? ` · last check ${timeAgo(lastCheck)}` : ''}
          </div>
        </div>
        <div className="dash-heading-actions">
          <button className="btn btn-sm" onClick={refreshAll}><I.Refresh /> Refresh</button>
          <button className="btn btn-sm btn-accent" onClick={checkNow} disabled={checking}>
            {checking ? <><span className="dl-spinner" /> Checking…</> : <><I.Refresh /> Check now</>}
          </button>
        </div>
      </div>

      {loading && !status ? (
        <div className="dash-stats">
          {[1, 2, 3, 4, 5, 6].map(i => <Skeleton key={i} height={104} radius={14} />)}
        </div>
      ) : (
        <div className="dash-stats">
          <StatCard icon={<I.Download />} label="Downloads" value={active + queue}
            sub={`${active} active · ${queue} queued`} tone={queue ? 'warn' : ''}
            onClick={() => navTo('settings', null)} />
          <StatCard icon={<I.Channel />} label="Channels" value={`${status?.channels?.enabled ?? channels.length}/${status?.channels?.total ?? channels.length}`}
            sub={errors.length ? `${errors.length} need attention` : 'All healthy'} tone={errors.length ? 'danger' : 'good'}
            onClick={() => navTo('settings', null)} />
          <StatCard icon={<I.Play />} label="Library" value={status?.videos?.active ?? videos.filter(v => !v.ghost).length}
            sub={`${status?.videos?.missing_subtitles ?? 0} missing subtitles`}
            onClick={() => navTo('feed', null)} />
          <StatCard icon={<I.Grid />} label="Storage" value={disk ? `${disk.free_gb} GB free` : '—'}
            sub={disk ? `${disk.used_pct}% used of ${disk.total_gb} GB` : 'Loading disk…'}
            tone={disk && disk.min_free_gb > 0 && disk.free_gb < disk.min_free_gb ? 'danger' : ''}
            onClick={() => navTo('settings', null)} />
          <StatCard icon={<I.Settings />} label="yt-dlp" value={status?.ytdlp?.installed || '—'}
            sub={status?.ytdlp?.restart_required ? 'Restart required' : 'Loaded and ready'}
            tone={status?.ytdlp?.restart_required ? 'warn' : 'good'}
            onClick={() => navTo('settings', null)} />
          <StatCard icon={<I.Clock />} label="Last check" value={lastCheck ? timeAgo(lastCheck) : 'Never'}
            sub={status?.subtitles?.jobs ? `${status.subtitles.jobs} subtitle job(s) queued` : 'Subtitle queue clear'}
            onClick={checkNow} />
        </div>
      )}

      {errors.length > 0 && (
        <div className="dash-panel dash-attention">
          <div className="dash-panel-head">
            <span><I.Alert /> Needs attention</span>
            <button className="btn btn-sm" onClick={() => navTo('settings', null)}>Open channels</button>
          </div>
          {errors.slice(0, 4).map(c => (
            <div key={c.id} className="dash-attention-row">
              <span className="dash-attention-name">{c.name}</span>
              <span className="dash-attention-error">{c.last_error}</span>
              <span className="dash-attention-count">{c.error_count}×</span>
            </div>
          ))}
        </div>
      )}

      <div className="dash-quick-actions">
        <button className="btn btn-sm" onClick={onAddChannel}><I.Plus /> Add channel</button>
        <button className="btn btn-sm" onClick={onOneOff}><I.Link /> Download URL</button>
        <button className="btn btn-sm" onClick={() => navTo('settings', null)}><I.Settings /> Settings</button>
        <button className="btn btn-sm" onClick={() => navTo('watch-later', null)}><I.Clock /> Watch later</button>
      </div>

      {continueList.length > 0 && (
        <div className="dash-section">
          <div className="dash-section-head">
            <span>Continue watching</span>
            <button className="btn btn-sm" onClick={() => navTo('feed', null)}>View feed</button>
          </div>
          <div className="continue-row">
            {continueList.map(v => (
              <div key={`dash-cw-${v.id}`} className="continue-card">
                <VideoCard v={v} wp={wp} seenVids={seenVids}
                  newBadgeDays={settings.new_badge_days ?? 2}
                  onWatch={onWatch} onDelete={onDelete} onMarkWatched={onMarkWatched}
                  onAddToPlaylist={onAddToPlaylist}
                  onArchive={onArchive} onWatchLater={onWatchLater}
                  watchedStyle={settings.watched_style} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="dash-section">
        <div className="dash-section-head">
          <span>New since last visit {newVideos.length > 0 ? `· ${newVideos.length}` : ''}</span>
          <button className="btn btn-sm" onClick={() => navTo('feed', null)}>View feed</button>
        </div>
        {newVideos.length === 0 ? (
          <div className="dash-empty">You’re caught up. New downloads will show up here.</div>
        ) : (
          <div className="video-grid dash-video-grid">
            {newVideos.map(v => (
              <VideoCard key={`dash-new-${v.id}`} v={v} wp={wp} seenVids={seenVids}
                newBadgeDays={settings.new_badge_days ?? 2}
                onWatch={onWatch} onDelete={onDelete} onMarkWatched={onMarkWatched}
                onAddToPlaylist={onAddToPlaylist}
                onArchive={onArchive} onWatchLater={onWatchLater}
                watchedStyle={settings.watched_style} />
            ))}
          </div>
        )}
      </div>

      <div className="dash-section">
        <div className="dash-section-head">
          <span>Activity</span>
          <div className="dash-activity-filters">
            {ACTIVITY_FILTERS.map(f => (
              <button key={f.id || 'all'}
                className={`dash-filter-pill${activityFilter === f.id ? ' active' : ''}`}
                onClick={() => setActivityFilter(f.id)}>{f.label}</button>
            ))}
          </div>
        </div>
        <div className="dash-activity">
          {(!activity || activity.length === 0) ? (
            <div className="dash-empty">No activity yet.</div>
          ) : activity.map(item => (
            <div key={item.id} className="dash-activity-row">
              <span className={`dash-activity-dot ${item.level}`} />
              <span className="dash-activity-message">{item.message}</span>
              <span className="dash-activity-cat">{item.category}</span>
              <span className="dash-activity-time">{timeAgo(item.ts)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
