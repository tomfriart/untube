import { useEffect, useRef, useState } from 'react'
import { I } from '../../icons'

export const fmtBytes = b => {
  if (!b) return '0 B'
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export const safeFolderName = name => name.replace(/[^\w \-]/g, '').trim()

export const fmtWatchTime = s => {
  if (s == null) return '—'
  if (s < 60) return '0 min'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h} hr ${m} min` : `${m} min`
}

export const LOG_COLORS = {
  ERROR: '#ff6b6b',
  WARNING: '#ffd93d',
  DEBUG: '#6bcb77',
  INFO: 'var(--text-secondary)',
}

export const SETTINGS_TABS = [
  { id: 'downloads', label: 'Downloads', icon: <I.Download />, keywords: 'quality resolution shorts duration concurrent queue retries cookies subtitle recovery disk cleanup backup pause quiet hours speed limit playlist' },
  { id: 'playback',  label: 'Playback',  icon: <I.Play />, keywords: 'autoplay volume speed player quality subtitles sponsorblock' },
  { id: 'channels',  label: 'Channels',  icon: <I.Channel />, keywords: 'channel health url pause browse quality notifications' },
  { id: 'tags',      label: 'Tags',      icon: <I.Tag />, keywords: 'tag label category' },
  { id: 'rules',     label: 'Rules',     icon: <I.Shield />, keywords: 'rule filter reject pattern regex' },
  { id: 'appearance', label: 'Appearance', icon: <I.Grid />, keywords: 'theme density grid list thumbnail watched incognito badge' },
  { id: 'system',    label: 'System',    icon: <I.Settings />, keywords: 'backup yt-dlp restart storage import export system' },
]

export const SETTINGS_INDEX = [
  { tab: 'downloads', label: 'Download quality', keywords: 'quality resolution 720 1080 best' },
  { tab: 'downloads', label: 'Max video duration', keywords: 'duration length limit minutes' },
  { tab: 'downloads', label: 'Skip Shorts', keywords: 'shorts skip short videos' },
  { tab: 'downloads', label: 'Check interval', keywords: 'interval schedule check frequency' },
  { tab: 'downloads', label: 'Concurrent downloads', keywords: 'concurrent parallel downloads' },
  { tab: 'downloads', label: 'Cookies', keywords: 'cookies login age restricted members' },
  { tab: 'downloads', label: 'Subtitle backfill', keywords: 'subtitle captions vtt languages backfill' },
  { tab: 'downloads', label: 'Latest recovery window', keywords: 'recovery latest missed uploads hours' },
  { tab: 'downloads', label: 'Disk guard and cleanup', keywords: 'disk free space cleanup part orphan' },
  { tab: 'downloads', label: 'Download queue', keywords: 'queue retry failed skipped priority run now' },
  { tab: 'downloads', label: 'Pause and quiet hours', keywords: 'pause resume quiet hours schedule speed limit' },
  { tab: 'downloads', label: 'Import playlist or URL', keywords: 'playlist import channel url preview' },
  { tab: 'downloads', label: 'Verify downloads', keywords: 'verify integrity ffprobe corrupt' },
  { tab: 'downloads', label: 'Notifications', keywords: 'notifications ntfy webhook discord link address url' },
  { tab: 'channels', label: 'Per-channel speed limit', keywords: 'channel speed limit rate' },
  { tab: 'channels', label: 'Per-channel max duration', keywords: 'channel duration length limit minutes long' },
  { tab: 'system', label: 'Restore database', keywords: 'backup restore upload sqlite' },
  { tab: 'system', label: 'Version and metrics', keywords: 'version schema metrics prometheus' },
  { tab: 'downloads', label: 'Library health', keywords: 'missing untracked duplicate reconcile scan' },
  { tab: 'channels', label: 'Channel retention', keywords: 'keep last max storage quota' },
  { tab: 'playback', label: 'Playback quality', keywords: 'quality hls original 720 1080' },
  { tab: 'playback', label: 'Autoplay', keywords: 'autoplay next' },
  { tab: 'playback', label: 'Player mode', keywords: 'player custom native' },
  { tab: 'playback', label: 'Subtitle display', keywords: 'subtitles captions size background' },
  { tab: 'playback', label: 'Loop video', keywords: 'loop repeat' },
  { tab: 'playback', label: 'SponsorBlock', keywords: 'sponsor skip categories' },
  { tab: 'channels', label: 'Channel health', keywords: 'health error last check pause' },
  { tab: 'channels', label: 'Channel URL', keywords: 'url handle channel link' },
  { tab: 'appearance', label: 'Card density', keywords: 'density compact comfortable spacious' },
  { tab: 'appearance', label: 'View mode and thumbnails', keywords: 'grid list thumbnail size' },
  { tab: 'appearance', label: 'Watched style', keywords: 'watched dim strike' },
  { tab: 'appearance', label: 'Incognito mode', keywords: 'incognito history progress' },
  { tab: 'system', label: 'Database backups', keywords: 'backup restore download delete' },
  { tab: 'system', label: 'yt-dlp updates', keywords: 'ytdlp update version restart' },
  { tab: 'system', label: 'Import and export', keywords: 'import export opml takeout json' },
]

export function SettingsTabBar({ activeTab, onTabChange }) {
  return (
    <div className="settings-tab-bar">
      {SETTINGS_TABS.map(tab => (
        <button
          key={tab.id}
          className={`settings-tab ${activeTab === tab.id ? 'active' : ''}`}
          onClick={() => onTabChange(tab.id)}
        >
          {tab.icon}
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  )
}

export function SettingsSearch({ onSelect }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const q = query.trim().toLowerCase()
  const matches = q
    ? SETTINGS_INDEX.filter(item =>
        item.label.toLowerCase().includes(q) || item.keywords.includes(q) ||
        SETTINGS_TABS.find(t => t.id === item.tab)?.label.toLowerCase().includes(q))
    : []
  const tabMatches = q
    ? SETTINGS_TABS.filter(tab => tab.label.toLowerCase().includes(q) || tab.keywords.includes(q))
    : []

  useEffect(() => {
    const onDown = e => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const choose = tab => {
    onSelect(tab)
    setQuery('')
    setOpen(false)
  }

  return (
    <div className="settings-search" ref={wrapRef}>
      <I.Search />
      <input
        value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onKeyDown={e => {
          if (e.key === 'Escape') { setQuery(''); setOpen(false) }
          if (e.key === 'Enter' && q) {
            const first = tabMatches[0]?.id || matches[0]?.tab
            if (first) choose(first)
          }
        }}
        placeholder="Find a setting…"
        aria-label="Find a setting"
      />
      {query && (
        <button className="settings-search-clear" onClick={() => { setQuery(''); setOpen(false) }} aria-label="Clear search">
          <I.X />
        </button>
      )}
      {open && q && (
        <div className="settings-search-results">
          {tabMatches.map(tab => (
            <button key={`tab-${tab.id}`} className="settings-search-result" onClick={() => choose(tab.id)}>
              <span className="settings-search-result-icon">{tab.icon}</span>
              <span style={{ flex: 1 }}>{tab.label}</span>
              <span className="settings-search-hint">tab</span>
            </button>
          ))}
          {matches.map((item, i) => (
            <button key={`${item.tab}-${i}`} className="settings-search-result" onClick={() => choose(item.tab)}>
              <span className="settings-search-result-icon"><I.Settings /></span>
              <span style={{ flex: 1 }}>{item.label}</span>
              <span className="settings-search-hint">{SETTINGS_TABS.find(t => t.id === item.tab)?.label}</span>
            </button>
          ))}
          {tabMatches.length === 0 && matches.length === 0 && (
            <div className="settings-search-empty">No matching setting</div>
          )}
        </div>
      )}
    </div>
  )
}
